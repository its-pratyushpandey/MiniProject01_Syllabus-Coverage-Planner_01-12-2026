import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import User from '../models/User.js'
import Institution from '../models/Institution.js'
import { authenticate } from '../middleware/auth.js'

const router = Router()
const credentials = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(100),
})
const registration = credentials.extend({
  name: z.string().trim().min(2).max(80).optional(),
  course: z.string().trim().max(120).optional().default(''),
  institutionCode: z.string().trim().max(32).optional().default(''),
  role: z.enum(['student', 'admin']).optional().default('student'),
  confirmPassword: z.string().min(8).max(100).optional(),
}).strict().superRefine((input, context) => {
  if (input.role === 'student' && !input.name) {
    context.addIssue({ code: 'custom', path: ['name'], message: 'Name is required for student registration.' })
  }
  if (input.role === 'student' && !input.confirmPassword) {
    context.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Confirm your password to register.' })
  }
  if (input.confirmPassword && input.password !== input.confirmPassword) {
    context.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' })
  }
})

let firstAdminSetupInProgress = false

async function publicUser(user) {
  let institution = null
  if (user.institutionId) {
    const inst = await Institution.findById(user.institutionId).select('name code').lean()
    if (inst) institution = { id: inst._id, name: inst.name, code: inst.code }
  }
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    course: user.course || '',
    institution,
    plan: user.plan || 'free',
    dailyStudyHours: user.dailyStudyHours,
  }
}

function setSession(res, user) {
  const token = jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' })
  res.cookie('session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

router.post('/register', async (req, res) => {
  const input = registration.parse(req.body)
  if (input.role === 'admin') {
    const hasConfiguredEmail = Boolean(process.env.ADMIN_EMAIL)
    const hasConfiguredPassword = Boolean(process.env.ADMIN_PASSWORD)
    if (hasConfiguredEmail !== hasConfiguredPassword) {
      return res.status(503).json({ error: 'Admin configuration is incomplete. Set both ADMIN_EMAIL and ADMIN_PASSWORD on the server.' })
    }

    if (hasConfiguredEmail) {
      if (input.email.toLowerCase() !== process.env.ADMIN_EMAIL.toLowerCase()) {
        return res.status(401).json({ error: 'Configured admin email or password is incorrect.' })
      }
      const user = await User.findOne({ email: process.env.ADMIN_EMAIL.toLowerCase(), role: 'admin' }).select('+passwordHash')
      if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
        return res.status(401).json({ error: 'Configured admin email or password is incorrect.' })
      }
      setSession(res, user)
      return res.json({ user: await publicUser(user) })
    }

    const existingAdmin = await User.findOne({ email: input.email.toLowerCase(), role: 'admin' }).select('+passwordHash')
    if (existingAdmin) {
      if (!(await bcrypt.compare(input.password, existingAdmin.passwordHash))) {
        return res.status(401).json({ error: 'Email or password is incorrect.' })
      }
      setSession(res, existingAdmin)
      return res.json({ user: await publicUser(existingAdmin) })
    }

    if (process.env.NODE_ENV === 'production' || process.env.ADMIN_BOOTSTRAP_ENABLED !== 'true') {
      return res.status(503).json({ error: 'No admin account is provisioned. A server administrator must configure ADMIN_EMAIL and ADMIN_PASSWORD.' })
    }

    if (!input.name || !input.confirmPassword) {
      return res.status(400).json({ error: 'Enter an admin name and confirm the password to set up the first administrator.' })
    }
    if (firstAdminSetupInProgress) {
      return res.status(409).json({ error: 'Initial admin setup is already in progress. Please retry in a moment.' })
    }

    firstAdminSetupInProgress = true
    try {
      if (await User.exists({ role: 'admin' })) {
        return res.status(409).json({ error: 'An admin account already exists. Use its email and password to continue.' })
      }
      const user = await User.create({
        name: input.name,
        email: input.email,
        passwordHash: await bcrypt.hash(input.password, 12),
        role: 'admin',
      })
      setSession(res, user)
      return res.status(201).json({ user: await publicUser(user) })
    } finally {
      firstAdminSetupInProgress = false
    }
  }
  const exists = await User.exists({ email: input.email.toLowerCase() })
  if (exists) return res.status(409).json({ error: 'An account with this email already exists.' })

  let institutionId = null
  if (input.institutionCode) {
    const inst = await Institution.findOne({ code: input.institutionCode.toUpperCase() }).select('_id').lean()
    if (!inst) return res.status(404).json({ error: `No institution found with code "${input.institutionCode.toUpperCase()}".` })
    institutionId = inst._id
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    course: input.course,
    institutionId,
    passwordHash: await bcrypt.hash(input.password, 12),
    role: 'student',
  })
  setSession(res, user)
  res.status(201).json({ user: await publicUser(user) })
})

router.post('/login', async (req, res) => {
  const input = credentials.parse(req.body)
  const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash')
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }
  setSession(res, user)
  res.json({ user: await publicUser(user) })
})

router.post('/logout', (_req, res) => {
  res.clearCookie('session', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
  res.status(204).end()
})

router.get('/me', authenticate, async (req, res) => {
  const user = await User.findById(req.user.id)
  if (!user) return res.status(401).json({ error: 'Account no longer exists.' })
  res.json({ user: await publicUser(user) })
})

router.patch('/me', authenticate, async (req, res) => {
  const profileSchema = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    course: z.string().trim().max(120).optional(),
    institutionCode: z.string().trim().max(32).optional(),
    dailyStudyHours: z.number().min(0.5).max(16).optional(),
  })
  const input = (req.user.role === 'admin'
    ? profileSchema.pick({ name: true }).strict()
    : profileSchema.strict()).parse(req.body)

  const set = {}
  if (input.name !== undefined) set.name = input.name
  if (input.course !== undefined) set.course = input.course
  if (input.dailyStudyHours !== undefined) set.dailyStudyHours = input.dailyStudyHours
  if (input.institutionCode !== undefined) {
    if (!input.institutionCode) {
      set.institutionId = null
    } else {
      const inst = await Institution.findOne({ code: input.institutionCode.toUpperCase() }).select('_id').lean()
      if (!inst) return res.status(404).json({ error: `No institution found with code "${input.institutionCode.toUpperCase()}".` })
      set.institutionId = inst._id
    }
  }

  const user = await User.findByIdAndUpdate(req.user.id, { $set: set }, { new: true, runValidators: true })
  if (!user) return res.status(401).json({ error: 'Account no longer exists.' })
  res.json({ user: await publicUser(user) })
})

router.post('/change-password', authenticate, async (req, res) => {
  const input = z.object({
    currentPassword: z.string().min(1).max(100),
    newPassword: z.string().min(8).max(100),
  }).strict().parse(req.body)
  const user = await User.findById(req.user.id).select('+passwordHash')
  if (!user) return res.status(401).json({ error: 'Account no longer exists.' })
  const matches = await bcrypt.compare(input.currentPassword, user.passwordHash)
  if (!matches) return res.status(401).json({ error: 'Current password is incorrect.' })
  user.passwordHash = await bcrypt.hash(input.newPassword, 12)
  await user.save()
  res.json({ message: 'Password updated successfully.' })
})

export default router
