// End-to-end smoke test of the main use cases (uses a throwaway in-memory database).
process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret-with-at-least-24-characters';
const assert = require('assert');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const db = require('../src/db');
const { setCustomSenderForTests } = require('../src/lib/mailer');

// Keep smoke tests isolated from any real Gmail credentials in local .env
for (const k of [
  'GMAIL_CLIENT_ID',
  'GMAIL_CLIENT_SECRET',
  'GMAIL_REFRESH_TOKEN',
  'GMAIL_SENDER_EMAIL',
  'GMAIL_USER',
  'GMAIL_APP_PASSWORD',
  'REQUIRE_EMAIL_VERIFICATION',
]) {
  delete process.env[k];
}

const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
const api = `${base}/api`;
const call = async (method, path, body, token, root = false) => {
  const r = await fetch((root ? base : api) + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: r.status === 204 ? null : await r.json() };
};

(async () => {
  assert.equal((await call('GET', '/health')).status, 200);
  const emailOff = await call('GET', '/auth/email-status');
  assert.equal(emailOff.status, 200);
  assert.equal(emailOff.data.configured, false);
  assert.equal((await call('POST', '/auth/send-verification', { email: 'verify@gmail.com' })).status, 503);

  const sentEmails = [];
  setCustomSenderForTests(async (msg) => {
    sentEmails.push(msg);
    return { ok: true, provider: 'test_transport', id: `msg-${sentEmails.length}` };
  });
  const emailOn = await call('GET', '/auth/email-status');
  assert.equal(emailOn.data.configured, true);

  const otpReq = await call('POST', '/auth/send-verification', { name: 'Nour', email: 'nour@gmail.com' });
  assert.equal(otpReq.status, 200);
  assert.ok(otpReq.data.verification_token);
  assert.equal(sentEmails.length, 1);
  const otpRow = db.prepare('SELECT code_hash FROM email_verifications WHERE email = ? ORDER BY id DESC LIMIT 1').get('nour@gmail.com');
  assert.ok(otpRow && otpRow.code_hash.startsWith('sha256:'));
  const otpMatch = sentEmails[0].text.match(/\b(\d{6})\b/);
  assert.ok(otpMatch);

  // Also test stateless token fallback (simulates separate serverless instances where DB row is absent)
  db.prepare('DELETE FROM email_verifications WHERE email = ?').run('nour@gmail.com');

  assert.equal(
    (await call('POST', '/auth/register', { name: 'Nour', email: 'nour@gmail.com', password: 'secret123', verification_code: '000000', verification_token: otpReq.data.verification_token })).status,
    400
  );
  const verifiedUser = await call('POST', '/auth/register', {
    name: 'Nour',
    email: 'nour@gmail.com',
    password: 'secret123',
    major: 'CSE',
    verification_code: otpMatch[1],
    verification_token: otpReq.data.verification_token,
  });
  assert.equal(verifiedUser.status, 201);
  assert.equal(verifiedUser.data.user.email_verified, true);
  assert.equal(verifiedUser.data.email_notification_sent, true);

  const forgot = await call('POST', '/auth/forgot-password', { email: 'nour@gmail.com' });
  assert.equal(forgot.status, 200);
  const resetOtp = sentEmails[sentEmails.length - 1].text.match(/\b(\d{6})\b/)[1];
  assert.equal(
    (await call('POST', '/auth/reset-password', { email: 'nour@gmail.com', verification_code: resetOtp, new_password: 'newsecret123' })).status,
    200
  );
  assert.equal((await call('POST', '/auth/login', { email: 'nour@gmail.com', password: 'newsecret123' })).status, 200);
  setCustomSenderForTests(null);

  db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin','admin@x.com',?, 'admin')").run(bcrypt.hashSync('123456', 4));
  const a = await call('POST', '/auth/register', { name: 'Shahd', email: 'a@x.com', password: '123456', major: 'CSE' });
  const b = await call('POST', '/auth/register', { name: 'Omar', email: 'b@x.com', password: '123456', major: 'CSE' });
  const c = await call('POST', '/auth/register', { name: 'Ali', email: 'c@x.com', password: '123456', major: 'CSE' });
  assert.equal(a.status, 201);
  assert.equal((await call('POST', '/auth/login', { email: 'a@x.com', password: 'bad' })).status, 401);
  assert.equal((await call('PUT', '/auth/me', { name: '   ' }, a.data.token)).status, 400);
  assert.equal((await call('PUT', '/auth/me', { bio: 'CSE student' }, b.data.token)).data.bio, 'CSE student');
  assert.equal((await call('POST', '/auth/change-password', { current_password: 'wrong', new_password: 'newpassword' }, c.data.token)).status, 401);
  assert.equal((await call('POST', '/auth/change-password', { current_password: '123456', new_password: 'newpassword' }, c.data.token)).status, 200);
  assert.equal((await call('POST', '/auth/login', { email: 'c@x.com', password: 'newpassword' })).status, 200);
  const admin = await call('POST', '/auth/login', { email: 'admin@x.com', password: '123456' });

  const py = (await call('POST', '/skills', { name: 'Python', category: 'Programming' }, admin.data.token)).data;
  const ux = (await call('POST', '/skills', { name: 'UI/UX', category: 'Design' }, admin.data.token)).data;
  const unusedSkill = (await call('POST', '/skills', { name: 'Rust', category: 'TempCat' }, admin.data.token)).data;
  assert.equal((await call('POST', '/skills', { name: 'X' }, a.data.token)).status, 403);
  assert.equal((await call('PATCH', '/skills/categories/rename', { old_category: 'TempCat', new_category: 'Systems' }, admin.data.token)).data.updated, 1);

  await call('POST', '/skills/mine', { skill_id: py.id, type: 'offer', level: 'advanced' }, a.data.token);
  await call('POST', '/skills/mine', { skill_id: ux.id, type: 'want' }, a.data.token);
  await call('POST', '/skills/mine', { skill_id: ux.id, type: 'offer' }, b.data.token);
  await call('POST', '/skills/mine', { skill_id: py.id, type: 'want' }, b.data.token);

  const slot = await call('POST', '/availability', { day_of_week: 'Monday', start_time: '10:00', end_time: '11:00', mode: 'Online' }, b.data.token);
  assert.equal(slot.status, 201);
  assert.equal((await call('GET', '/availability', null, b.data.token)).data.length, 1);

  assert.equal((await call('POST', '/users/saved', { partner_id: b.data.user.id }, a.data.token)).status, 201);
  assert.equal((await call('GET', '/users/saved', null, a.data.token)).data.length, 1);

  const directory = await call('GET', `/users?skill_id=${ux.id}`, null, a.data.token);
  assert.equal(directory.status, 200);
  assert.equal(directory.data.length, 1);
  assert.equal(directory.data[0].id, b.data.user.id);
  const profile = await call('GET', `/users/${b.data.user.id}`, null, a.data.token);
  assert.equal(profile.status, 200);
  assert.equal(profile.data.offered_skills[0].skill_id, ux.id);
  assert.equal(profile.data.availability.length, 1);

  const sug = await call('GET', '/matches/suggestions', null, a.data.token);
  assert.equal(sug.data.length, 1);
  assert.equal(sug.data[0].mutual, true);
  assert.equal(sug.data[0].is_saved, true);
  assert.equal(sug.data[0].matching_skill_items[0].id, ux.id);

  assert.equal((await call('DELETE', `/users/saved/${b.data.user.id}`, null, a.data.token)).status, 204);

  const req = await call('POST', '/matches', { provider_id: b.data.user.id, skill_id: ux.id }, a.data.token);
  assert.equal(req.status, 201);
  assert.equal((await call('DELETE', `/skills/${ux.id}`, null, admin.data.token)).status, 409);
  assert.equal((await call('DELETE', `/skills/${unusedSkill.id}`, null, admin.data.token)).status, 204);
  assert.equal((await call('PATCH', `/matches/${req.data.id}`, { status: 'accepted' }, a.data.token)).status, 403);
  assert.equal((await call('PATCH', `/matches/${req.data.id}`, { status: 'accepted' }, b.data.token)).data.status, 'accepted');
  assert.equal((await call('PATCH', `/matches/${req.data.id}/terms`, { terms: '4 sessions weekly', target_sessions: 4 }, a.data.token)).data.terms, '4 sessions weekly');

  const notifs = await call('GET', '/notifications', null, a.data.token);
  assert.ok(notifs.data.unread_count >= 1);
  assert.equal((await call('PATCH', '/notifications/read-all', {}, a.data.token)).status, 200);

  const convo = await call('GET', '/messages/conversations', null, a.data.token);
  assert.equal(convo.data.length, 1);
  const sent = await call('POST', `/messages/${req.data.id}`, { body: 'Hello, let us plan the session.' }, a.data.token);
  assert.equal(sent.status, 201);
  assert.equal((await call('GET', '/messages/unread-count', null, b.data.token)).data.count, 1);
  const chat = await call('GET', `/messages/${req.data.id}`, null, b.data.token);
  assert.equal(chat.data.length, 1);
  assert.equal((await call('GET', '/messages/unread-count', null, b.data.token)).data.count, 0);

  const goal = await call('POST', `/learning/${req.data.id}/goals`, { title: 'Learn Python functions' }, a.data.token);
  assert.equal(goal.status, 201);
  const tempGoal = await call('POST', `/learning/${req.data.id}/goals`, { title: 'Temporary goal' }, a.data.token);
  assert.equal((await call('DELETE', `/learning/goals/${tempGoal.data.id}`, null, b.data.token)).status, 204);
  assert.equal((await call('PATCH', `/learning/goals/${goal.data.id}`, { status: 'completed', notes: 'Practiced examples' }, b.data.token)).data.status, 'completed');
  const resource = await call('POST', `/learning/${req.data.id}/resources`, { title: 'Python guide', url: 'https://docs.python.org/3/' }, b.data.token);
  assert.equal(resource.status, 201);
  const learningData = await call('GET', `/learning/${req.data.id}`, null, a.data.token);
  assert.equal(learningData.data.summary.completed_goals, 1);
  assert.equal(learningData.data.summary.progress_percent, 100);
  const tempRes = await call('POST', `/learning/${req.data.id}/resources`, { title: 'Temp link', url: 'https://example.com' }, a.data.token);
  assert.equal((await call('DELETE', `/learning/resources/${tempRes.data.id}`, null, b.data.token)).status, 204);

  const when = new Date(Date.now() + 86400000).toISOString();
  const ses = await call('POST', '/sessions', { match_id: req.data.id, scheduled_at: when, duration_minutes: 60, location: 'Library' }, a.data.token);
  assert.equal(ses.status, 201);
  const sesList = await call('GET', '/sessions', null, a.data.token);
  assert.equal(sesList.data[0].requester_id, a.data.user.id);
  assert.equal(sesList.data[0].provider_id, b.data.user.id);
  const overlapping = new Date(new Date(when).getTime() + 30 * 60000).toISOString();
  assert.equal((await call('POST', '/sessions', { match_id: req.data.id, scheduled_at: overlapping, duration_minutes: 30 }, b.data.token)).status, 409);
  assert.equal((await call('POST', '/ratings', { session_id: ses.data.id, score: 5 }, a.data.token)).status, 400);
  await call('PATCH', `/sessions/${ses.data.id}`, { status: 'completed' }, b.data.token);
  assert.equal((await call('POST', '/ratings', { session_id: ses.data.id, score: 5, comment: 'Great' }, a.data.token)).status, 201);
  assert.equal((await call('POST', '/ratings', { session_id: ses.data.id, score: 4 }, a.data.token)).status, 409);
  const ratingsRes = await call('GET', `/ratings/user/${b.data.user.id}`, null, a.data.token);
  assert.equal(ratingsRes.data.average, 5);
  assert.ok(ratingsRes.data.reviews[0].id);
  assert.equal(ratingsRes.data.reviews[0].rater_id, a.data.user.id);
  assert.equal((await call('PATCH', `/ratings/${ratingsRes.data.reviews[0].id}/reply`, { reply: 'Thanks!' }, b.data.token)).data.reply, 'Thanks!');

  const reviewId = ratingsRes.data.reviews[0].id;
  assert.equal((await call('POST', '/reports', { target_type: 'review', target_id: reviewId }, b.data.token)).status, 400);
  assert.equal((await call('POST', '/reports', { target_type: 'review', target_id: reviewId, reason: 'Self report should fail' }, a.data.token)).status, 400);
  assert.equal((await call('POST', '/reports', { target_type: 'review', target_id: reviewId, reason: 'This review contains inappropriate content.' }, b.data.token)).status, 201);
  assert.equal((await call('GET', '/admin/reports', null, a.data.token)).status, 403);
  const reviewReport = (await call('GET', '/admin/reports?status=pending', null, admin.data.token)).data[0];
  assert.equal(reviewReport.target_type, 'review');
  assert.equal((await call('PATCH', `/admin/reports/${reviewReport.id}`, { action: 'delete_review', note: 'Policy violation' }, admin.data.token)).data.status, 'actioned');

  const userReport = await call('POST', '/reports', { target_type: 'user', target_id: b.data.user.id, reason: 'Inappropriate behavior.' }, a.data.token);
  assert.equal(userReport.status, 201);
  assert.equal((await call('PATCH', `/admin/reports/${userReport.data.id}`, { action: 'suspend_account' }, admin.data.token)).data.status, 'actioned');
  assert.equal((await call('GET', '/auth/me', null, b.data.token)).status, 401);

  const dismissReport = await call('POST', '/reports', { target_type: 'user', target_id: c.data.user.id, reason: 'Checking dismiss flow.' }, a.data.token);
  assert.equal((await call('PATCH', `/admin/reports/${dismissReport.data.id}`, { action: 'dismiss', note: 'No policy violation found' }, admin.data.token)).data.status, 'dismissed');
  const deleteReport = await call('POST', '/reports', { target_type: 'user', target_id: c.data.user.id, reason: 'Repeated policy violation.' }, a.data.token);
  assert.equal((await call('PATCH', `/admin/reports/${deleteReport.data.id}`, { action: 'delete_account' }, admin.data.token)).data.status, 'actioned');
  assert.equal((await call('POST', '/auth/login', { email: 'c@x.com', password: 'newpassword' })).status, 401);

  const stats = await call('GET', '/admin/stats', null, admin.data.token);
  assert.equal(stats.data.completed_sessions, 1);
  assert.equal(stats.data.pending_reports, 0);

  console.log('ALL TESTS PASSED');
  server.close();
})().catch((e) => { console.error('FAILED:', e); process.exit(1); });
