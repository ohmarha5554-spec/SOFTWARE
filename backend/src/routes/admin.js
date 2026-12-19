const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
router.use(requireAuth, requireRole('admin'));

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  const count = (sql) => db.prepare(sql).get().c;
  res.json({
    users: count("SELECT COUNT(*) c FROM users WHERE role='student'"),
    active_users: count("SELECT COUNT(*) c FROM users WHERE role='student' AND is_active=1"),
    skills: count('SELECT COUNT(*) c FROM skills'),
    matches: count('SELECT COUNT(*) c FROM match_requests'),
    sessions: count('SELECT COUNT(*) c FROM sessions'),
    completed_sessions: count("SELECT COUNT(*) c FROM sessions WHERE status='completed'"),
    pending_reports: count("SELECT COUNT(*) c FROM reports WHERE status='pending'"),
    messages: count('SELECT COUNT(*) c FROM messages'),
    learning_goals: count('SELECT COUNT(*) c FROM learning_goals'),
    average_rating: db.prepare('SELECT ROUND(AVG(score),2) a FROM ratings').get().a,
  });
});

// GET /api/admin/users
router.get('/users', (req, res) => {
  res.json(db.prepare('SELECT id, name, email, role, major, is_active, created_at FROM users ORDER BY created_at DESC').all());
});

// PATCH /api/admin/users/:id { is_active: boolean }
router.patch('/users/:id', (req, res) => {
  const { is_active } = req.body || {};
  if (typeof is_active !== 'boolean') return res.status(400).json({ error: 'is_active (boolean) is required' });
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: 'You cannot disable yourself' });
  const info = db.prepare("UPDATE users SET is_active = ? WHERE id = ? AND role='student'").run(is_active ? 1 : 0, req.params.id);
  info.changes ? res.json({ id: Number(req.params.id), is_active }) : res.status(404).json({ error: 'Student not found' });
});

// GET /api/admin/reports?status=pending|actioned|dismissed
router.get('/reports', (req, res) => {
  const status = req.query.status || null;
  if (status && !['pending','actioned','dismissed'].includes(status)) return res.status(400).json({ error: 'Invalid report status' });
  res.json(db.prepare(`
    SELECT r.*, reporter.name AS reporter_name, reviewer.name AS reviewer_name,
      CASE WHEN r.target_type='user' THEN target_user.name ELSE review_user.name END AS target_name,
      CASE WHEN r.target_type='review' THEN review.score ELSE NULL END AS review_score,
      CASE WHEN r.target_type='review' THEN review.comment ELSE NULL END AS review_comment
    FROM reports r JOIN users reporter ON reporter.id=r.reporter_id
    LEFT JOIN users reviewer ON reviewer.id=r.reviewed_by
    LEFT JOIN users target_user ON r.target_type='user' AND target_user.id=r.target_id
    LEFT JOIN ratings review ON r.target_type='review' AND review.id=r.target_id
    LEFT JOIN users review_user ON review_user.id=review.ratee_id
    WHERE (? IS NULL OR r.status=?) ORDER BY r.created_at DESC`).all(status, status));
});

// PATCH /api/admin/reports/:id { action: dismiss|suspend_account|delete_account|delete_review, note? }
router.patch('/reports/:id', (req, res) => {
  const report = db.prepare('SELECT * FROM reports WHERE id=?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Report not found' });
  if (report.status !== 'pending') return res.status(409).json({ error: `Report already ${report.status}` });
  const { action, note } = req.body || {};
  const allowed = ['dismiss','suspend_account','delete_account','delete_review'];
  if (!allowed.includes(action)) return res.status(400).json({ error: `action must be one of: ${allowed.join(', ')}` });
  if (action === 'dismiss') {
    db.prepare("UPDATE reports SET status='dismissed', reviewed_by=?, admin_note=?, reviewed_at=datetime('now') WHERE id=?")
      .run(req.user.id, note || null, report.id);
    return res.json(db.prepare('SELECT * FROM reports WHERE id=?').get(report.id));
  }
  if (action === 'suspend_account' || action === 'delete_account') {
    if (report.target_type !== 'user') return res.status(400).json({ error: 'This action requires a user report' });
    const target = db.prepare("SELECT id,role FROM users WHERE id=?").get(report.target_id);
    if (!target || target.role !== 'student') return res.status(404).json({ error: 'Reported student no longer exists' });
    if (target.id === req.user.id) return res.status(400).json({ error: 'You cannot moderate your own account' });
    if (action === 'suspend_account') db.prepare('UPDATE users SET is_active=0 WHERE id=?').run(target.id);
    else {
      db.prepare('DELETE FROM users WHERE id=?').run(target.id);
      db.prepare("UPDATE reports SET status='actioned', reviewed_by=?, admin_note=COALESCE(admin_note, 'Target account deleted'), reviewed_at=datetime('now') WHERE id != ? AND target_type='user' AND target_id=? AND status='pending'")
        .run(req.user.id, report.id, target.id);
    }
  } else {
    if (report.target_type !== 'review') return res.status(400).json({ error: 'This action requires a review report' });
    const review = db.prepare('SELECT id FROM ratings WHERE id=?').get(report.target_id);
    if (!review) return res.status(404).json({ error: 'Reported review no longer exists' });
    db.prepare('DELETE FROM ratings WHERE id=?').run(review.id);
    db.prepare("UPDATE reports SET status='actioned', reviewed_by=?, admin_note=COALESCE(admin_note, 'Target review deleted'), reviewed_at=datetime('now') WHERE id != ? AND target_type='review' AND target_id=? AND status='pending'")
      .run(req.user.id, report.id, review.id);
  }
  db.prepare("UPDATE reports SET status='actioned', reviewed_by=?, admin_note=?, reviewed_at=datetime('now') WHERE id=?")
    .run(req.user.id, note || null, report.id);
  res.json(db.prepare('SELECT * FROM reports WHERE id=?').get(report.id));
});

module.exports = router;
