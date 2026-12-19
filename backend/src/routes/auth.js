const crypto = require('crypto');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, signOtpToken, verifyOtpToken, hashOtpCode, verifyOtpCode, requireAuth } = require('../middleware/auth');
const { createNotification } = require('../lib/notify');
const { runInBackground, hasWaitUntilSupport } = require('../lib/background');
const { getMailerStatus, sendEmail, buildBrandedHtml, isUsingTestSender } = require('../lib/mailer');

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  major: u.major,
  bio: u.bio,
  email_verified: !!u.email_verified,
  created_at: u.created_at,
  updated_at: u.updated_at || u.created_at,
});

function isVerificationRequired() {
  return getMailerStatus().configured || process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
}

function issueOtp(email, purpose, extra = {}) {
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtpCode(code);
  const expiresAt = new Date(Date.now() + 15 * 60000).toISOString();
  db.prepare(
    "UPDATE email_verifications SET consumed_at = datetime('now') WHERE email = ? AND purpose = ? AND consumed_at IS NULL"
  ).run(email, purpose);
  db.prepare(
    'INSERT INTO email_verifications (email, purpose, code_hash, expires_at) VALUES (?,?,?,?)'
  ).run(email, purpose, codeHash, expiresAt);
  const verificationToken = signOtpToken({ email, purpose, codeHash, ...extra });
  return { code, verificationToken };
}

function consumeOtp(email, purpose, code, verificationToken, expectedExtra = {}) {
  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const record = db.prepare(`
    SELECT * FROM email_verifications
    WHERE email = ? AND purpose = ? AND consumed_at IS NULL
    ORDER BY id DESC LIMIT 1
  `).get(email, purpose);

  if (record) {
    if (new Date(record.expires_at) <= new Date()) return false;
    if (!verifyOtpCode(cleanCode, record.code_hash)) return false;
    db.prepare("UPDATE email_verifications SET consumed_at = datetime('now') WHERE id = ?").run(record.id);
    return true;
  }

  // Fallback for stateless/serverless environments where sequential requests hit different instances
  if (!verificationToken || typeof verificationToken !== 'string') return false;
  try {
    const payload = verifyOtpToken(verificationToken);
    if (payload.email !== email || payload.purpose !== purpose) return false;
    for (const [k, v] of Object.entries(expectedExtra)) {
      if (payload[k] !== v) return false;
    }
    return Boolean(payload.codeHash && verifyOtpCode(cleanCode, payload.codeHash));
  } catch {
    return false;
  }
}

async function dispatchEmail(emailPayload, { label, required = false, wait = false } = {}) {
  // Critical OTP emails and serverless environments without an active waitUntil context
  // must finish sending to Gmail SMTP before the HTTP response closes.
  if (required || wait || isUsingTestSender() || !hasWaitUntilSupport()) {
    const info = await sendEmail(emailPayload);
    return { queued: false, messageId: info?.id || null };
  }
  runInBackground(sendEmail(emailPayload), label);
  return { queued: true, messageId: null };
}

// GET /api/auth/email-status
router.get('/email-status', (req, res) => {
  const status = getMailerStatus();
  res.json({
    ...status,
    require_verification: isVerificationRequired(),
    wait_until_active: hasWaitUntilSupport(),
  });
});

