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

function getUserAvailability(userId) {
  return db.prepare(`
    SELECT id, day_of_week, start_time, end_time, mode, status
    FROM availability_slots
    WHERE user_id = ?
    ORDER BY CASE day_of_week
      WHEN 'Monday' THEN 0 WHEN 'Tuesday' THEN 1 WHEN 'Wednesday' THEN 2
      WHEN 'Thursday' THEN 3 WHEN 'Friday' THEN 4 WHEN 'Saturday' THEN 5
      WHEN 'Sunday' THEN 6 ELSE 99 END, start_time
  `).all(userId);
}

// GET /api/users/saved  (shortlist of saved partners)
router.get('/saved', (req, res) => {
  const rows = db.prepare(`
    SELECT sp.id AS saved_id, sp.created_at AS saved_at,
      u.id AS user_id, u.name, u.major, u.bio,
      (SELECT ROUND(AVG(r.score), 2) FROM ratings r WHERE r.ratee_id = u.id) AS avg_rating
    FROM saved_partners sp
    JOIN users u ON u.id = sp.partner_id AND u.is_active = 1 AND u.role = 'student'
    WHERE sp.user_id = ?
    ORDER BY sp.created_at DESC
  `).all(req.user.id);

  res.json(rows.map((r) => ({
    ...r,
    ...getUserSkills(r.user_id),
    availability: getUserAvailability(r.user_id),
  })));
});

// POST /api/users/saved { partner_id }
router.post('/saved', (req, res) => {
  const partnerId = Number(req.body?.partner_id);
  if (!Number.isInteger(partnerId) || partnerId <= 0) {
    return res.status(400).json({ error: 'Valid partner_id is required' });
  }
  if (partnerId === req.user.id) {
    return res.status(400).json({ error: 'You cannot save yourself' });
  }
  const partner = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'student' AND is_active = 1").get(partnerId);
  if (!partner) return res.status(404).json({ error: 'Student not found' });

  db.prepare('INSERT OR IGNORE INTO saved_partners (user_id, partner_id) VALUES (?, ?)').run(req.user.id, partnerId);
  res.status(201).json({ partner_id: partnerId, saved: true });
});

// DELETE /api/users/saved/:partnerId
router.delete('/saved/:partnerId', (req, res) => {
  const partnerId = Number(req.params.partnerId);
  const info = db.prepare('DELETE FROM saved_partners WHERE user_id = ? AND partner_id = ?').run(req.user.id, partnerId);
  info.changes ? res.status(204).end() : res.status(404).json({ error: 'Saved partner not found' });
});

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
    availability: getUserAvailability(student.id),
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
    SELECT id, name, role, major, bio, created_at, updated_at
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
    availability: getUserAvailability(id),
    rating,
  });
});

module.exports = router;
