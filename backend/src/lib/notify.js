const db = require('../db');
const { getMailerStatus, sendEmail, buildBrandedHtml } = require('./mailer');
const { runInBackground } = require('./background');

function createNotification(userId, { type = 'general', title, body, link_tab = null, sendGmail = true }) {
  if (!userId || !title || !body) return null;
  const info = db.prepare(
    'INSERT INTO notifications (user_id, type, title, body, link_tab) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, type, title, body, link_tab);

  if (sendGmail && getMailerStatus().configured && process.env.EMAIL_NOTIFICATIONS !== 'false') {
    const recipient = db.prepare('SELECT name, email, is_active FROM users WHERE id = ?').get(userId);
    if (recipient && recipient.is_active && recipient.email && !recipient.email.endsWith('@x.com')) {
      runInBackground(
        sendEmail({
          to: recipient.email,
          subject: `SkillExchange: ${title}`,
          text: `Hi ${recipient.name},\n\n${title}\n${body}\n\nOpen SkillExchange to view details.`,
          html: buildBrandedHtml({
            heading: title,
            intro: `Hi ${recipient.name},\n\n${body}`,
            footer: 'You received this notification from SkillExchange because activity occurred on your account.',
          }),
        }),
        'notification-email'
      );
    }
  }

  return info.lastInsertRowid;
}

module.exports = { createNotification };
