const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);

// GET /api/matches/suggestions
// Matching algorithm: students who OFFER something I WANT. "mutual = 1" means I also offer something they want.
router.get('/suggestions', (req, res) => {
  const rows = db.prepare(`
    SELECT u.id AS user_id, u.name, u.major, u.bio,
      EXISTS (
        SELECT 1 FROM user_skills mine
        JOIN user_skills theirs_want ON theirs_want.skill_id = mine.skill_id
          AND theirs_want.type = 'want' AND theirs_want.user_id = u.id
        WHERE mine.user_id = @me AND mine.type = 'offer'
      ) AS mutual,
      (SELECT ROUND(AVG(score),2) FROM ratings WHERE ratee_id = u.id) AS avg_rating
    FROM user_skills want
    JOIN user_skills offer ON offer.skill_id = want.skill_id AND offer.type = 'offer' AND offer.user_id != @me
    JOIN users u ON u.id = offer.user_id AND u.is_active = 1 AND u.role='student'
    WHERE want.user_id = @me AND want.type = 'want'
    GROUP BY u.id
    ORDER BY mutual DESC, avg_rating DESC, u.name
  `).all({ me: req.user.id });

  const skillRows = db.prepare(`
    SELECT DISTINCT offer.user_id, s.id, s.name, s.category
    FROM user_skills want
    JOIN user_skills offer ON offer.skill_id = want.skill_id AND offer.type = 'offer' AND offer.user_id != @me
    JOIN skills s ON s.id = want.skill_id
    WHERE want.user_id = @me AND want.type = 'want'
    ORDER BY s.name
  `).all({ me: req.user.id });

  const skillsByUser = new Map();
  for (const sr of skillRows) {
    if (!skillsByUser.has(sr.user_id)) skillsByUser.set(sr.user_id, []);
    skillsByUser.get(sr.user_id).push({ id: sr.id, name: sr.name, category: sr.category });
  }

  res.json(rows.map((r) => {
    const items = skillsByUser.get(r.user_id) || [];
    return {
      ...r,
      mutual: !!r.mutual,
      matching_skills: items.map((item) => item.name),
      matching_skill_items: items,
    };
  }));
});

// POST /api/matches  { provider_id, skill_id, message? }  -> send exchange request
router.post('/', (req, res) => {
  const providerId = Number(req.body?.provider_id);
  const skillId = Number(req.body?.skill_id);
  const message = req.body?.message;
  if (!Number.isInteger(providerId) || providerId <= 0 || !Number.isInteger(skillId) || skillId <= 0) {
    return res.status(400).json({ error: 'provider_id and skill_id are required' });
  }
  if (providerId === req.user.id) return res.status(400).json({ error: 'You cannot request yourself' });
  const offers = db.prepare("SELECT 1 FROM user_skills WHERE user_id = ? AND skill_id = ? AND type = 'offer'").get(providerId, skillId);
  if (!offers) return res.status(400).json({ error: 'This student does not offer that skill' });
  const provider = db.prepare('SELECT id, role, is_active FROM users WHERE id=?').get(providerId);
  if (!provider || provider.role !== 'student' || !provider.is_active) return res.status(404).json({ error: 'Active student not found' });
  const dup = db.prepare("SELECT 1 FROM match_requests WHERE requester_id=? AND provider_id=? AND skill_id=? AND status IN ('pending','accepted')")
    .get(req.user.id, providerId, skillId);
  if (dup) return res.status(409).json({ error: 'Request already exists' });
  const info = db.prepare('INSERT INTO match_requests (requester_id, provider_id, skill_id, message) VALUES (?,?,?,?)')
    .run(req.user.id, providerId, skillId, typeof message === 'string' && message.trim() ? message.trim() : null);
  res.status(201).json(db.prepare('SELECT * FROM match_requests WHERE id = ?').get(info.lastInsertRowid));
});

// GET /api/matches?box=sent|received|all
router.get('/', (req, res) => {
  const box = req.query.box || 'all';
  const where = box === 'sent' ? 'm.requester_id = @me' : box === 'received' ? 'm.provider_id = @me' : '(m.requester_id = @me OR m.provider_id = @me)';
  res.json(db.prepare(`
    SELECT m.*, s.name AS skill, s.category AS skill_category, ru.name AS requester_name, pu.name AS provider_name
    FROM match_requests m JOIN skills s ON s.id = m.skill_id
    JOIN users ru ON ru.id = m.requester_id JOIN users pu ON pu.id = m.provider_id
    WHERE ${where} ORDER BY m.created_at DESC
  `).all({ me: req.user.id }));
});

// PATCH /api/matches/:id  { status: 'accepted'|'rejected'|'cancelled' }
router.patch('/:id', (req, res) => {
  const { status } = req.body || {};
  const m = db.prepare('SELECT * FROM match_requests WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Request not found' });
  const isProvider = m.provider_id === req.user.id, isRequester = m.requester_id === req.user.id;
  if (!isProvider && !isRequester) return res.status(403).json({ error: 'Not your request' });
  if (m.status !== 'pending') return res.status(409).json({ error: `Request already ${m.status}` });
  if (['accepted', 'rejected'].includes(status) && !isProvider) return res.status(403).json({ error: 'Only the provider can accept/reject' });
  if (status === 'cancelled' && !isRequester) return res.status(403).json({ error: 'Only the requester can cancel' });
  if (!['accepted', 'rejected', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  db.prepare('UPDATE match_requests SET status = ? WHERE id = ?').run(status, m.id);
  res.json(db.prepare('SELECT * FROM match_requests WHERE id = ?').get(m.id));
});

module.exports = router;
