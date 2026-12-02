import jwt from 'jsonwebtoken'

export function authenticate(req, res, next) {
  const token = req.cookies?.session
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' })
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET)
    next()
  } catch {
    res.clearCookie('session')
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' })
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' })
  next()
}

export function requireStudent(req, res, next) {
  if (req.user?.role !== 'student') {
    return res.status(403).json({ error: 'Student access required.' })
  }
  next()
}

export function requireDatabase(req, res, next) {
  if (req.app.locals.databaseReady) return next()
  res.status(503).json({ error: 'Database is not configured. Add MONGODB_URI to the server environment and restart.' })
}