// POST /api/auth/send-verification { name?, email }
router.post('/send-verification', async (req, res, next) => {
  try {
    const { name = 'Student', email } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'A valid email address is required' });
    }
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(cleanEmail)) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const status = getMailerStatus();
    if (!status.configured) {
      return res.status(503).json({
        setup_required: true,
        error:
          'Gmail API is not configured yet in backend/.env. Add GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN (or GMAIL_USER + GMAIL_APP_PASSWORD) and restart the server.',
      });
    }

    const { code, verificationToken } = issueOtp(cleanEmail, 'register');
    const cleanName = String(name || 'Student').trim() || 'Student';
    const { messageId } = await dispatchEmail(
      {
        to: cleanEmail,
        subject: `SkillExchange — Verification code: ${code}`,
        text: `Hi ${cleanName},\n\nYour SkillExchange verification code is: ${code}\nIt expires in 15 minutes.\n\nIf you did not request this, you can ignore this email.`,
        html: buildBrandedHtml({
          heading: 'Verify your Gmail address',
          intro: `Hi ${cleanName},\n\nUse the 6-digit code below to verify your email and complete your SkillExchange account creation.`,
          code,
          footer: 'This code expires in 15 minutes. Never share it with anyone.',
        }),
      },
      { label: 'send-verification', required: true }
    );

    res.json({
      ok: true,
      queued: false,
      provider: status.provider,
      message_id: messageId,
      expires_in_minutes: 15,
      verification_token: verificationToken,
      message: `Verification code sent to ${cleanEmail}`,
    });
  } catch (err) {
    if (err.code === 'MAILER_NOT_CONFIGURED') {
      return res.status(503).json({ setup_required: true, error: err.message });
    }
    return res.status(502).json({ error: `Failed to send Gmail verification: ${err.message}` });
  }
});

// POST /api/auth/register  { name, email, password, major?, verification_code?, verification_token? }
router.post('/register', async (req, res) => {
  const { name, email, password, major, verification_code, verification_token } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!name || !cleanEmail || !password) return res.status(400).json({ error: 'name, email and password are required' });
  if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return res.status(400).json({ error: 'Invalid email' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(cleanEmail))
    return res.status(409).json({ error: 'Email already registered' });

  const mustVerify = isVerificationRequired() || verification_code !== undefined;
  let verified = 0;
  if (mustVerify) {
    if (!verification_code) {
      return res.status(400).json({
        error: 'verification_code is required. Request a 6-digit verification code to your email first.',
      });
    }
    if (!consumeOtp(cleanEmail, 'register', verification_code, verification_token)) {
      return res.status(400).json({ error: 'Invalid or expired verification code' });
    }
    verified = 1;
  }

  const cleanName = name.trim();
  const info = db
    .prepare(
      "INSERT INTO users (name, email, password_hash, major, email_verified, updated_at) VALUES (?,?,?,?,?,datetime('now'))"
    )
    .run(cleanName, cleanEmail, bcrypt.hashSync(password, 10), major || null, verified);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);

  createNotification(user.id, {
    type: 'profile',
    title: 'Complete your skill profile',
    body: 'Add the skills you teach, the skills you want to learn, and your weekly availability.',
    link_tab: 'profile',
    sendGmail: false,
  });

  let emailNotificationSent = false;
  if (getMailerStatus().configured) {
    try {
      await dispatchEmail(
        {
          to: user.email,
          subject: 'Welcome to SkillExchange — Account created',
          text: `Hi ${user.name},\n\nYour SkillExchange account (${user.email}) is now active! You can list the skills you teach, choose skills you want to learn, and connect with students across AIU.`,
          html: buildBrandedHtml({
            heading: 'Welcome to SkillExchange',
            intro: `Hi ${user.name},\n\nYour account (${user.email}) has been verified and created successfully. You are ready to add your skills, set weekly availability, and request skill exchanges.`,
            footer: 'Alamein International University · CSE251 Student Skill Exchange Platform',
          }),
        },
        { label: 'welcome-email', wait: Boolean(req.body?.wait) }
      );
      emailNotificationSent = true;
    } catch (err) {
      console.error('[mailer] Welcome email failed:', err.message);
    }
  }

  res.status(201).json({
    token: signToken(user),
    user: publicUser(user),
    email_notification_sent: emailNotificationSent,
  });
});

