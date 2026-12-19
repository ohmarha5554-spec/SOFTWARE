const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
router.use(requireAuth, requireRole('student'));

// POST /api/reports { target_type: 'user'|'review', target_id, reason }
router.post('/', (req, res) => {
  const { target_type, target_id, reason } = req.body || {};
  if (!['user', 'review'].includes(target_type) || !Number.isInteger(Number(target_id)) || Number(target_id) <= 0)
    return res.status(400).json({ error: "target_type must be 'user' or 'review' and target_id must be valid" });
  if (typeof reason !== 'string' || !reason.trim()) return res.status(400).json({ error: 'A reason is required' });
  if (reason.trim().length > 2000) return res.status(400).json({ error: 'Reason must be 2000 characters or fewer' });

  if (target_type === 'user') {
    const target = db.prepare("SELECT id, role FROM users WHERE id = ? AND is_active = 1").get(Number(target_id));
    if (!target || target.role !== 'student') return res.status(404).json({ error: 'Student account not found' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'You cannot report your own account' });
  } else {
    const review = db.prepare('SELECT id, rater_id, ratee_id FROM ratings WHERE id = ?').get(Number(target_id));
    if (!review) return res.status(404).json({ error: 'Review not found' });
    if (review.rater_id === req.user.id) return res.status(400).json({ error: 'You cannot report your own review' });
  }
  const info = db.prepare('INSERT INTO reports (reporter_id,target_type,target_id,reason) VALUES (?,?,?,?)')
    .run(req.user.id, target_type, Number(target_id), reason.trim());
  res.status(201).json(db.prepare('SELECT * FROM reports WHERE id = ?').get(info.lastInsertRowid));
});

// GET /api/reports/mine
router.get('/mine', (req, res) => {
  res.json(db.prepare('SELECT id,target_type,target_id,reason,status,created_at,reviewed_at FROM reports WHERE reporter_id = ? ORDER BY created_at DESC')
    .all(req.user.id));
});

module.exports = router;
