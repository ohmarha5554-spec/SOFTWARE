const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

// GET /api/notifications?unread=true|false
router.get('/', (req, res) => {
  const onlyUnread = req.query.unread === 'true';
  const items = db.prepare(`
    SELECT * FROM notifications
    WHERE user_id = ? AND (? = 0 OR is_read = 0)
    ORDER BY created_at DESC, id DESC
    LIMIT 100
  `).all(req.user.id, onlyUnread ? 1 : 0);

  const summary = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END) AS unread_count,
      SUM(CASE WHEN is_read = 0 AND type = 'session' THEN 1 ELSE 0 END) AS unread_session_count,
      SUM(CASE WHEN is_read = 0 AND type = 'profile' THEN 1 ELSE 0 END) AS unread_profile_count
    FROM notifications
    WHERE user_id = ?
  `).get(req.user.id);

  res.json({
    unread_count: summary.unread_count || 0,
    unread_session_count: summary.unread_session_count || 0,
    unread_profile_count: summary.unread_profile_count || 0,
    total: summary.total || 0,
    items: items.map((item) => ({ ...item, is_read: !!item.is_read })),
  });
});

// PATCH /api/notifications/read-all
router.patch('/read-all', (req, res) => {
  const info = db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(req.user.id);
  res.json({ updated: info.changes });
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', (req, res) => {
  const info = db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Notification not found' });
  const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id);
  res.json({ ...row, is_read: !!row.is_read });
});

module.exports = router;
