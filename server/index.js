// LiftDay server: accounts + sync + static app hosting.
// Storage is SQLite through Node's built-in node:sqlite (no native build step).
import express from 'express'
import cookieParser from 'cookie-parser'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 3100)
const HOST = process.env.HOST || '127.0.0.1'
const DB_PATH = process.env.LIFTDAY_DB || join(__dirname, 'data', 'liftday.sqlite')
const STATIC_DIR = process.env.LIFTDAY_STATIC || resolve(__dirname, '..', 'dist')
const SESSION_DAYS = 180
const COOKIE = 'liftday_session'

// ---------- database ----------
mkdirSync(dirname(DB_PATH), { recursive: true })
const db = new DatabaseSync(DB_PATH)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions(user_id);
  CREATE TABLE IF NOT EXISTS settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, json TEXT NOT NULL, updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS workout_sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    json TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workout_sessions_user ON workout_sessions(user_id);
  CREATE TABLE IF NOT EXISTS set_logs (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    json TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS set_logs_user ON set_logs(user_id);
`)

const q = {
  userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  userById: db.prepare('SELECT id, email, created_at FROM users WHERE id = ?'),
  insertUser: db.prepare('INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)'),
  insertAuth: db.prepare('INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'),
  authByToken: db.prepare('SELECT user_id, expires_at FROM auth_sessions WHERE token_hash = ?'),
  deleteAuth: db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?'),
  deleteExpired: db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?'),
  getSettings: db.prepare('SELECT json FROM settings WHERE user_id = ?'),
  putSettings: db.prepare('INSERT INTO settings (user_id, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at'),
  putSession: db.prepare('INSERT INTO workout_sessions (id, user_id, json, deleted, updated_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, deleted = 0, updated_at = excluded.updated_at WHERE workout_sessions.user_id = excluded.user_id'),
  delSession: db.prepare('UPDATE workout_sessions SET deleted = 1, updated_at = ? WHERE id = ? AND user_id = ?'),
  putSet: db.prepare('INSERT INTO set_logs (id, user_id, json, deleted, updated_at) VALUES (?, ?, ?, 0, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, deleted = 0, updated_at = excluded.updated_at WHERE set_logs.user_id = excluded.user_id'),
  delSet: db.prepare('UPDATE set_logs SET deleted = 1, updated_at = ? WHERE id = ? AND user_id = ?'),
  allSessions: db.prepare('SELECT id, json, deleted FROM workout_sessions WHERE user_id = ?'),
  allSets: db.prepare('SELECT id, json, deleted FROM set_logs WHERE user_id = ?'),
  counts: db.prepare('SELECT (SELECT COUNT(*) FROM workout_sessions WHERE user_id = ? AND deleted = 0) AS sessions, (SELECT COUNT(*) FROM set_logs WHERE user_id = ? AND deleted = 0) AS sets'),
}

// ---------- helpers ----------
const sha256 = (s) => createHash('sha256').update(s).digest('hex')

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex')
  return `scrypt$${salt}$${hash}`
}
function verifyPassword(password, stored) {
  const [algo, salt, hash] = String(stored).split('$')
  if (algo !== 'scrypt' || !salt || !hash) return false
  const candidate = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 })
  const expected = Buffer.from(hash, 'hex')
  return candidate.length === expected.length && timingSafeEqual(candidate, expected)
}

function isSecure(req) {
  return req.secure || req.get('x-forwarded-proto') === 'https'
}
function setSessionCookie(req, res, token) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecure(req),
    path: '/',
    maxAge: SESSION_DAYS * 24 * 3600 * 1000,
  })
}
function createAuthSession(req, res, userId) {
  const token = randomBytes(32).toString('hex')
  const now = Date.now()
  q.insertAuth.run(sha256(token), userId, now, now + SESSION_DAYS * 24 * 3600 * 1000)
  setSessionCookie(req, res, token)
}
function currentUser(req) {
  const token = req.cookies?.[COOKIE]
  if (!token) return null
  const row = q.authByToken.get(sha256(token))
  if (!row || row.expires_at < Date.now()) return null
  return q.userById.get(row.user_id) ?? null
}
function requireUser(req, res, next) {
  const user = currentUser(req)
  if (!user) return res.status(401).json({ error: 'Not signed in' })
  req.user = user
  next()
}

// Simple per-IP limiter for auth endpoints.
const hits = new Map()
function authLimiter(req, res, next) {
  const ip = req.ip || 'unknown'
  const now = Date.now()
  const h = hits.get(ip) ?? { count: 0, resetAt: now + 15 * 60_000 }
  if (now > h.resetAt) {
    h.count = 0
    h.resetAt = now + 15 * 60_000
  }
  h.count++
  hits.set(ip, h)
  if (h.count > 30) return res.status(429).json({ error: 'Too many attempts, try again later' })
  next()
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function normEmail(e) {
  return String(e ?? '').trim().toLowerCase()
}

// ---------- app ----------
const app = express()
app.set('trust proxy', 'loopback')
app.disable('x-powered-by')
app.use(express.json({ limit: '4mb' }))
app.use(cookieParser())

app.get('/api/health', (_req, res) => res.json({ ok: true, time: Date.now() }))

app.post('/api/auth/signup', authLimiter, (req, res) => {
  const email = normEmail(req.body?.email)
  const password = String(req.body?.password ?? '')
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email' })
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' })
  if (q.userByEmail.get(email)) return res.status(409).json({ error: 'An account with this email already exists' })
  const id = randomUUID()
  q.insertUser.run(id, email, hashPassword(password), Date.now())
  createAuthSession(req, res, id)
  res.status(201).json({ user: { id, email } })
})

app.post('/api/auth/login', authLimiter, (req, res) => {
  const email = normEmail(req.body?.email)
  const password = String(req.body?.password ?? '')
  const user = q.userByEmail.get(email)
  if (!user || !verifyPassword(password, user.password_hash)) return res.status(401).json({ error: 'Wrong email or password' })
  createAuthSession(req, res, user.id)
  res.json({ user: { id: user.id, email: user.email } })
})

app.post('/api/auth/logout', (req, res) => {
  const token = req.cookies?.[COOKIE]
  if (token) q.deleteAuth.run(sha256(token))
  res.clearCookie(COOKIE, { path: '/' })
  res.json({ ok: true })
})

app.get('/api/auth/me', (req, res) => {
  const user = currentUser(req)
  if (!user) return res.status(401).json({ error: 'Not signed in' })
  const counts = q.counts.get(user.id, user.id)
  res.json({ user: { id: user.id, email: user.email }, counts })
})

/**
 * Push local changes. Body: { ops: [{ type: 'session'|'set'|'settings', op: 'put'|'delete', id?, data? }] }
 * Idempotent: ops are upserts and soft deletes, so retries are safe.
 */
app.post('/api/sync/push', requireUser, (req, res) => {
  const ops = Array.isArray(req.body?.ops) ? req.body.ops : null
  if (!ops) return res.status(400).json({ error: 'ops must be an array' })
  if (ops.length > 5000) return res.status(413).json({ error: 'Too many ops in one push' })
  const now = Date.now()
  const uid = req.user.id
  let applied = 0
  db.exec('BEGIN')
  try {
    for (const o of ops) {
      if (!o || typeof o !== 'object') continue
      const id = typeof o.id === 'string' ? o.id : null
      if (o.type === 'settings' && o.op === 'put' && o.data && typeof o.data === 'object') {
        q.putSettings.run(uid, JSON.stringify(o.data), now)
        applied++
      } else if (o.type === 'session' && id) {
        if (o.op === 'put' && o.data && typeof o.data === 'object') q.putSession.run(id, uid, JSON.stringify({ ...o.data, id }), now)
        else if (o.op === 'delete') q.delSession.run(now, id, uid)
        else continue
        applied++
      } else if (o.type === 'set' && id) {
        if (o.op === 'put' && o.data && typeof o.data === 'object') q.putSet.run(id, uid, JSON.stringify({ ...o.data, id }), now)
        else if (o.op === 'delete') q.delSet.run(now, id, uid)
        else continue
        applied++
      }
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    console.error('push failed', e)
    return res.status(500).json({ error: 'Could not save changes' })
  }
  res.json({ ok: true, applied })
})

/** Full state for the signed-in user, including ids of deleted records so devices can drop them. */
app.get('/api/sync/pull', requireUser, (req, res) => {
  const uid = req.user.id
  const settingsRow = q.getSettings.get(uid)
  const sessions = []
  const deletedSessions = []
  for (const r of q.allSessions.all(uid)) (r.deleted ? deletedSessions : sessions).push(r.deleted ? r.id : JSON.parse(r.json))
  const setLogs = []
  const deletedSets = []
  for (const r of q.allSets.all(uid)) (r.deleted ? deletedSets : setLogs).push(r.deleted ? r.id : JSON.parse(r.json))
  res.json({
    settings: settingsRow ? JSON.parse(settingsRow.json) : null,
    sessions,
    setLogs,
    deleted: { sessions: deletedSessions, setLogs: deletedSets },
    pulledAt: Date.now(),
  })
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }))

// ---------- static app ----------
if (existsSync(STATIC_DIR)) {
  app.use(
    express.static(STATIC_DIR, {
      index: 'index.html',
      setHeaders(res, filePath) {
        if (/[\\/]assets[\\/]/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        else if (/(index\.html|sw\.js|manifest\.webmanifest|workbox-.*\.js)$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache')
      },
    }),
  )
  app.get('/{*path}', (_req, res) => res.sendFile(join(STATIC_DIR, 'index.html')))
}

setInterval(() => q.deleteExpired.run(Date.now()), 6 * 3600 * 1000).unref()

app.listen(PORT, HOST, () => {
  console.log(`LiftDay server on http://${HOST}:${PORT} (db: ${DB_PATH}, static: ${existsSync(STATIC_DIR) ? STATIC_DIR : 'none'})`)
})
