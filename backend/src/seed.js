// Creates demo data: 1 admin, 6 student team accounts, skills, availability, matches, sessions, chat, learning & moderation.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

function seedDatabase() {
  const skills = [
    ['Python', 'Programming'], ['JavaScript', 'Programming'], ['Java', 'Programming'], ['SQL', 'Programming'],
    ['UI/UX Design', 'Design'], ['Graphic Design', 'Design'], ['Figma', 'Design'], ['Prototyping', 'Design'],
    ['English Conversation', 'Languages'], ['German', 'Languages'],
    ['Public Speaking', 'Study support'], ['Excel', 'Study support'], ['Data Visualization', 'Programming'],
  ];
  const insSkill = db.prepare('INSERT OR IGNORE INTO skills (name, category) VALUES (?,?)');
  skills.forEach((s) => insSkill.run(...s));

  const insUser = db.prepare("INSERT OR IGNORE INTO users (name, email, password_hash, role, major, bio, updated_at) VALUES (?,?,?,?,?,?,datetime('now'))");
  const pw = bcrypt.hashSync('123456', 10);
  insUser.run('Admin', 'admin@aiu.edu.eg', pw, 'admin', null, 'Platform administrator');
  insUser.run('Shahd Emad', 'shahd@aiu.edu.eg', pw, 'student', 'Computer Science · AIU', 'Interested in Python backend systems and UI/UX collaboration.');
  insUser.run('Omar Hany Adel', 'omar@aiu.edu.eg', pw, 'student', 'Computer Science · AIU', 'Working on backend APIs, UI systems, and Figma prototyping.');
  insUser.run('Ali Mohamed', 'ali@aiu.edu.eg', pw, 'student', 'Computer Science · AIU', 'Database modeling, SQL queries, and presentation practice.');
  insUser.run('Ahmed Genidy', 'ahmed@aiu.edu.eg', pw, 'student', 'Computer Science · AIU', 'Frontend interfaces, JavaScript, and responsive web design.');
  insUser.run('Moamen', 'moamen@aiu.edu.eg', pw, 'student', 'Computer Science · AIU', 'Deployment pipelines and cloud hosting.');
  insUser.run('Mohannad', 'mohannad@aiu.edu.eg', pw, 'student', 'Computer Science · AIU', 'UI prototypes and visual design workflows.');

  const uid = (e) => db.prepare('SELECT id FROM users WHERE email = ?').get(e).id;
  const sid = (n) => db.prepare('SELECT id FROM skills WHERE name = ?').get(n).id;

  const link = db.prepare('INSERT OR IGNORE INTO user_skills (user_id, skill_id, type, level) VALUES (?,?,?,?)');
  link.run(uid('shahd@aiu.edu.eg'), sid('Python'), 'offer', 'advanced');
  link.run(uid('shahd@aiu.edu.eg'), sid('Data Visualization'), 'offer', 'intermediate');
  link.run(uid('shahd@aiu.edu.eg'), sid('UI/UX Design'), 'want', 'beginner');
  link.run(uid('shahd@aiu.edu.eg'), sid('Figma'), 'want', 'beginner');

  link.run(uid('omar@aiu.edu.eg'), sid('UI/UX Design'), 'offer', 'intermediate');
  link.run(uid('omar@aiu.edu.eg'), sid('Figma'), 'offer', 'advanced');
  link.run(uid('omar@aiu.edu.eg'), sid('Prototyping'), 'offer', 'intermediate');
  link.run(uid('omar@aiu.edu.eg'), sid('Python'), 'want', 'intermediate');
  link.run(uid('omar@aiu.edu.eg'), sid('Data Visualization'), 'want', 'beginner');

  link.run(uid('ali@aiu.edu.eg'), sid('SQL'), 'offer', 'advanced');
  link.run(uid('ali@aiu.edu.eg'), sid('Python'), 'offer', 'intermediate');
  link.run(uid('ali@aiu.edu.eg'), sid('Public Speaking'), 'want', 'beginner');
  link.run(uid('ali@aiu.edu.eg'), sid('UI/UX Design'), 'want', 'beginner');

  link.run(uid('ahmed@aiu.edu.eg'), sid('JavaScript'), 'offer', 'advanced');
  link.run(uid('ahmed@aiu.edu.eg'), sid('Python'), 'offer', 'intermediate');
  link.run(uid('ahmed@aiu.edu.eg'), sid('SQL'), 'want', 'beginner');
  link.run(uid('ahmed@aiu.edu.eg'), sid('Prototyping'), 'want', 'beginner');

  link.run(uid('moamen@aiu.edu.eg'), sid('Java'), 'offer', 'intermediate');
  link.run(uid('moamen@aiu.edu.eg'), sid('English Conversation'), 'want', 'intermediate');

  link.run(uid('mohannad@aiu.edu.eg'), sid('Graphic Design'), 'offer', 'advanced');
  link.run(uid('mohannad@aiu.edu.eg'), sid('JavaScript'), 'want', 'beginner');

  const hasAvailability = db.prepare('SELECT COUNT(*) AS c FROM availability_slots').get().c;
  if (hasAvailability === 0) {
    const insSlot = db.prepare('INSERT INTO availability_slots (user_id, day_of_week, start_time, end_time, mode, status) VALUES (?,?,?,?,?,?)');
    insSlot.run(uid('omar@aiu.edu.eg'), 'Monday', '10:00', '11:00', 'Online', 'Open');
    insSlot.run(uid('omar@aiu.edu.eg'), 'Tuesday', '14:00', '15:30', 'On campus', 'Open');
    insSlot.run(uid('omar@aiu.edu.eg'), 'Thursday', '11:00', '12:00', 'Online', 'Open');
    insSlot.run(uid('omar@aiu.edu.eg'), 'Saturday', '16:00', '17:00', 'Online', 'Open');

    insSlot.run(uid('shahd@aiu.edu.eg'), 'Tuesday', '14:00', '15:00', 'Online', 'Open');
    insSlot.run(uid('shahd@aiu.edu.eg'), 'Thursday', '15:00', '16:30', 'Online', 'Open');
    insSlot.run(uid('ali@aiu.edu.eg'), 'Wednesday', '12:00', '13:30', 'Hybrid', 'Open');
    insSlot.run(uid('ahmed@aiu.edu.eg'), 'Monday', '13:00', '14:00', 'On campus', 'Open');
  }

  const hasSaved = db.prepare('SELECT COUNT(*) AS c FROM saved_partners').get().c;
  if (hasSaved === 0) {
    const insSaved = db.prepare('INSERT OR IGNORE INTO saved_partners (user_id, partner_id) VALUES (?,?)');
    insSaved.run(uid('omar@aiu.edu.eg'), uid('ali@aiu.edu.eg'));
    insSaved.run(uid('omar@aiu.edu.eg'), uid('ahmed@aiu.edu.eg'));
  }

  const hasMatches = db.prepare('SELECT COUNT(*) AS c FROM match_requests').get().c;
  if (hasMatches === 0) {
    const insMatch = db.prepare(
      'INSERT INTO match_requests (requester_id, provider_id, skill_id, message, terms, target_sessions, status) VALUES (?,?,?,?,?,?,?)'
    );
    const acceptedId = insMatch.run(
      uid('omar@aiu.edu.eg'),
      uid('shahd@aiu.edu.eg'),
      sid('Python'),
      'Would love to learn Python fundamentals in exchange for Figma prototyping.',
      '4 sessions · 60 min each · online. Start with Python fundamentals, then review a Figma prototype.',
      4,
      'accepted'
    ).lastInsertRowid;

    insMatch.run(
      uid('ali@aiu.edu.eg'),
      uid('omar@aiu.edu.eg'),
      sid('UI/UX Design'),
      'Can we exchange UI/UX design fundamentals for SQL practice?',
      null,
      4,
      'pending'
    );

    insMatch.run(
      uid('ahmed@aiu.edu.eg'),
      uid('omar@aiu.edu.eg'),
      sid('Prototyping'),
      'Looking to review clickable Figma prototypes this week.',
      null,
      3,
      'pending'
    );

    const dayMs = 86400000;
    const future1 = new Date(Date.now() + 2 * dayMs).toISOString();
    const future2 = new Date(Date.now() + 4 * dayMs).toISOString();
    const past1 = new Date(Date.now() - 3 * dayMs).toISOString();

    const insSession = db.prepare('INSERT INTO sessions (match_id, scheduled_at, duration_minutes, location, status) VALUES (?,?,?,?,?)');
    const completedSesId = insSession.run(acceptedId, past1, 60, 'Online', 'completed').lastInsertRowid;
    insSession.run(acceptedId, future1, 60, 'Online', 'scheduled');
    insSession.run(acceptedId, future2, 60, 'On campus · Hall B', 'scheduled');

    db.prepare('INSERT INTO ratings (session_id, rater_id, ratee_id, score, comment) VALUES (?,?,?,?,?)').run(
      completedSesId,
      uid('shahd@aiu.edu.eg'),
      uid('omar@aiu.edu.eg'),
      5,
      'Omar made Figma prototyping feel simple. The examples were really useful.'
    );

    const insMsg = db.prepare('INSERT INTO messages (match_id, sender_id, body, read_at) VALUES (?,?,?,?)');
    insMsg.run(acceptedId, uid('shahd@aiu.edu.eg'), 'Can we start with Python loops next session?', '2026-12-19 10:18:00');
    insMsg.run(acceptedId, uid('omar@aiu.edu.eg'), "Yes! I'll bring a few exercises to practice.", null);

    const insGoal = db.prepare('INSERT INTO learning_goals (match_id, owner_id, title, description, status, notes) VALUES (?,?,?,?,?,?)');
    insGoal.run(acceptedId, uid('omar@aiu.edu.eg'), 'Write a Python loop', 'Practice for and while loops with list comprehensions.', 'completed', 'Practiced loops and lists with a grade tracker.');
    insGoal.run(acceptedId, uid('omar@aiu.edu.eg'), 'Compare lists and dictionaries', 'Understand key/value lookup vs sequential indexing.', 'completed', 'Built a small student directory dictionary.');
    insGoal.run(acceptedId, uid('omar@aiu.edu.eg'), 'Build a simple data chart', 'Visualize sample session metrics cleanly.', 'in_progress', 'Next time: turn the results into a simple chart.');

    const insRes = db.prepare('INSERT INTO learning_resources (match_id, added_by, title, url, description) VALUES (?,?,?,?,?)');
    insRes.run(acceptedId, uid('shahd@aiu.edu.eg'), 'Python tutorial', 'https://docs.python.org/3/tutorial/', 'Python basics · Documentation');
    insRes.run(acceptedId, uid('omar@aiu.edu.eg'), 'Figma auto-layout guide', 'https://help.figma.com/hc/en-us/articles/360040451373', 'UI prototyping · Guide');

    const insReport = db.prepare('INSERT INTO reports (reporter_id, target_type, target_id, reason, status) VALUES (?,?,?,?,?)');
    insReport.run(uid('shahd@aiu.edu.eg'), 'user', uid('moamen@aiu.edu.eg'), 'Missed scheduled session without notice.', 'pending');

    const insNotif = db.prepare('INSERT INTO notifications (user_id, type, title, body, link_tab, is_read) VALUES (?,?,?,?,?,?)');
    insNotif.run(uid('omar@aiu.edu.eg'), 'session', 'Session confirmed', 'Shahd accepted your Python session for this week.', 'sessions', 0);
    insNotif.run(uid('omar@aiu.edu.eg'), 'match', 'New exchange request', 'Ali Mohamed requested UI/UX Design exchange.', 'exchanges', 0);
    insNotif.run(uid('omar@aiu.edu.eg'), 'profile', 'Review your profile', 'Check your skills and availability for next week.', 'profile', 0);
    insNotif.run(uid('omar@aiu.edu.eg'), 'match', 'Exchange request accepted', 'Shahd Emad accepted your Python ↔ Figma exchange.', 'exchanges', 1);
    insNotif.run(uid('shahd@aiu.edu.eg'), 'message', 'New message from Omar Hany Adel', "Yes! I'll bring a few exercises to practice.", 'messages', 0);
  }
}

function ensureSeeded() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count === 0) {
    seedDatabase();
    return true;
  }
  return false;
}

if (require.main === module) {
  seedDatabase();
  console.log('Seed done. Admin: admin@aiu.edu.eg / 123456  |  Students: shahd@, omar@, ali@, ahmed@, moamen@, mohannad@aiu.edu.eg / 123456');
}

module.exports = { seedDatabase, ensureSeeded };
