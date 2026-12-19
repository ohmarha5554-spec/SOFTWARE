const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, major: u.major, bio: u.bio });

// POST /api/auth/register  { name, email, password, major? }
router.post('/register', (req, res) => {
  const { name, email, password, major } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email and password are required' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Invalid email' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.toLowerCase()))
    return res.status(409).json({ error: 'Email already registered' });
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, major) VALUES (?,?,?,?)')
    .run(name, email.toLowerCase(), bcrypt.hashSync(password, 10), major || null);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/login  { email, password }
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase());
  if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash))
    return res.status(401).json({ error: 'Wrong email or password' });
  if (!user.is_active) return res.status(403).json({ error: 'Account disabled' });
  res.json({ token: signToken(user), user: publicUser(user) });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

// PUT /api/auth/me  { name?, major?, bio? }
router.put('/me', requireAuth, (req, res) => {
  const { name, major, bio } = req.body || {};
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    return res.status(400).json({ error: 'name cannot be empty' });
  }
  const cleanName = name !== undefined ? name.trim() : null;
  const cleanMajor = major !== undefined ? (typeof major === 'string' ? major.trim() : null) : null;
  const cleanBio = bio !== undefined ? (typeof bio === 'string' ? bio.trim() : null) : null;
  db.prepare('UPDATE users SET name = COALESCE(?, name), major = COALESCE(?, major), bio = COALESCE(?, bio) WHERE id = ?')
    .run(cleanName, cleanMajor, cleanBio, req.user.id);
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

module.exports = router;
