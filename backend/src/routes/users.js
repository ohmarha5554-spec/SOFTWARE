const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);

function getUserSkills(userId) {
  const rows = db.prepare(`
    SELECT us.id, us.type, us.level, s.id AS skill_id, s.name, s.category
    FROM user_skills us
    JOIN skills s ON s.id = us.skill_id
    WHERE us.user_id = ?
    ORDER BY us.type, s.name
  `).all(userId);

  return {
    offered_skills: rows.filter((r) => r.type === 'offer'),
    wanted_skills: rows.filter((r) => r.type === 'want'),
  };
}

// GET /api/users?q=&skill_id=  (browse active students)
router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim();
  const skillId = req.query.skill_id ? Number(req.query.skill_id) : null;
  if (req.query.skill_id && (!Number.isInteger(skillId) || skillId <= 0)) {
    return res.status(400).json({ error: 'Invalid skill_id' });
  }

  const students = db.prepare(`
    SELECT u.id, u.name, u.major, u.bio, u.created_at,
      (SELECT COUNT(*) FROM ratings r WHERE r.ratee_id = u.id) AS rating_count,
      (SELECT ROUND(AVG(r.score), 2) FROM ratings r WHERE r.ratee_id = u.id) AS avg_rating
    FROM users u
    WHERE u.role = 'student'
      AND u.is_active = 1
      AND u.id != @me
      AND (@q = '' OR u.name LIKE @like OR COALESCE(u.major, '') LIKE @like OR COALESCE(u.bio, '') LIKE @like)
      AND (@skillId IS NULL OR EXISTS (
        SELECT 1 FROM user_skills us WHERE us.user_id = u.id AND us.skill_id = @skillId AND us.type = 'offer'
      ))
    ORDER BY avg_rating DESC, u.name
  `).all({ me: req.user.id, q, like: `%${q}%`, skillId });

  const enriched = students.map((student) => ({
    ...student,
    ...getUserSkills(student.id),
  }));

  res.json(enriched);
});

// GET /api/users/:id  (view student profile)
router.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const user = db.prepare(`
    SELECT id, name, role, major, bio, created_at
    FROM users
    WHERE id = ? AND role = 'student' AND is_active = 1
  `).get(id);

  if (!user) {
    return res.status(404).json({ error: 'Student not found' });
  }

  const rating = db.prepare(`
    SELECT COUNT(*) AS count, ROUND(AVG(score), 2) AS average
    FROM ratings
    WHERE ratee_id = ?
  `).get(id);

  res.json({
    ...user,
    ...getUserSkills(id),
    rating,
  });
});

module.exports = router;
