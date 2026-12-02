import dotenv from 'dotenv'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { projectRoot } from './config/paths.js'
import User from './models/User.js'
import Syllabus from './models/Syllabus.js'
import Topic from './models/Topic.js'

dotenv.config({ path: process.env.ENV_FILE || `${projectRoot}/.env` })

if (!process.env.MONGODB_URI || !process.env.SEED_EMAIL || !process.env.SEED_PASSWORD) {
  throw new Error('Set MONGODB_URI, SEED_EMAIL, and SEED_PASSWORD before running the development seed.')
}

await mongoose.connect(process.env.MONGODB_URI)
try {
  const email = process.env.SEED_EMAIL.toLowerCase()
  let user = await User.findOne({ email })
  if (!user) user = await User.create({
    name: 'Development Student',
    email,
    passwordHash: await bcrypt.hash(process.env.SEED_PASSWORD, 12),
  })
  let syllabus = await Syllabus.findOne({ owner: user._id, title: 'Sample Biology' })
  if (!syllabus) syllabus = await Syllabus.create({
    owner: user._id,
    title: 'Sample Biology',
    institution: 'Development sample',
    description: 'Optional local seed data. Replace these examples with your own course materials.',
  })
  const topics = [
    { subject: 'Biology', unit: 'Cell biology', name: 'Cell structure and function', priority: 'high', difficulty: 'medium' },
    { subject: 'Biology', unit: 'Cell biology', name: 'Membrane transport', priority: 'important', difficulty: 'medium' },
    { subject: 'Biology', unit: 'Genetics', name: 'DNA replication', priority: 'high', difficulty: 'hard' },
    { subject: 'Biology', unit: 'Genetics', name: 'Gene expression', priority: 'medium', difficulty: 'hard' },
  ]
  for (const topic of topics) {
    await Topic.updateOne(
      { owner: user._id, syllabus: syllabus._id, subject: topic.subject, unit: topic.unit, name: topic.name },
      { $setOnInsert: { ...topic, owner: user._id, syllabus: syllabus._id, source: 'manual' } },
      { upsert: true },
    )
  }
  console.info(`Development sample is ready for ${email}.`)
} finally {
  await mongoose.disconnect()
}
