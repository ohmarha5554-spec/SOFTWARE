const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { createNotification } = require('../lib/notify');

router.use(requireAuth);

const getSession = (id) => db.prepare(`
  SELECT se.*, m.requester_id, m.provider_id, s.name AS skill,
    ru.name AS requester_name, pu.name AS provider_name
  FROM sessions se JOIN match_requests m ON m.id = se.match_id JOIN skills s ON s.id = m.skill_id
  JOIN users ru ON ru.id = m.requester_id JOIN users pu ON pu.id = m.provider_id
  WHERE se.id = ?`).get(id);
const isParticipant = (se, uid) => se.requester_id === uid || se.provider_id === uid;

// POST /api/sessions  { match_id, scheduled_at (ISO), duration_minutes?, location? }
router.post('/', (req, res) => {
  const { match_id, scheduled_at, duration_minutes, location } = req.body || {};
  const m = db.prepare('SELECT * FROM match_requests WHERE id = ?').get(match_id);
  if (!m) return res.status(404).json({ error: 'Match not found' });
  if (![m.requester_id, m.provider_id].includes(req.user.id)) return res.status(403).json({ error: 'Not your match' });
  if (m.status !== 'accepted') return res.status(400).json({ error: 'Match must be accepted first' });
  const when = new Date(scheduled_at);
  if (isNaN(when) || when <= new Date()) return res.status(400).json({ error: 'scheduled_at must be a valid future date' });
  const iso = when.toISOString();
  const duration = duration_minutes === undefined ? 60 : Number(duration_minutes);
  if (!Number.isInteger(duration) || duration < 15 || duration > 480) return res.status(400).json({ error: 'duration_minutes must be an integer from 15 to 480' });
  // Detect any time overlap, not only identical start times.
  const clash = db.prepare(`
    SELECT 1 FROM sessions se JOIN match_requests mm ON mm.id = se.match_id
    WHERE se.status = 'scheduled'
      AND (mm.requester_id IN (?,?) OR mm.provider_id IN (?,?))
      AND julianday(se.scheduled_at) < julianday(?) + (? / 1440.0)
      AND julianday(se.scheduled_at) + (se.duration_minutes / 1440.0) > julianday(?)
    LIMIT 1`).get(m.requester_id, m.provider_id, m.requester_id, m.provider_id, iso, duration, iso);
  if (clash) return res.status(409).json({ error: 'One of the students already has a session at that time' });
  const info = db.prepare('INSERT INTO sessions (match_id, scheduled_at, duration_minutes, location) VALUES (?,?,?,?)')
    .run(m.id, iso, duration, location || null);
  const created = getSession(info.lastInsertRowid);
  const partnerId = req.user.id === m.requester_id ? m.provider_id : m.requester_id;
  createNotification(partnerId, {
    type: 'session',
    title: 'Session scheduled',
    body: `${req.user.name} scheduled a ${created.skill} session${location ? ` (${location})` : ''}.`,
    link_tab: 'sessions',
  });
  res.status(201).json(created);
});

// GET /api/sessions?status=
router.get('/', (req, res) => {
  const { status } = req.query;
  res.json(db.prepare(`
    SELECT se.*, m.requester_id, m.provider_id, s.name AS skill, ru.name AS requester_name, pu.name AS provider_name
    FROM sessions se JOIN match_requests m ON m.id = se.match_id JOIN skills s ON s.id = m.skill_id
    JOIN users ru ON ru.id = m.requester_id JOIN users pu ON pu.id = m.provider_id
    WHERE (m.requester_id = @me OR m.provider_id = @me) AND (@status IS NULL OR se.status = @status)
    ORDER BY se.scheduled_at`).all({ me: req.user.id, status: status || null }));
});

// PATCH /api/sessions/:id  { status: 'completed'|'cancelled' }  or reschedule { scheduled_at, location }
router.patch('/:id', (req, res) => {
  const se = getSession(req.params.id);
  if (!se) return res.status(404).json({ error: 'Session not found' });
  if (!isParticipant(se, req.user.id)) return res.status(403).json({ error: 'Not your session' });
  if (se.status !== 'scheduled') return res.status(409).json({ error: `Session already ${se.status}` });
  const { status, scheduled_at, duration_minutes, location } = req.body || {};
  if (status && !['completed', 'cancelled'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  let iso = se.scheduled_at;
  if (scheduled_at) {
    const d = new Date(scheduled_at);
    if (isNaN(d) || d <= new Date()) return res.status(400).json({ error: 'scheduled_at must be a valid future date' });
    iso = d.toISOString();
  }
  const duration = duration_minutes === undefined ? se.duration_minutes : Number(duration_minutes);
  if (!Number.isInteger(duration) || duration < 15 || duration > 480) return res.status(400).json({ error: 'duration_minutes must be an integer from 15 to 480' });
  if (status !== 'cancelled') {
    const clash = db.prepare(`SELECT 1 FROM sessions other JOIN match_requests mm ON mm.id=other.match_id
      WHERE other.id != ? AND other.status='scheduled'
      AND (mm.requester_id IN (?,?) OR mm.provider_id IN (?,?))
      AND julianday(other.scheduled_at) < julianday(?) + (? / 1440.0)
      AND julianday(other.scheduled_at) + (other.duration_minutes / 1440.0) > julianday(?) LIMIT 1`)
      .get(se.id, se.requester_id, se.provider_id, se.requester_id, se.provider_id, iso, duration, iso);
    if (clash) return res.status(409).json({ error: 'This time overlaps another scheduled session for one of the students' });
  }
  db.prepare('UPDATE sessions SET status = COALESCE(?, status), scheduled_at = ?, duration_minutes = ?, location = COALESCE(?, location) WHERE id = ?')
    .run(status || null, iso, duration, location ?? null, se.id);
  const partnerId = req.user.id === se.requester_id ? se.provider_id : se.requester_id;
  if (status === 'completed') {
    createNotification(partnerId, {
      type: 'session',
      title: 'Session completed',
      body: `${req.user.name} marked your ${se.skill} session as completed. You can now leave a review.`,
      link_tab: 'messages',
    });
  } else if (status === 'cancelled') {
    createNotification(partnerId, {
      type: 'session',
      title: 'Session cancelled',
      body: `${req.user.name} cancelled the scheduled ${se.skill} session.`,
      link_tab: 'sessions',
    });
  } else if (scheduled_at) {
    createNotification(partnerId, {
      type: 'session',
      title: 'Session rescheduled',
      body: `${req.user.name} moved your ${se.skill} session to a new time.`,
      link_tab: 'sessions',
    });
  }
  res.json(getSession(se.id));
});

module.exports = router;
