const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);

function getAcceptedMatch(matchId, userId) {
  return db.prepare("SELECT * FROM match_requests WHERE id=? AND status='accepted' AND (requester_id=? OR provider_id=?)")
    .get(matchId, userId, userId);
}

// GET /api/learning/:matchId - goals and shared resources for an accepted exchange.
router.get('/:matchId', (req, res) => {
  const match = getAcceptedMatch(req.params.matchId, req.user.id);
  if (!match) return res.status(404).json({ error: 'Accepted exchange not found' });
  const goals = db.prepare(`SELECT g.*,u.name AS owner_name FROM learning_goals g JOIN users u ON u.id=g.owner_id
    WHERE g.match_id=? ORDER BY g.created_at DESC`).all(match.id);
  const resources = db.prepare(`SELECT r.*,u.name AS added_by_name FROM learning_resources r JOIN users u ON u.id=r.added_by
    WHERE r.match_id=? ORDER BY r.created_at DESC`).all(match.id);
  const completedGoals = goals.filter((g) => g.status === 'completed').length;
  const summary = {
    total_goals: goals.length,
    completed_goals: completedGoals,
    in_progress_goals: goals.filter((g) => g.status === 'in_progress').length,
    progress_percent: goals.length ? Math.round((completedGoals / goals.length) * 100) : 0,
  };
  res.json({ summary, goals, resources });
});

// POST /api/learning/:matchId/goals { title, description? }
router.post('/:matchId/goals', (req, res) => {
  const match = getAcceptedMatch(req.params.matchId, req.user.id);
  if (!match) return res.status(404).json({ error: 'Accepted exchange not found' });
  const { title, description } = req.body || {};
  if (typeof title !== 'string' || !title.trim()) return res.status(400).json({ error: 'Goal title is required' });
  if (title.trim().length > 180) return res.status(400).json({ error: 'Goal title must be 180 characters or fewer' });
  const cleanDescription = typeof description === 'string' && description.trim() ? description.trim() : null;
  const info = db.prepare('INSERT INTO learning_goals (match_id,owner_id,title,description) VALUES (?,?,?,?)')
    .run(match.id, req.user.id, title.trim(), cleanDescription);
  res.status(201).json(db.prepare('SELECT * FROM learning_goals WHERE id=?').get(info.lastInsertRowid));
});

// PATCH /api/learning/goals/:id { title?, description?, status?, notes? }
router.patch('/goals/:id', (req, res) => {
  const goal = db.prepare('SELECT * FROM learning_goals WHERE id=?').get(req.params.id);
  if (!goal) return res.status(404).json({ error: 'Goal not found' });
  const match = getAcceptedMatch(goal.match_id, req.user.id);
  if (!match) return res.status(403).json({ error: 'Not a participant in this exchange' });
  const { title, description, status, notes } = req.body || {};
  if (title !== undefined) {
    if (typeof title !== 'string' || !title.trim()) return res.status(400).json({ error: 'Goal title cannot be empty' });
    if (title.trim().length > 180) return res.status(400).json({ error: 'Goal title must be 180 characters or fewer' });
  }
  if (description !== undefined && description !== null && typeof description !== 'string') {
    return res.status(400).json({ error: 'description must be a string' });
  }
  if (status !== undefined && !['not_started','in_progress','completed'].includes(status))
    return res.status(400).json({ error: 'Invalid goal status' });
  if (notes !== undefined && notes !== null && typeof notes !== 'string') return res.status(400).json({ error: 'notes must be a string' });
  db.prepare(`UPDATE learning_goals
    SET title=COALESCE(?,title), description=COALESCE(?,description), status=COALESCE(?,status), notes=COALESCE(?,notes), updated_at=datetime('now')
    WHERE id=?`)
    .run(title !== undefined ? title.trim() : null, description ?? null, status ?? null, notes ?? null, goal.id);
  res.json(db.prepare('SELECT * FROM learning_goals WHERE id=?').get(goal.id));
});

// DELETE /api/learning/goals/:id
router.delete('/goals/:id', (req, res) => {
  const goal = db.prepare('SELECT * FROM learning_goals WHERE id=?').get(req.params.id);
  if (!goal) return res.status(404).json({ error: 'Goal not found' });
  const match = getAcceptedMatch(goal.match_id, req.user.id);
  if (!match) return res.status(403).json({ error: 'Not a participant in this exchange' });
  db.prepare('DELETE FROM learning_goals WHERE id=?').run(goal.id);
  res.status(204).end();
});

// POST /api/learning/:matchId/resources { title, url, description? }
router.post('/:matchId/resources', (req, res) => {
  const match = getAcceptedMatch(req.params.matchId, req.user.id);
  if (!match) return res.status(404).json({ error: 'Accepted exchange not found' });
  const { title, url, description } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || typeof url !== 'string')
    return res.status(400).json({ error: 'title and url are required' });
  let parsed;
  try { parsed = new URL(url); } catch { return res.status(400).json({ error: 'Invalid resource URL' }); }
  if (!['http:', 'https:'].includes(parsed.protocol)) return res.status(400).json({ error: 'Only HTTP and HTTPS resource URLs are allowed' });
  const info = db.prepare('INSERT INTO learning_resources (match_id,added_by,title,url,description) VALUES (?,?,?,?,?)')
    .run(match.id, req.user.id, title.trim(), parsed.toString(), description || null);
  res.status(201).json(db.prepare('SELECT * FROM learning_resources WHERE id=?').get(info.lastInsertRowid));
});

// DELETE /api/learning/resources/:id
router.delete('/resources/:id', (req, res) => {
  const resource = db.prepare('SELECT * FROM learning_resources WHERE id=?').get(req.params.id);
  if (!resource) return res.status(404).json({ error: 'Resource not found' });
  const match = getAcceptedMatch(resource.match_id, req.user.id);
  if (!match) return res.status(403).json({ error: 'Not a participant in this exchange' });
  db.prepare('DELETE FROM learning_resources WHERE id=?').run(resource.id);
  res.status(204).end();
});

module.exports = router;
