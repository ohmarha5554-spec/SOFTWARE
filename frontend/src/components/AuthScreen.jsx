import React, { useState } from 'react';
import { api } from '../api';

const DEMO_ACCOUNTS = [
  { label: 'Omar Hany Adel', role: 'Student', email: 'omar@aiu.edu.eg' },
  { label: 'Shahd Emad', role: 'Student', email: 'shahd@aiu.edu.eg' },
  { label: 'Ali Mohamed', role: 'Student', email: 'ali@aiu.edu.eg' },
  { label: 'Admin', role: 'Admin', email: 'admin@aiu.edu.eg' },
];

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [major, setMajor] = useState('Computer Science · Alamein International University');
  const [email, setEmail] = useState('omar@aiu.edu.eg');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password, major });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  async function quickLogin(demoEmail) {
    setError('');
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
            Connect with peers across campus, match complementary skills, coordinate study sessions without schedule
            conflicts, and review completed exchanges.
          </p>
          <div className="auth-feature-list">
            <div className="auth-feature-item">01–06 · Student Workspace: Skills, Matching, Exchanges, Sessions, Learning & Chat</div>
            <div className="auth-feature-item">07 · Administration: Moderation Queue, Account Controls & Skill Categories</div>
            <div className="auth-feature-item">08 · Notification Center: Live updates synced with SQLite database</div>
          </div>
        </div>

        <p style={{ color: '#b6a8d0', fontSize: 11, fontWeight: 600 }}>
          CSE251 Software Engineering · Team Bonus Implementation
        </p>
      </div>

      <div className="auth-form-side">
        <div className="auth-card">
          <div className="panel-heading">
            <h2 className="panel-title">{mode === 'login' ? 'Sign in to SkillExchange' : 'Create student account'}</h2>
            <p className="panel-subtitle">
              {mode === 'login'
                ? 'Sign in as a student or admin to open your dedicated workspace.'
                : 'Register a new student profile to list skills and find exchange partners.'}
            </p>
          </div>

          <div className="pill-row">
            <button
              type="button"
              className={`pill pill-btn ${mode === 'login' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`pill pill-btn ${mode === 'register' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Create account
            </button>
          </div>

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
                    placeholder="e.g. Nour Hassan"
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
                  />
                </div>
              </>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="auth-email">University email</label>
              <input
                id="auth-email"
                type="email"
                className="input-field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@aiu.edu.eg"
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                type="password"
                className="input-field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                required
              />
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <div className="divider-line" />

          <div className="form-stack" style={{ gap: 8 }}>
            <p className="section-micro-label">Quick demo sign-in (password: 123456)</p>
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
