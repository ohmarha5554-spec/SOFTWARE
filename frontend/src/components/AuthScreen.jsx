import React, { useEffect, useState } from 'react';
import { api } from '../api';

const DEMO_ACCOUNTS = [
  { label: 'Omar Hany Adel', role: 'Student', email: 'omar@aiu.edu.eg' },
  { label: 'Shahd Emad', role: 'Student', email: 'shahd@aiu.edu.eg' },
  { label: 'Ali Mohamed', role: 'Student', email: 'ali@aiu.edu.eg' },
  { label: 'Admin', role: 'Admin', email: 'admin@aiu.edu.eg' },
];

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [name, setName] = useState('');
  const [major, setMajor] = useState('Computer Science · Alamein International University');
  const [email, setEmail] = useState('omar@aiu.edu.eg');
  const [password, setPassword] = useState('123456');

  // Gmail verification / reset flow state
  const [emailStatus, setEmailStatus] = useState({ configured: false, provider: null, require_verification: false });
  const [otpSent, setOtpSent] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .emailStatus()
      .then((res) => setEmailStatus(res))
      .catch(() => {});
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setStatusNotice('');
    setOtpSent(false);
    setVerificationCode('');
    setVerificationToken('');
    if ((nextMode === 'register' || nextMode === 'forgot') && email === 'omar@aiu.edu.eg') {
      setEmail('');
      setPassword('');
    } else if (nextMode === 'login' && !email) {
      setEmail('omar@aiu.edu.eg');
      setPassword('123456');
    }
  }

  async function handleSendSignupCode() {
    setError('');
    setStatusNotice('');
    if (!name.trim()) {
      setError('Please enter your full name first.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your Gmail address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.sendVerification({ name: name.trim(), email: email.trim() });
      setOtpSent(true);
      setVerificationToken(res.verification_token || '');
      setStatusNotice(res.message || `6-digit verification code sent to ${email.trim()}`);
    } catch (err) {
      setError(err.message || 'Failed to send verification code to Gmail.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendResetCode(e) {
    e.preventDefault();
    setError('');
    setStatusNotice('');
    setLoading(true);
    try {
      const res = await api.forgotPassword({ email: email.trim() });
      setOtpSent(true);
      setVerificationToken(res.verification_token || '');
      setStatusNotice(res.message || `Reset code sent to ${email.trim()}`);
    } catch (err) {
      setError(err.message || 'Failed to send password reset code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setStatusNotice('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ email, password });
        onAuthenticated(res.token, res.user);
        return;
      }

      if (mode === 'register') {
        if (emailStatus.require_verification && !otpSent) {
          await handleSendSignupCode();
          return;
        }
        const payload = {
          name,
          email,
          password,
          major,
          ...(emailStatus.require_verification || verificationCode
            ? { verification_code: verificationCode, verification_token: verificationToken }
            : {}),
        };
        const res = await api.register(payload);
        onAuthenticated(res.token, res.user);
        return;
      }

      if (mode === 'forgot') {
        if (!otpSent) {
          await handleSendResetCode(e);
          return;
        }
        const res = await api.resetPasswordWithCode({
          email,
          verification_code: verificationCode,
          verification_token: verificationToken,
          new_password: newPassword,
        });
        setMode('login');
        setPassword(newPassword);
        setOtpSent(false);
        setVerificationCode('');
        setVerificationToken('');
        setNewPassword('');
        setStatusNotice(res.message || 'Password updated! Sign in with your new password.');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(demoEmail) {
    setError('');
    setStatusNotice('');
    setLoading(true);
    try {
      const res = await api.login({ email: demoEmail, password: '123456' });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message || 'Quick sign-in failed. Run npm run seed in backend first.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-hero-side">
        <div className="brand-row" style={{ padding: 0 }}>
          <div className="brand-mark-box">
            <img src="/assets/exchange-mark.svg" alt="" width={18} height={18} />
          </div>
          <div>
            <p className="brand-title">SkillExchange</p>
            <p className="brand-subtitle">STUDENT SKILL EXCHANGE</p>
          </div>
        </div>

        <div className="auth-hero-content">
          <p className="hero-eyebrow">ALAMEIN INTERNATIONAL UNIVERSITY · CSE251</p>
          <h1 className="auth-hero-headline">Exchange skills, schedule sessions, and track your learning progress.</h1>
          <p className="auth-hero-copy">
            Create your own verified student account from scratch, add your skills and weekly schedule, and receive
            real-time notifications in-app and via Gmail.
          </p>
          <div className="auth-feature-list">
            <div className="auth-feature-item">01–06 · Student Workspace: Skills, Matching, Exchanges, Sessions, Learning &amp; Chat</div>
            <div className="auth-feature-item">07 · Administration: Moderation Queue, Account Controls &amp; Skill Categories</div>
            <div className="auth-feature-item">08 · Real SQLite Database + Gmail API Verification &amp; Email Notifications</div>
          </div>
        </div>

        <p style={{ color: '#b6a8d0', fontSize: 11, fontWeight: 600 }}>
          CSE251 Software Engineering · Team Bonus Implementation
        </p>
      </div>

      <div className="auth-form-side">
        <div className="auth-card">
          <div className="panel-heading">
            <h2 className="panel-title">
              {mode === 'login'
                ? 'Sign in to SkillExchange'
                : mode === 'register'
                  ? 'Create your student account'
                  : 'Reset password via Gmail'}
            </h2>
            <p className="panel-subtitle">
              {mode === 'login'
                ? 'Sign in with your own account or test a starter account below.'
                : mode === 'register'
                  ? 'Register a fresh account stored directly in SQLite (starts empty so you build your own profile).'
                  : 'Receive a 6-digit verification code on your Gmail to set a new password.'}
            </p>
          </div>

          <div className="pill-row">
            <button
              type="button"
              className={`pill pill-btn ${mode === 'login' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`pill pill-btn ${mode === 'register' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => switchMode('register')}
            >
              Create account
            </button>
            <button
              type="button"
              className={`pill pill-btn ${mode === 'forgot' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => switchMode('forgot')}
            >
              Forgot password
            </button>
          </div>

          {mode !== 'login' && (
            <div className={emailStatus.configured ? 'highlight-box' : 'surface-card-sm'}>
              <p className="highlight-title">
                {emailStatus.configured
                  ? `Gmail verification active (${emailStatus.provider === 'gmail_api' ? 'Gmail API OAuth2' : 'Gmail SMTP'})`
                  : 'Gmail credentials not yet set in backend/.env'}
              </p>
              <p className="highlight-text">
                {emailStatus.configured
                  ? 'Enter any Gmail or university email below — the 6-digit verification code and notifications will be sent directly to that inbox.'
                  : 'To send real emails to your Gmail inbox, add GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN (or GMAIL_USER + GMAIL_APP_PASSWORD) in backend/.env. You can still register directly in the SQLite database right now.'}
              </p>
            </div>
          )}

          {statusNotice && (
            <div
              style={{
                background: '#e5f7ef',
                color: '#15634f',
                borderRadius: 8,
                padding: '9px 12px',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {statusNotice}
            </div>
          )}

          {error && <div className="alert-error">{error}</div>}

          <form className="form-stack" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="auth-name">Full name</label>
                  <input
                    id="auth-name"
                    className="input-field"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Omar Hany"
                    disabled={otpSent}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="auth-major">Major / University</label>
                  <input
                    id="auth-major"
                    className="input-field"
                    value={major}
                    onChange={(e) => setMajor(e.target.value)}
                    placeholder="Computer Science · AIU"
                    disabled={otpSent}
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="auth-email">
                {mode === 'login' ? 'Email address' : 'Your Gmail / University email'}
              </label>
              <input
                id="auth-email"
                type="email"
                className="input-field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="yourname@gmail.com"
                disabled={otpSent}
                required
              />
            </div>

            {mode !== 'forgot' && (
              <div className="form-group">
                <label className="form-label" htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  type="password"
                  className="input-field"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  disabled={otpSent}
                  required
                />
              </div>
            )}

            {(mode === 'register' || mode === 'forgot') && otpSent && (
              <>
                <div className="form-group">
                  <label className="form-label" htmlFor="auth-otp">6-digit Gmail verification code</label>
                  <input
                    id="auth-otp"
                    className="input-field"
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    required
                  />
                  <span style={{ fontSize: 11, color: '#655f79' }}>
                    Arrives in a few seconds — also check Spam or Updates if you do not see it right away.
                  </span>
                </div>

                {mode === 'forgot' && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="auth-new-pass">New password</label>
                    <input
                      id="auth-new-pass"
                      type="password"
                      className="input-field"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      minLength={6}
                      required
                    />
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={loading}
                    onClick={mode === 'register' ? handleSendSignupCode : handleSendResetCode}
                  >
                    Resend code
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={loading}
                    onClick={() => {
                      setOtpSent(false);
                      setVerificationCode('');
                      setStatusNotice('');
                    }}
                  >
                    Edit email
                  </button>
                </div>
              </>
            )}

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading
                ? mode === 'login'
                  ? 'Signing in...'
                  : otpSent
                    ? mode === 'forgot'
                      ? 'Updating password...'
                      : 'Creating account...'
                    : 'Sending code...'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'register'
                    ? emailStatus.require_verification && !otpSent
                      ? 'Send verification code to Gmail'
                      : otpSent
                        ? 'Verify Gmail & Create account'
                        : 'Create account in SQLite'
                    : !otpSent
                      ? 'Send reset code to Gmail'
                      : 'Reset password'}
            </button>
          </form>

          <div className="divider-line" />

          <div className="form-stack" style={{ gap: 8 }}>
            <p className="section-micro-label">Starter demo accounts in SQLite (password: 123456)</p>
            <div className="demo-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="demo-btn"
                  disabled={loading}
                  onClick={() => quickLogin(acc.email)}
                >
                  <span className="demo-btn-name">{acc.label}</span>
                  <span className="demo-btn-role">{acc.role} · {acc.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
