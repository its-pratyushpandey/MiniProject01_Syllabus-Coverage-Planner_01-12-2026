import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import rateLimit from 'express-rate-limit'
import authRoutes from './routes/auth.js'
import syllabusRoutes from './routes/syllabi.js'
import documentRoutes from './routes/documents.js'
import aiRoutes from './routes/ai.js'
import adminRoutes from './routes/admin.js'
import billingRoutes from './routes/billing.js'
import { aiStatus } from './services/ai.js'
import User from './models/User.js'
import { ensureDefaultCategories } from './models/Category.js'
import { requireDatabase } from './middleware/auth.js'

function getAllowedClientOrigins() {
  const configuredOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  if (!configuredOrigins.length) throw new Error('CLIENT_URL must contain at least one HTTP or HTTPS origin.')

  return [...new Set(configuredOrigins.map((origin) => {
    let url
    try {
      url = new URL(origin)
    } catch {
      throw new Error('CLIENT_URL entries must be valid HTTP or HTTPS URLs.')
    }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('CLIENT_URL entries must use HTTP or HTTPS.')
    return url.origin
  }))]
}

export function createApp({ initialDatabaseStatus = 'not-configured' } = {}) {
  const app = express()
  app.locals.databaseReady = false
  app.locals.databaseStatus = initialDatabaseStatus
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({
    origin: getAllowedClientOrigins(),
    credentials: true,
  }))
  app.use(express.json({ limit: '1mb' }))
  app.use(cookieParser())
  app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }))
  app.use('/api/ai', rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many AI API requests. Please wait a moment and try again.' },
  }))

  app.get('/api/health', (_req, res) => res.json({
    status: 'ok',
    database: app.locals.databaseStatus,
    ai: aiStatus(),
  }))
  app.get('/api/health/ready', (_req, res) => {
    const ready = app.locals.databaseReady
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not-ready',
      database: app.locals.databaseStatus,
    })
  })
  app.use('/api/auth', requireDatabase, authRoutes)
  app.use('/api/syllabi', requireDatabase, syllabusRoutes)
  app.use('/api/documents', requireDatabase, documentRoutes)
  app.use('/api/ai', requireDatabase, aiRoutes)
  app.use('/api/admin', requireDatabase, adminRoutes)
  app.use('/api/billing', requireDatabase, billingRoutes)
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }))

  app.use((error, _req, res, _next) => {
    if (error?.name === 'ZodError') return res.status(400).json({ error: 'Request validation failed.', details: error.issues.map(({ path, message }) => ({ path: path.join('.'), message })) })
    if (error?.name === 'MulterError') return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the upload size limit.' : `Upload failed: ${error.message}` })
    if (error?.code === 11000) return res.status(409).json({ error: 'A matching record already exists.' })
    if (error?.name === 'CastError') return res.status(400).json({ error: 'Invalid record identifier.' })
    const status = Number(error?.status) || 500
    if (status >= 500) console.error(error)
    res.status(status).json({ error: status >= 500 ? (error.publicMessage || 'The request could not be completed. Please try again.') : error.message })
  })

  return app
}

export async function ensureConfiguredAdmin() {
  await ensureDefaultCategories()
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) return
  const email = process.env.ADMIN_EMAIL.toLowerCase()
  const existing = await User.findOne({ email })
  if (!existing) {
    await User.create({
      name: 'Syllabus Planner Admin',
      email,
      passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
      role: 'admin',
    })
  }
}
