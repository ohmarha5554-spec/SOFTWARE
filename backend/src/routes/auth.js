const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');
const { createNotification } = require('../lib/notify');

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  major: u.major,
  bio: u.bio,
  created_at: u.created_at,
  updated_at: u.updated_at || u.created_at,
});

// POST /api/auth/register  { name, email, password, major? }
router.post('/register', (req, res) => {
  const { name, email, password, major } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email and password are required' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Invalid email' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.toLowerCase()))
    return res.status(409).json({ error: 'Email already registered' });
  const info = db
    .prepare("INSERT INTO users (name, email, password_hash, major, updated_at) VALUES (?,?,?,?,datetime('now'))")
    .run(name.trim(), email.toLowerCase(), bcrypt.hashSync(password, 10), major || null);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  createNotification(user.id, {
    type: 'profile',
    title: 'Complete your skill profile',
    body: 'Add the skills you teach, the skills you want to learn, and your weekly availability.',
    link_tab: 'profile',
  });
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
  db.prepare(`
    UPDATE users
    SET name = COALESCE(?, name),
        major = COALESCE(?, major),
        bio = COALESCE(?, bio),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(cleanName, cleanMajor, cleanBio, req.user.id);
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

// POST /api/auth/change-password { current_password, new_password }
router.post('/change-password', requireAuth, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (typeof current_password !== 'string' || typeof new_password !== 'string') {
    return res.status(400).json({ error: 'current_password and new_password are required' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?")
    .run(bcrypt.hashSync(new_password, 10), req.user.id);
  res.json({ ok: true, message: 'Password updated successfully' });
});

module.exports = router;