// POST /api/auth/forgot-password { email, wait? }
router.post('/forgot-password', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!cleanEmail || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'A valid email address is required' });
    }
    const user = db.prepare('SELECT id, name, email, password_hash, is_active FROM users WHERE email = ?').get(cleanEmail);
    if (!user || !user.is_active) {
      return res.status(404).json({ error: 'Active account with that email was not found' });
    }
    const status = getMailerStatus();
    if (!status.configured) {
      return res.status(503).json({
        setup_required: true,
        error: 'Gmail API is not configured yet in backend/.env.',
      });
    }

    const { code, verificationToken } = issueOtp(cleanEmail, 'reset_password', {
      pv: user.password_hash.slice(0, 16),
    });
    const { messageId } = await dispatchEmail(
      {
        to: user.email,
        subject: `SkillExchange — Password reset code: ${code}`,
        text: `Hi ${user.name},\n\nYour password reset code is: ${code}\nIt expires in 15 minutes.`,
        html: buildBrandedHtml({
          heading: 'Password reset request',
          intro: `Hi ${user.name},\n\nEnter this 6-digit verification code in SkillExchange to reset your password.`,
          code,
          footer: 'This code expires in 15 minutes. If you did not request a password reset, please ignore this message.',
        }),
      },
      { label: 'forgot-password', required: true }
    );

    res.json({
      ok: true,
      queued: false,
      provider: status.provider,
      message_id: messageId,
      verification_token: verificationToken,
      message: `Reset code sent to ${user.email}`,
    });
  } catch (err) {
    res.status(502).json({ error: `Failed to send reset email: ${err.message}` });
  }
});

// POST /api/auth/reset-password { email, verification_code, verification_token?, new_password }
router.post('/reset-password', async (req, res) => {
  const { email, verification_code, verification_token, new_password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !verification_code || typeof new_password !== 'string') {
    return res.status(400).json({ error: 'email, verification_code, and new_password are required' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  const user = db.prepare('SELECT id, name, email, password_hash, is_active FROM users WHERE email = ?').get(cleanEmail);
  if (!user || !user.is_active) {
    return res.status(404).json({ error: 'Active account not found' });
  }
  if (!consumeOtp(cleanEmail, 'reset_password', verification_code, verification_token, { pv: user.password_hash.slice(0, 16) })) {
    return res.status(400).json({ error: 'Invalid or expired reset code' });
  }

  db.prepare("UPDATE users SET password_hash = ?, email_verified = 1, updated_at = datetime('now') WHERE id = ?")
    .run(bcrypt.hashSync(new_password, 10), user.id);

  if (getMailerStatus().configured) {
    sendEmail({
      to: user.email,
      subject: 'SkillExchange — Password changed',
      text: `Hi ${user.name},\n\nYour SkillExchange password was changed successfully.`,
      html: buildBrandedHtml({
        heading: 'Password updated',
        intro: `Hi ${user.name},\n\nYour SkillExchange password has been reset successfully. You can now sign in with your new password.`,
        footer: 'SkillExchange Security Notification',
      }),
    }).catch(() => {});
  }

  res.json({ ok: true, message: 'Password reset successfully. You can now sign in.' });
});

// POST /api/auth/login  { email, password }
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').trim().toLowerCase());
  if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash))
    return res.status(401).json({ error: 'Wrong email or password' });
  if (!user.is_active) return res.status(403).json({ error: 'Account disabled' });
  res.json({ token: signToken(user), user: publicUser(user) });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

// PUT /api/auth/me  { name?, major?, bio? }
router.put('/me', requireAuth, (req, res) => {
  const { name, major, bio } = req.body || {};
  if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
    return res.status(400).json({ error: 'name cannot be empty' });
  }
  const cleanName = name !== undefined ? name.trim() : null;
  const cleanMajor = major !== undefined ? (typeof major === 'string' ? major.trim() : null) : null;
  const cleanBio = bio !== undefined ? (typeof bio === 'string' ? bio.trim() : null) : null;
  db.prepare(`
    UPDATE users
    SET name = COALESCE(?, name),
        major = COALESCE(?, major),
        bio = COALESCE(?, bio),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(cleanName, cleanMajor, cleanBio, req.user.id);
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

// POST /api/auth/change-password { current_password, new_password }
router.post('/change-password', requireAuth, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (typeof current_password !== 'string' || typeof new_password !== 'string') {
    return res.status(400).json({ error: 'current_password and new_password are required' });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?")
    .run(bcrypt.hashSync(new_password, 10), req.user.id);
  res.json({ ok: true, message: 'Password updated successfully' });
});

module.exports = router;
