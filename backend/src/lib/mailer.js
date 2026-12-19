const nodemailer = require('nodemailer');

let customSenderForTests = null;
let cachedSmtpKey = null;
let cachedSmtpTransporter = null;
let cachedOAuthToken = { key: null, token: null, expiresAt: 0 };

function setCustomSenderForTests(fn) {
  customSenderForTests = fn;
}

function isUsingTestSender() {
  return Boolean(customSenderForTests);
}

function hasGmailApiConfig() {
  return Boolean(
    process.env.GMAIL_CLIENT_ID &&
    process.env.GMAIL_CLIENT_SECRET &&
    process.env.GMAIL_REFRESH_TOKEN
  );
}

function hasGmailSmtpConfig() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

function getMailerStatus() {
  if (customSenderForTests) {
    return {
      configured: true,
      provider: 'test_transport',
      sender_email: process.env.GMAIL_SENDER_EMAIL || process.env.GMAIL_USER || 'test@gmail.com',
    };
  }
  if (hasGmailApiConfig()) {
    return {
      configured: true,
      provider: 'gmail_api',
      sender_email: process.env.GMAIL_SENDER_EMAIL || process.env.GMAIL_USER || null,
    };
  }
  if (hasGmailSmtpConfig()) {
    return {
      configured: true,
      provider: 'gmail_smtp',
      sender_email: process.env.GMAIL_USER,
    };
  }
  return {
    configured: false,
    provider: null,
    sender_email: null,
  };
}

function toBase64Url(str) {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function encodeSubjectUtf8(subject) {
  return `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;
}

function buildRawMimeMessage({ from, to, subject, text, html }) {
  const boundary = `sx_boundary_${Date.now().toString(16)}`;
  const lines = [
    ...(from ? [`From: SkillExchange <${from}>`] : []),
    `To: ${to}`,
    `Subject: ${encodeSubjectUtf8(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(text || '', 'utf8').toString('base64'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(html || `<p>${text || ''}</p>`, 'utf8').toString('base64'),
    '',
    `--${boundary}--`,
  ];
  return toBase64Url(lines.join('\r\n'));
}

async function fetchGmailAccessToken() {
  const key = `${process.env.GMAIL_CLIENT_ID}:${process.env.GMAIL_REFRESH_TOKEN}`;
  if (cachedOAuthToken.key === key && cachedOAuthToken.token && Date.now() < cachedOAuthToken.expiresAt) {
    return cachedOAuthToken.token;
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GMAIL_CLIENT_ID,
      client_secret: process.env.GMAIL_CLIENT_SECRET,
      refresh_token: process.env.GMAIL_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to authenticate with Google OAuth2 for Gmail API');
  }
  const ttlMs = Math.max(60, Number(data.expires_in) || 3500) * 1000;
  cachedOAuthToken = {
    key,
    token: data.access_token,
    expiresAt: Date.now() + ttlMs - 60000,
  };
  return data.access_token;
}

async function sendViaGmailApi({ to, subject, text, html }) {
  const accessToken = await fetchGmailAccessToken();
  const sender = process.env.GMAIL_SENDER_EMAIL || process.env.GMAIL_USER || '';
  const raw = buildRawMimeMessage({ from: sender, to, subject, text, html });

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `Gmail API send failed (${res.status})`);
  }
  return { ok: true, provider: 'gmail_api', id: data.id };
}

function getGmailSmtpTransporter() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  const key = `${user}:${pass}`;
  const isServerless = Boolean(process.env.VERCEL);

  // Reuse an authenticated pooled TLS connection on persistent servers;
  // avoid pooling across frozen serverless containers where idle sockets drop.
  if (!isServerless && cachedSmtpTransporter && cachedSmtpKey === key) {
    return cachedSmtpTransporter;
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    pool: !isServerless,
    maxConnections: 3,
    family: 4,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass },
  });

  if (!isServerless) {
    cachedSmtpKey = key;
    cachedSmtpTransporter = transporter;
  }
  return transporter;
}

async function sendViaGmailSmtp({ to, subject, text, html }) {
  const transporter = getGmailSmtpTransporter();

  const info = await transporter.sendMail({
    from: `SkillExchange <${process.env.GMAIL_USER}>`,
    to,
    subject,
    text,
    html,
  });

  return { ok: true, provider: 'gmail_smtp', id: info.messageId };
}

async function sendEmail({ to, subject, text, html }) {
  if (!to || !subject) {
    throw new Error('Recipient and subject are required');
  }
  if (customSenderForTests) {
    return customSenderForTests({ to, subject, text, html });
  }
  if (hasGmailApiConfig()) {
    return sendViaGmailApi({ to, subject, text, html });
  }
  if (hasGmailSmtpConfig()) {
    return sendViaGmailSmtp({ to, subject, text, html });
  }
  const err = new Error(
    'Gmail sending is not configured. Set GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN (Gmail API) or GMAIL_USER / GMAIL_APP_PASSWORD (Gmail SMTP) in backend/.env.'
  );
  err.code = 'MAILER_NOT_CONFIGURED';
  throw err;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildBrandedHtml({ heading, intro, code, footer, rawIntroHtml = false }) {
  const safeHeading = escapeHtml(heading);
  const safeIntro = rawIntroHtml ? intro : escapeHtml(intro).replace(/\n/g, '<br/>');
  const safeFooter = escapeHtml(footer);
  const safeCode = code ? escapeHtml(code) : '';
  return `
    <div style="font-family: Inter, Arial, sans-serif; background:#f7f7fc; padding:28px; color:#211d37;">
      <div style="max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e7e4f0; border-radius:14px; overflow:hidden;">
        <div style="background:#30205d; padding:20px 24px; color:#ffffff;">
          <p style="margin:0; font-size:11px; letter-spacing:0.06em; color:#d4c4ff; font-weight:700;">SKILLEXCHANGE · AIU CSE251</p>
          <h2 style="margin:6px 0 0; font-size:22px;">${safeHeading}</h2>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#211d37;">${safeIntro}</p>
          ${
            safeCode
              ? `<div style="background:#efeafe; border-radius:10px; padding:16px; text-align:center; margin:16px 0;">
                   <p style="margin:0 0 4px; font-size:11px; font-weight:700; color:#5639cc;">VERIFICATION CODE</p>
                   <p style="margin:0; font-size:30px; font-weight:700; letter-spacing:6px; color:#201c37;">${safeCode}</p>
                 </div>`
              : ''
          }
          <p style="margin:16px 0 0; font-size:12px; line-height:1.5; color:#655f79;">${safeFooter}</p>
        </div>
      </div>
    </div>
  `;
}

module.exports = {
  getMailerStatus,
  sendEmail,
  buildBrandedHtml,
  setCustomSenderForTests,
  isUsingTestSender,
};
