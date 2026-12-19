const db = require('../db');

function createNotification(userId, { type = 'general', title, body, link_tab = null }) {
  if (!userId || !title || !body) return null;
  const info = db.prepare(
    'INSERT INTO notifications (user_id, type, title, body, link_tab) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, type, title, body, link_tab);
  return info.lastInsertRowid;
}

module.exports = { createNotification };
