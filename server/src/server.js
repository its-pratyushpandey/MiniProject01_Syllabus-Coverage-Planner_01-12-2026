import dotenv from 'dotenv'
import mongoose from 'mongoose'
import { randomBytes } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { createApp, ensureConfiguredAdmin } from './app.js'
import { getUploadDirectory, projectRoot } from './config/paths.js'

dotenv.config({ path: process.env.ENV_FILE || path.resolve(projectRoot, '.env') })
const port = Number(process.env.PORT || 4000)
const uploadRoot = getUploadDirectory()

if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production.')
  process.env.JWT_SECRET = randomBytes(48).toString('hex')
  console.warn('JWT_SECRET is unset; using a temporary development-only secret. Configure .env for persistent sessions.')
}

const app = createApp({
  initialDatabaseStatus: process.env.MONGODB_URI ? 'connecting' : 'not-configured',
})

await mkdir(uploadRoot, { recursive: true })
if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI).then(async () => {
    app.locals.databaseReady = true
    app.locals.databaseStatus = 'connected'
    console.info('Connected to MongoDB.')
    await ensureConfiguredAdmin()
  }).catch((error) => {
    app.locals.databaseStatus = 'unavailable'
    console.error(`MongoDB connection failed: ${error.message}`)
  })
} else {
  console.warn('MONGODB_URI is not configured. API is running in setup mode; data features require MongoDB.')
}

app.listen(port, () => console.info(`Syllabus Coverage API listening on http://localhost:${port}`))

export default app
