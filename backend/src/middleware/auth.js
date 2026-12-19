const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('../db');

let warnedMissingVercelSecret = false;

const secret = () => {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 24) {
    return process.env.JWT_SECRET;
  }
  if (process.env.VERCEL) {
    if (!warnedMissingVercelSecret) {
      warnedMissingVercelSecret = true;
      console.warn('[auth] JWT_SECRET env var not set on Vercel; using derived project key. Set JWT_SECRET in Vercel Project Settings for production.');
    }
    const seed = process.env.VERCEL_PROJECT_ID || process.env.VERCEL_URL || 'vercel-skill-exchange';
    return crypto.createHash('sha256').update(`sx:${seed}`).digest('hex');
  }
  throw new Error('JWT_SECRET must be set to a random string of at least 24 characters');
};

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, secret(), { expiresIn: '7d' });
}

function signOtpToken(payload) {
  return jwt.sign(payload, secret(), { expiresIn: '15m' });
}

function verifyOtpToken(token) {
  return jwt.verify(token, secret());
}

/**
 * Compute a sub-millisecond keyed HMAC digest for 6-digit OTPs so
 * verification generation never stalls on synchronous bcrypt rounds.
 */
function hashOtpCode(code) {
  const digest = crypto.createHmac('sha256', secret()).update(String(code)).digest('hex');
  return `sha256:${digest}`;
}

function verifyOtpCode(code, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  if (storedHash.startsWith('sha256:')) {
    const expected = hashOtpCode(code);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return bcrypt.compareSync(code, storedHash);
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = jwt.verify(token, secret());
    const user = db.prepare('SELECT id, name, email, role, is_active FROM users WHERE id = ?').get(payload.id);
    if (!user || !user.is_active) return res.status(401).json({ error: 'Account not found or disabled' });
    req.user = user;
    next();
  } catch (err) {
    if (err.message && err.message.startsWith('JWT_SECRET')) return next(err);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

const requireRole = (role) => (req, res, next) =>
  req.user.role === role ? next() : res.status(403).json({ error: `${role} access only` });

module.exports = { signToken, signOtpToken, verifyOtpToken, hashOtpCode, verifyOtpCode, requireAuth, requireRole };
