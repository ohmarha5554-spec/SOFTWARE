const router = require('express').Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { createNotification } = require('../lib/notify');

router.use(requireAuth);

function participantMatch(matchId, userId) {
  return db.prepare("SELECT * FROM match_requests WHERE id = ? AND status = 'accepted' AND (requester_id = ? OR provider_id = ?)")
    .get(matchId, userId, userId);
}

// GET /api/messages/conversations
router.get('/conversations', (req, res) => {
  const rows = db.prepare(`
    SELECT m.id AS match_id, s.name AS skill,
      CASE WHEN m.requester_id = @me THEN pu.id ELSE ru.id END AS partner_id,
      CASE WHEN m.requester_id = @me THEN pu.name ELSE ru.name END AS partner_name,
      (SELECT body FROM messages x WHERE x.match_id=m.id ORDER BY x.id DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM messages x WHERE x.match_id=m.id ORDER BY x.id DESC LIMIT 1) AS last_message_at,
      (SELECT COUNT(*) FROM messages x WHERE x.match_id=m.id AND x.sender_id != @me AND x.read_at IS NULL) AS unread_count
    FROM match_requests m JOIN skills s ON s.id=m.skill_id
    JOIN users ru ON ru.id=m.requester_id JOIN users pu ON pu.id=m.provider_id
    WHERE m.status='accepted' AND (m.requester_id=@me OR m.provider_id=@me)
    ORDER BY COALESCE(last_message_at,m.created_at) DESC`).all({ me: req.user.id });
  res.json(rows);
});

// GET /api/messages/unread-count
router.get('/unread-count', (req, res) => {
  const row = db.prepare(`SELECT COUNT(*) AS count FROM messages x JOIN match_requests m ON m.id=x.match_id
    WHERE m.status = 'accepted' AND x.sender_id != ? AND x.read_at IS NULL AND (m.requester_id=? OR m.provider_id=?)`)
    .get(req.user.id, req.user.id, req.user.id);
  res.json(row);
});

// GET /api/messages/:matchId - marks incoming messages as read when the chat is opened.
router.get('/:matchId', (req, res) => {
  const match = participantMatch(req.params.matchId, req.user.id);
  if (!match) return res.status(404).json({ error: 'Accepted conversation not found' });
  db.prepare('UPDATE messages SET read_at = datetime(\'now\') WHERE match_id = ? AND sender_id != ? AND read_at IS NULL')
    .run(match.id, req.user.id);
  res.json(db.prepare(`SELECT x.id,x.match_id,x.sender_id,u.name AS sender_name,x.body,x.read_at,x.created_at
    FROM messages x JOIN users u ON u.id=x.sender_id WHERE x.match_id=? ORDER BY x.id`).all(match.id));
});

// POST /api/messages/:matchId { body }
router.post('/:matchId', (req, res) => {
  const match = participantMatch(req.params.matchId, req.user.id);
  if (!match) return res.status(404).json({ error: 'Accepted conversation not found' });
  const body = req.body && req.body.body;
  if (typeof body !== 'string' || !body.trim()) return res.status(400).json({ error: 'Message body is required' });
  if (body.trim().length > 4000) return res.status(400).json({ error: 'Message must be 4000 characters or fewer' });
  const trimmed = body.trim();
  const info = db.prepare('INSERT INTO messages (match_id,sender_id,body) VALUES (?,?,?)').run(match.id, req.user.id, trimmed);
  const partnerId = req.user.id === match.requester_id ? match.provider_id : match.requester_id;
  createNotification(partnerId, {
    type: 'message',
    title: `New message from ${req.user.name}`,
    body: trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed,
    link_tab: 'messages',
  });
  res.status(201).json(db.prepare(`SELECT x.id,x.match_id,x.sender_id,u.name AS sender_name,x.body,x.read_at,x.created_at
    FROM messages x JOIN users u ON u.id=x.sender_id WHERE x.id=?`).get(info.lastInsertRowid));
});

module.exports = router;
