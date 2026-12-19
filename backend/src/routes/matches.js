const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { createNotification } = require('../lib/notify');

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
      EXISTS (
        SELECT 1 FROM saved_partners sp WHERE sp.user_id = @me AND sp.partner_id = u.id
      ) AS is_saved,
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

  const wantedRows = db.prepare(`
    SELECT us.user_id, s.id, s.name, s.category
    FROM user_skills us
    JOIN skills s ON s.id = us.skill_id
    WHERE us.type = 'want' AND us.user_id != ?
    ORDER BY s.name
  `).all(req.user.id);

  const availRows = db.prepare(`
    SELECT user_id, day_of_week, start_time, end_time, mode, status
    FROM availability_slots
    WHERE user_id != ?
    ORDER BY CASE day_of_week
      WHEN 'Monday' THEN 0 WHEN 'Tuesday' THEN 1 WHEN 'Wednesday' THEN 2
      WHEN 'Thursday' THEN 3 WHEN 'Friday' THEN 4 WHEN 'Saturday' THEN 5
      WHEN 'Sunday' THEN 6 ELSE 99 END, start_time
  `).all(req.user.id);

  const skillsByUser = new Map();
  for (const sr of skillRows) {
    if (!skillsByUser.has(sr.user_id)) skillsByUser.set(sr.user_id, []);
    skillsByUser.get(sr.user_id).push({ id: sr.id, name: sr.name, category: sr.category });
  }

  const wantedByUser = new Map();
  for (const wr of wantedRows) {
    if (!wantedByUser.has(wr.user_id)) wantedByUser.set(wr.user_id, []);
    wantedByUser.get(wr.user_id).push({ id: wr.id, name: wr.name, category: wr.category });
  }

  const availByUser = new Map();
  for (const av of availRows) {
    if (!availByUser.has(av.user_id)) availByUser.set(av.user_id, []);
    availByUser.get(av.user_id).push(av);
  }

  res.json(rows.map((r) => {
    const items = skillsByUser.get(r.user_id) || [];
    const wanted = wantedByUser.get(r.user_id) || [];
    const availability = availByUser.get(r.user_id) || [];
    const matchScore = Math.min(
      99,
      (r.mutual ? 88 : 74) + Math.min(6, items.length * 3) + (r.avg_rating ? Math.round(r.avg_rating) : 2)
    );
    return {
      ...r,
      mutual: !!r.mutual,
      is_saved: !!r.is_saved,
      match_score: matchScore,
      matching_skills: items.map((item) => item.name),
      matching_skill_items: items,
      wanted_skills: wanted,
      availability,
    };
  }));
});

// POST /api/matches  { provider_id, skill_id, message?, terms?, target_sessions? }  -> send exchange request
router.post('/', (req, res) => {
  const providerId = Number(req.body?.provider_id);
  const skillId = Number(req.body?.skill_id);
  const message = req.body?.message;
  const terms = req.body?.terms;
  const targetSessions = req.body?.target_sessions === undefined ? 4 : Number(req.body.target_sessions);
  if (!Number.isInteger(providerId) || providerId <= 0 || !Number.isInteger(skillId) || skillId <= 0) {
    return res.status(400).json({ error: 'provider_id and skill_id are required' });
  }
  if (!Number.isInteger(targetSessions) || targetSessions < 1 || targetSessions > 50) {
    return res.status(400).json({ error: 'target_sessions must be an integer from 1 to 50' });
  }
  if (providerId === req.user.id) return res.status(400).json({ error: 'You cannot request yourself' });
  const offers = db.prepare("SELECT 1 FROM user_skills WHERE user_id = ? AND skill_id = ? AND type = 'offer'").get(providerId, skillId);
  if (!offers) return res.status(400).json({ error: 'This student does not offer that skill' });
  const provider = db.prepare('SELECT id, name, role, is_active FROM users WHERE id=?').get(providerId);
  if (!provider || provider.role !== 'student' || !provider.is_active) return res.status(404).json({ error: 'Active student not found' });
  const dup = db.prepare("SELECT 1 FROM match_requests WHERE requester_id=? AND provider_id=? AND skill_id=? AND status IN ('pending','accepted')")
    .get(req.user.id, providerId, skillId);
  if (dup) return res.status(409).json({ error: 'Request already exists' });
  const skill = db.prepare('SELECT name FROM skills WHERE id = ?').get(skillId);
  const info = db.prepare(
    'INSERT INTO match_requests (requester_id, provider_id, skill_id, message, terms, target_sessions) VALUES (?,?,?,?,?,?)'
  ).run(
    req.user.id,
    providerId,
    skillId,
    typeof message === 'string' && message.trim() ? message.trim() : null,
    typeof terms === 'string' && terms.trim() ? terms.trim() : null,
    targetSessions
  );
  createNotification(providerId, {
    type: 'match',
    title: 'New exchange request',
    body: `${req.user.name} requested a skill exchange for ${skill ? skill.name : 'your skill'}.`,
    link_tab: 'exchanges',
  });
  res.status(201).json(db.prepare('SELECT * FROM match_requests WHERE id = ?').get(info.lastInsertRowid));
});

