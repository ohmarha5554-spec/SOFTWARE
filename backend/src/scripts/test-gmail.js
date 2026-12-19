require('dotenv').config();
const { getMailerStatus, sendEmail, buildBrandedHtml } = require('../lib/mailer');

const target = process.argv[2] || process.env.GMAIL_SENDER_EMAIL || process.env.GMAIL_USER;

(async () => {
  const status = getMailerStatus();
  console.log('Mailer status:', status);
  if (!status.configured) {
    console.error('Gmail is not configured in backend/.env.');
    process.exit(1);
  }
  if (!target) {
    console.error('Pass recipient email: npm run test:gmail -- someone@gmail.com');
    process.exit(1);
  }
  const result = await sendEmail({
    to: target,
    subject: 'SkillExchange — Gmail API Test Notification',
    text: 'Your SkillExchange Gmail delivery is working!',
    html: buildBrandedHtml({
      heading: 'Gmail integration active',
      intro: 'Your SkillExchange backend successfully delivered this test email.',
      code: '123456',
      footer: 'Sent via backend/src/scripts/test-gmail.js',
    }),
  });
  console.log('Email sent:', result);
})().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
