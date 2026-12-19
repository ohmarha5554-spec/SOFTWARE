const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

// POST /api/ratings  { session_id, score (1-5), comment? }
// Each participant of a COMPLETED session rates the other one, once.
router.post('/', requireAuth, (req, res) => {
  const { session_id, score, comment } = req.body || {};
  const se = db.prepare(`SELECT se.*, m.requester_id, m.provider_id FROM sessions se
                         JOIN match_requests m ON m.id = se.match_id WHERE se.id = ?`).get(session_id);
  if (!se) return res.status(404).json({ error: 'Session not found' });
  if (![se.requester_id, se.provider_id].includes(req.user.id)) return res.status(403).json({ error: 'Not your session' });
  if (se.status !== 'completed') return res.status(400).json({ error: 'You can only rate completed sessions' });
  if (!Number.isInteger(score) || score < 1 || score > 5) return res.status(400).json({ error: 'score must be an integer from 1 to 5' });
  const ratee = req.user.id === se.requester_id ? se.provider_id : se.requester_id;
  try {
    const cleanComment = typeof comment === 'string' && comment.trim() ? comment.trim() : null;
    const info = db.prepare('INSERT INTO ratings (session_id, rater_id, ratee_id, score, comment) VALUES (?,?,?,?,?)')
      .run(se.id, req.user.id, ratee, score, cleanComment);
    res.status(201).json(db.prepare('SELECT * FROM ratings WHERE id = ?').get(info.lastInsertRowid));
  } catch {
    res.status(409).json({ error: 'You already rated this session' });
  }
});

// PATCH /api/ratings/:id/reply { reply } -> ratee replies to a received review
router.patch('/:id/reply', requireAuth, (req, res) => {
  const review = db.prepare('SELECT * FROM ratings WHERE id = ?').get(req.params.id);
  if (!review) return res.status(404).json({ error: 'Review not found' });
  if (review.ratee_id !== req.user.id) return res.status(403).json({ error: 'Only the reviewed student can reply' });
  const { reply } = req.body || {};
  if (typeof reply !== 'string' || !reply.trim()) return res.status(400).json({ error: 'Reply cannot be empty' });
  if (reply.trim().length > 1000) return res.status(400).json({ error: 'Reply must be 1000 characters or fewer' });
  db.prepare("UPDATE ratings SET reply = ?, replied_at = datetime('now') WHERE id = ?").run(reply.trim(), review.id);
  res.json(db.prepare('SELECT * FROM ratings WHERE id = ?').get(review.id));
});

// GET /api/ratings/user/:id  -> average + list of reviews
router.get('/user/:id', requireAuth, (req, res) => {
  const stats = db.prepare('SELECT COUNT(*) AS count, ROUND(AVG(score),2) AS average FROM ratings WHERE ratee_id = ?').get(req.params.id);
  const reviews = db.prepare(`
    SELECT r.id, r.session_id, r.rater_id, r.ratee_id, r.score, r.comment, r.reply, r.replied_at, r.created_at,
      u.name AS rater_name, s.name AS skill
    FROM ratings r
    JOIN users u ON u.id = r.rater_id
    JOIN sessions se ON se.id = r.session_id
    JOIN match_requests m ON m.id = se.match_id
    JOIN skills s ON s.id = m.skill_id
    WHERE r.ratee_id = ?
    ORDER BY r.created_at DESC
  `).all(req.params.id);
  res.json({ ...stats, reviews });
});

module.exports = router;
