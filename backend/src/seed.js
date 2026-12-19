// Creates demo data: 1 admin, 6 student team accounts, and a skill catalog.  Run: npm run seed
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

const skills = [
  ['Python', 'Programming'], ['JavaScript', 'Programming'], ['Java', 'Programming'], ['SQL', 'Programming'],
  ['UI/UX Design', 'Design'], ['Graphic Design', 'Design'], ['English Conversation', 'Languages'],
  ['German', 'Languages'], ['Public Speaking', 'Soft Skills'], ['Excel', 'Productivity'],
];
const insSkill = db.prepare('INSERT OR IGNORE INTO skills (name, category) VALUES (?,?)');
skills.forEach((s) => insSkill.run(...s));

const insUser = db.prepare('INSERT OR IGNORE INTO users (name, email, password_hash, role, major, bio) VALUES (?,?,?,?,?,?)');
const pw = bcrypt.hashSync('123456', 10);
insUser.run('Admin', 'admin@aiu.edu.eg', pw, 'admin', null, 'Platform administrator');
insUser.run('Shahd Emad', 'shahd@aiu.edu.eg', pw, 'student', 'CSE', 'Interested in Python backend systems and UI/UX collaboration.');
insUser.run('Omar Hany Adel', 'omar@aiu.edu.eg', pw, 'student', 'CSE', 'Working on backend APIs and GitHub integration.');
insUser.run('Ali Mohamed', 'ali@aiu.edu.eg', pw, 'student', 'CSE', 'Database modeling, SQL queries, and presentation practice.');
insUser.run('Ahmed Genidy', 'ahmed@aiu.edu.eg', pw, 'student', 'CSE', 'Frontend interfaces, JavaScript, and responsive web design.');
insUser.run('Moamen', 'moamen@aiu.edu.eg', pw, 'student', 'CSE', 'Deployment pipelines and cloud hosting.');
insUser.run('Mohannad', 'mohannad@aiu.edu.eg', pw, 'student', 'CSE', 'UI prototypes and visual design workflows.');

const uid = (e) => db.prepare('SELECT id FROM users WHERE email = ?').get(e).id;
const sid = (n) => db.prepare('SELECT id FROM skills WHERE name = ?').get(n).id;
const link = db.prepare('INSERT OR IGNORE INTO user_skills (user_id, skill_id, type, level) VALUES (?,?,?,?)');
link.run(uid('shahd@aiu.edu.eg'), sid('Python'), 'offer', 'advanced');
link.run(uid('shahd@aiu.edu.eg'), sid('UI/UX Design'), 'want', 'beginner');
link.run(uid('omar@aiu.edu.eg'), sid('UI/UX Design'), 'offer', 'intermediate');
link.run(uid('omar@aiu.edu.eg'), sid('Python'), 'want', 'intermediate');
link.run(uid('ali@aiu.edu.eg'), sid('SQL'), 'offer', 'advanced');
link.run(uid('ali@aiu.edu.eg'), sid('Public Speaking'), 'want', 'beginner');
link.run(uid('ahmed@aiu.edu.eg'), sid('JavaScript'), 'offer', 'advanced');
link.run(uid('ahmed@aiu.edu.eg'), sid('SQL'), 'want', 'beginner');
link.run(uid('moamen@aiu.edu.eg'), sid('Java'), 'offer', 'intermediate');
link.run(uid('moamen@aiu.edu.eg'), sid('English Conversation'), 'want', 'intermediate');
link.run(uid('mohannad@aiu.edu.eg'), sid('Graphic Design'), 'offer', 'advanced');
link.run(uid('mohannad@aiu.edu.eg'), sid('JavaScript'), 'want', 'beginner');

console.log('Seed done. Admin: admin@aiu.edu.eg / 123456  |  Students: shahd@, omar@, ali@, ahmed@, moamen@, mohannad@aiu.edu.eg / 123456');
