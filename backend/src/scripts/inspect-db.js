// Live SQLite database snapshot utility for CSE251 integration verification & demo video proof.
require('dotenv').config();
const db = require('../db');

const TABLES = [
  'users',
  'email_verifications',
  'skills',
  'user_skills',
  'availability_slots',
  'saved_partners',
  'match_requests',
  'sessions',
  'ratings',
  'reports',
  'messages',
  'learning_goals',
  'learning_resources',
  'notifications',
];

function countTable(table) {
  return db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count;
}

console.log('=== SkillExchange SQLite Live Snapshot ===');
console.log('Timestamp:', new Date().toISOString());
console.log('\n--- Row Counts (14 Tables) ---');
console.table(TABLES.map((table) => ({ table, rows: countTable(table) })));

console.log('\n--- Latest Users ---');
console.table(
  db
    .prepare('SELECT id, name, email, role, is_active, email_verified, created_at FROM users ORDER BY id DESC LIMIT 8')
    .all()
);

console.log('\n--- Latest Match Requests ---');
console.table(
  db
    .prepare(`
      SELECT m.id, ru.name AS requester, pu.name AS provider, s.name AS skill, m.status, m.target_sessions, m.created_at
      FROM match_requests m
      JOIN users ru ON ru.id = m.requester_id
      JOIN users pu ON pu.id = m.provider_id
      JOIN skills s ON s.id = m.skill_id
      ORDER BY m.id DESC LIMIT 6
    `)
    .all()
);

console.log('\n--- Latest Sessions ---');
console.table(
  db
    .prepare('SELECT id, match_id, scheduled_at, duration_minutes, location, status FROM sessions ORDER BY id DESC LIMIT 6')
    .all()
);

console.log('\n--- Latest Notifications ---');
console.table(
  db
    .prepare('SELECT id, user_id, type, title, is_read, created_at FROM notifications ORDER BY id DESC LIMIT 6')
    .all()
);
