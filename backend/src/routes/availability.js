const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const VALID_MODES = ['Online', 'On campus', 'Hybrid'];
const VALID_STATUSES = ['Open', 'Booked'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// GET /api/availability
router.get('/', (req, res) => {
  const dayOrder = VALID_DAYS.map((d, i) => `WHEN '${d}' THEN ${i}`).join(' ');
  const rows = db.prepare(`
    SELECT * FROM availability_slots
    WHERE user_id = ?
    ORDER BY CASE day_of_week ${dayOrder} ELSE 99 END, start_time
  `).all(req.user.id);
  res.json(rows);
});

// POST /api/availability { day_of_week, start_time, end_time, mode? }
router.post('/', (req, res) => {
  const { day_of_week, start_time, end_time, mode = 'Online' } = req.body || {};
  if (!VALID_DAYS.includes(day_of_week)) {
    return res.status(400).json({ error: 'Invalid day_of_week' });
  }
  if (!TIME_RE.test(String(start_time || '')) || !TIME_RE.test(String(end_time || ''))) {
    return res.status(400).json({ error: 'start_time and end_time must use HH:MM format' });
  }
  if (start_time >= end_time) {
    return res.status(400).json({ error: 'end_time must be after start_time' });
  }
  if (!VALID_MODES.includes(mode)) {
    return res.status(400).json({ error: "mode must be 'Online', 'On campus', or 'Hybrid'" });
  }

  const info = db.prepare(`
    INSERT INTO availability_slots (user_id, day_of_week, start_time, end_time, mode)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.user.id, day_of_week, start_time, end_time, mode);

  res.status(201).json(db.prepare('SELECT * FROM availability_slots WHERE id = ?').get(info.lastInsertRowid));
});

// PATCH /api/availability/:id
router.patch('/:id', (req, res) => {
  const slot = db.prepare('SELECT * FROM availability_slots WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!slot) return res.status(404).json({ error: 'Time slot not found' });

  const { day_of_week, start_time, end_time, mode, status } = req.body || {};
  const nextDay = day_of_week ?? slot.day_of_week;
  const nextStart = start_time ?? slot.start_time;
  const nextEnd = end_time ?? slot.end_time;
  const nextMode = mode ?? slot.mode;
  const nextStatus = status ?? slot.status;

  if (!VALID_DAYS.includes(nextDay)) return res.status(400).json({ error: 'Invalid day_of_week' });
  if (!TIME_RE.test(String(nextStart)) || !TIME_RE.test(String(nextEnd)) || nextStart >= nextEnd) {
    return res.status(400).json({ error: 'Invalid time range' });
  }
  if (!VALID_MODES.includes(nextMode)) return res.status(400).json({ error: 'Invalid mode' });
  if (!VALID_STATUSES.includes(nextStatus)) return res.status(400).json({ error: 'Invalid status' });

  db.prepare(`
    UPDATE availability_slots
    SET day_of_week = ?, start_time = ?, end_time = ?, mode = ?, status = ?
    WHERE id = ?
  `).run(nextDay, nextStart, nextEnd, nextMode, nextStatus, slot.id);

  res.json(db.prepare('SELECT * FROM availability_slots WHERE id = ?').get(slot.id));
});

// DELETE /api/availability/:id
router.delete('/:id', (req, res) => {
  const info = db.prepare('DELETE FROM availability_slots WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  info.changes ? res.status(204).end() : res.status(404).json({ error: 'Time slot not found' });
});

module.exports = router;