// GET /api/matches?box=sent|received|all
router.get('/', (req, res) => {
  const box = req.query.box || 'all';
  const where = box === 'sent' ? 'm.requester_id = @me' : box === 'received' ? 'm.provider_id = @me' : '(m.requester_id = @me OR m.provider_id = @me)';
  res.json(db.prepare(`
    SELECT m.*, s.name AS skill, s.category AS skill_category,
      ru.name AS requester_name, pu.name AS provider_name,
      (SELECT COUNT(*) FROM sessions se WHERE se.match_id = m.id AND se.status = 'completed') AS completed_sessions,
      (SELECT COUNT(*) FROM sessions se WHERE se.match_id = m.id AND se.status = 'scheduled') AS scheduled_sessions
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
  const skill = db.prepare('SELECT name FROM skills WHERE id = ?').get(m.skill_id);
  if (status === 'accepted') {
    createNotification(m.requester_id, {
      type: 'match',
      title: 'Exchange request accepted',
      body: `${req.user.name} accepted your ${skill ? skill.name : ''} exchange request.`.trim(),
      link_tab: 'exchanges',
    });
  } else if (status === 'rejected') {
    createNotification(m.requester_id, {
      type: 'match',
      title: 'Exchange request declined',
      body: `${req.user.name} declined your ${skill ? skill.name : ''} exchange request.`.trim(),
      link_tab: 'exchanges',
    });
  }
  res.json(db.prepare('SELECT * FROM match_requests WHERE id = ?').get(m.id));
});

// PATCH /api/matches/:id/terms { terms, target_sessions? }
router.patch('/:id/terms', (req, res) => {
  const m = db.prepare('SELECT * FROM match_requests WHERE id = ?').get(req.params.id);
  if (!m) return res.status(404).json({ error: 'Match not found' });
  if (![m.requester_id, m.provider_id].includes(req.user.id)) {
    return res.status(403).json({ error: 'Not your match' });
  }
  if (m.status !== 'accepted') {
    return res.status(400).json({ error: 'Terms can only be updated on accepted exchanges' });
  }
  const { terms, target_sessions } = req.body || {};
  if (terms !== undefined && typeof terms !== 'string') {
    return res.status(400).json({ error: 'terms must be a string' });
  }
  const nextSessions = target_sessions === undefined ? m.target_sessions : Number(target_sessions);
  if (!Number.isInteger(nextSessions) || nextSessions < 1 || nextSessions > 50) {
    return res.status(400).json({ error: 'target_sessions must be an integer from 1 to 50' });
  }
  const nextTerms = terms !== undefined ? (terms.trim() || null) : m.terms;
  db.prepare('UPDATE match_requests SET terms = ?, target_sessions = ? WHERE id = ?').run(nextTerms, nextSessions, m.id);
  const partnerId = req.user.id === m.requester_id ? m.provider_id : m.requester_id;
  createNotification(partnerId, {
    type: 'match',
    title: 'Exchange terms updated',
    body: `${req.user.name} updated the agreement terms for your exchange.`,
    link_tab: 'exchanges',
  });
  res.json(db.prepare('SELECT * FROM match_requests WHERE id = ?').get(m.id));
});

module.exports = router;
