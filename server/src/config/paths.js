import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const serverDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const projectRoot = path.resolve(serverDirectory, '..')

export function getUploadDirectory() {
  const configured = process.env.UPLOAD_DIR || 'server/uploads'
  return path.isAbsolute(configured) ? configured : path.resolve(projectRoot, configured)
}

export function getTesseractCacheDirectory() {
  return serverDirectory
}
