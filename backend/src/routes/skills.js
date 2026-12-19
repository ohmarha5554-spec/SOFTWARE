const router = require('express').Router();
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

// GET /api/skills?q=&category=   (public catalog)
router.get('/', (req, res) => {
  const { q = '', category } = req.query;
  const rows = db
    .prepare(`SELECT * FROM skills WHERE name LIKE ? AND (? IS NULL OR category = ?) ORDER BY name`)
    .all(`%${q}%`, category || null, category || null);
  res.json(rows);
});

// POST /api/skills  { name, category }  (admin)
router.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const { name, category } = req.body || {};
  if (!name || typeof name !== 'string' || !name.trim()) return res.status(400).json({ error: 'name is required' });
  const cleanCategory = typeof category === 'string' && category.trim() ? category.trim() : 'General';
  try {
    const info = db.prepare('INSERT INTO skills (name, category) VALUES (?,?)').run(name.trim(), cleanCategory);
    res.status(201).json(db.prepare('SELECT * FROM skills WHERE id = ?').get(info.lastInsertRowid));
  } catch {
    res.status(409).json({ error: 'Skill already exists' });
  }
});

// PATCH /api/skills/categories/rename { old_category, new_category } (admin)
router.patch('/categories/rename', requireAuth, requireRole('admin'), (req, res) => {
  const { old_category, new_category } = req.body || {};
  if (typeof old_category !== 'string' || !old_category.trim() || typeof new_category !== 'string' || !new_category.trim()) {
    return res.status(400).json({ error: 'old_category and new_category are required' });
  }
  const info = db.prepare('UPDATE skills SET category = ? WHERE category = ?').run(new_category.trim(), old_category.trim());
  if (!info.changes) return res.status(404).json({ error: 'Category not found' });
  res.json({ old_category: old_category.trim(), new_category: new_category.trim(), updated: info.changes });
});

// DELETE /api/skills/categories/:category (admin)
router.delete('/categories/:category', requireAuth, requireRole('admin'), (req, res) => {
  const category = String(req.params.category || '').trim();
  if (!category) return res.status(400).json({ error: 'category is required' });
  const existing = db.prepare('SELECT id FROM skills WHERE category = ?').all(category);
  if (!existing.length) return res.status(404).json({ error: 'Category not found' });
  try {
    db.prepare('DELETE FROM skills WHERE category = ?').run(category);
    res.status(204).end();
  } catch (err) {
    if (err && err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      return res.status(409).json({ error: 'Cannot delete a category whose skills are used in active exchange requests' });
    }
    throw err;
  }
});

// DELETE /api/skills/:id  (admin)
router.delete('/:id', requireAuth, requireRole('admin'), (req, res) => {
  try {
    const info = db.prepare('DELETE FROM skills WHERE id = ?').run(req.params.id);
    info.changes ? res.status(204).end() : res.status(404).json({ error: 'Skill not found' });
  } catch (err) {
    if (err && err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      return res.status(409).json({ error: 'Cannot delete a skill referenced by existing exchange requests' });
    }
    throw err;
  }
});

// ---- My skills (offer / want) ----

// GET /api/skills/mine
router.get('/mine', requireAuth, (req, res) => {
  res.json(
    db.prepare(`SELECT us.id, us.type, us.level, s.id AS skill_id, s.name, s.category
                FROM user_skills us JOIN skills s ON s.id = us.skill_id
                WHERE us.user_id = ? ORDER BY us.type, s.name`).all(req.user.id)
  );
});

// POST /api/skills/mine  { skill_id, type: 'offer'|'want', level? }
router.post('/mine', requireAuth, (req, res) => {
  const { skill_id, type, level } = req.body || {};
  if (!['offer', 'want'].includes(type)) return res.status(400).json({ error: "type must be 'offer' or 'want'" });
  const normalizedLevel = level === undefined ? 'beginner' : String(level).trim().toLowerCase();
  if (!['beginner', 'intermediate', 'advanced'].includes(normalizedLevel)) {
    return res.status(400).json({ error: "level must be 'beginner', 'intermediate', or 'advanced'" });
  }
  if (!db.prepare('SELECT 1 FROM skills WHERE id = ?').get(skill_id)) return res.status(404).json({ error: 'Skill not found' });
  try {
    const info = db.prepare('INSERT INTO user_skills (user_id, skill_id, type, level) VALUES (?,?,?,?)')
      .run(req.user.id, skill_id, type, normalizedLevel);
    res.status(201).json({ id: info.lastInsertRowid, skill_id, type, level: normalizedLevel });
  } catch {
    res.status(409).json({ error: 'Already added' });
  }
});

// DELETE /api/skills/mine/:id
router.delete('/mine/:id', requireAuth, (req, res) => {
  const info = db.prepare('DELETE FROM user_skills WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  info.changes ? res.status(204).end() : res.status(404).json({ error: 'Not found' });
});

module.exports = router;
