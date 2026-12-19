import React, { useEffect, useMemo, useState } from 'react';
import HeroBanner from './HeroBanner';
import Modal from './Modal';
import { api } from '../api';

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function ExchangesView({ user, matches, onNavigate, onRefresh, notify }) {
  const [boxFilter, setBoxFilter] = useState('incoming'); // 'incoming' | 'outgoing' | 'history'
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [termsText, setTermsText] = useState('');
  const [targetSessions, setTargetSessions] = useState(4);
  const [busy, setBusy] = useState(false);

  const incomingPending = useMemo(
    () => matches.filter((m) => m.provider_id === user.id && m.status === 'pending'),
    [matches, user.id]
  );
  const outgoingPending = useMemo(
    () => matches.filter((m) => m.requester_id === user.id && m.status === 'pending'),
    [matches, user.id]
  );
  const acceptedMatches = useMemo(
    () => matches.filter((m) => m.status === 'accepted'),
    [matches]
  );
  const historyMatches = useMemo(
    () => matches.filter((m) => m.status !== 'pending'),
    [matches]
  );

  useEffect(() => {
    if (acceptedMatches.length && !acceptedMatches.some((m) => m.id === selectedMatchId)) {
      setSelectedMatchId(acceptedMatches[0].id);
    }
  }, [acceptedMatches, selectedMatchId]);

  const activeAgreement = acceptedMatches.find((m) => m.id === selectedMatchId) || acceptedMatches[0] || null;

  async function handleMatchAction(id, status) {
    try {
      await api.updateMatchStatus(id, status);
      await onRefresh();
      notify(`Request ${status}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function openTermsModal() {
    if (!activeAgreement) return;
    setTermsText(
      activeAgreement.terms ||
        `${activeAgreement.target_sessions || 4} sessions · 60 min each · online. Agree on learning milestones together.`
    );
    setTargetSessions(activeAgreement.target_sessions || 4);
    setShowTermsModal(true);
  }

  async function handleSaveTerms(e) {
    e.preventDefault();
    if (!activeAgreement) return;
    setBusy(true);
    try {
      await api.updateMatchTerms(activeAgreement.id, {
        terms: termsText,
        target_sessions: Number(targetSessions),
      });
      setShowTermsModal(false);
      await onRefresh();
      notify('Agreement terms updated');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const displayedList =
    boxFilter === 'incoming'
      ? incomingPending
      : boxFilter === 'outgoing'
        ? outgoingPending
        : historyMatches;

  const partnerNameFor = (m) => (m.requester_id === user.id ? m.provider_name : m.requester_name);

  const completedCount = activeAgreement?.completed_sessions || 0;
  const totalTarget = activeAgreement?.target_sessions || 4;
  const progressPct = Math.min(100, Math.round((completedCount / Math.max(1, totalTarget)) * 100));

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 03  /  08"
        title="Exchanges & agreements"
        subtitle="Review incoming requests, track your history and agree on exchange terms."
        iconSrc="/assets/hero-exchange.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Incoming requests</p>
          <p className="metric-value">{incomingPending.length}</p>
          <p className="metric-caption">Awaiting your response</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Outgoing requests</p>
          <p className="metric-value">{outgoingPending.length}</p>
          <p className="metric-caption">Sent to other students</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Active agreements</p>
          <p className="metric-value">{acceptedMatches.length}</p>
          <p className="metric-caption">Exchanges in progress</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading">
            <h2 className="panel-title">Exchange requests</h2>
            <p className="panel-subtitle">Track incoming and outgoing requests, plus your exchange history.</p>
          </div>

          <div className="pill-row">
            <button
              type="button"
              className={`pill pill-btn ${boxFilter === 'incoming' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setBoxFilter('incoming')}
            >
              Incoming · {incomingPending.length}
            </button>
            <button
              type="button"
              className={`pill pill-btn ${boxFilter === 'outgoing' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setBoxFilter('outgoing')}
            >
              Outgoing · {outgoingPending.length}
            </button>
            <button
              type="button"
              className={`pill pill-btn ${boxFilter === 'history' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setBoxFilter('history')}
            >
              History ({historyMatches.length})
            </button>
          </div>

          <div className="form-stack" style={{ gap: 10 }}>
            {displayedList.length === 0 ? (
              <div className="surface-card-sm">
                <p className="row-sub">No {boxFilter} requests to show.</p>
              </div>
            ) : (
              displayedList.map((m) => (
                <div
                  key={m.id}
                  className="surface-card"
                  style={{ cursor: m.status === 'accepted' ? 'pointer' : 'default' }}
                  onClick={() => {
                    if (m.status === 'accepted') setSelectedMatchId(m.id);
                  }}
                >
                  <div className="row-main">
                    <p className="row-title">{partnerNameFor(m)}</p>
                    <p className="row-sub">
                      {m.skill} · {formatShortDate(m.created_at)}
                      {m.message ? ` — "${m.message}"` : ''}
                    </p>
                  </div>

                  {m.status === 'pending' && m.provider_id === user.id && (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => handleMatchAction(m.id, 'rejected')}
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => handleMatchAction(m.id, 'accepted')}
                      >
                        Accept
                      </button>
                    </div>
                  )}

                  {m.status === 'pending' && m.requester_id === user.id && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleMatchAction(m.id, 'cancelled')}
                    >
                      Withdraw
                    </button>
                  )}

                  {m.status !== 'pending' && (
                    <span
                      className={`pill ${
                        m.status === 'accepted'
                          ? 'pill-success'
                          : m.status === 'rejected'
                            ? 'pill-danger'
                            : 'pill-neutral'
                      }`}
                    >
                      {m.status === 'cancelled'
                        ? 'Withdrawn'
                        : m.status.charAt(0).toUpperCase() + m.status.slice(1)}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>

          {boxFilter !== 'history' && historyMatches.length > 0 && (
            <>
              <div className="divider-line" />
              <p className="section-micro-label">RECENT HISTORY</p>
              <div className="item-list">
                {historyMatches.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className={`list-row ${m.status === 'accepted' ? 'list-row-clickable' : ''}`}
                    onClick={() => {
                      if (m.status === 'accepted') setSelectedMatchId(m.id);
                    }}
                  >
                    <div className="row-main">
                      <p className="row-title">{partnerNameFor(m)}</p>
                      <p className="row-sub">
                        {m.skill} · {formatShortDate(m.created_at)}
                      </p>
                    </div>
                    <span
                      className={`pill ${
                        m.status === 'accepted'
                          ? 'pill-success'
                          : m.status === 'rejected'
                            ? 'pill-danger'
                            : 'pill-neutral'
                      }`}
                    >
                      {m.status === 'cancelled'
                        ? 'Withdrawn'
                        : m.status.charAt(0).toUpperCase() + m.status.slice(1)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Active agreement</h2>
            <p className="panel-subtitle">
              {activeAgreement
                ? `${activeAgreement.skill} with ${partnerNameFor(activeAgreement)}`
                : 'Accept an exchange request to view terms'}
            </p>
          </div>

          {activeAgreement ? (
            <>
              {acceptedMatches.length > 1 && (
                <select
                  className="select-field"
                  value={activeAgreement.id}
                  onChange={(e) => setSelectedMatchId(Number(e.target.value))}
                >
                  {acceptedMatches.map((m) => (
                    <option key={m.id} value={m.id}>
                      {partnerNameFor(m)} · {m.skill}
                    </option>
                  ))}
                </select>
              )}

              <div>
                <span className="pill pill-success">In progress</span>
              </div>

              <div className="highlight-box">
                <p className="highlight-title">Exchange terms</p>
                <p className="highlight-text">
                  {activeAgreement.terms ||
                    `${totalTarget} sessions · 60 min each · online. Coordinate session goals with ${partnerNameFor(activeAgreement)}.`}
                </p>
              </div>

              <div className="row-main">
                <p className="row-title">Session progress</p>
                <p className="row-sub">
                  {completedCount} of {totalTarget} sessions completed
                </p>
              </div>

              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
                <button type="button" className="btn-secondary" onClick={() => onNavigate('sessions')}>
                  Open session schedule →
                </button>
                <button type="button" className="btn-secondary" onClick={openTermsModal}>
                  Propose changes
                </button>
              </div>
            </>
          ) : (
            <p className="row-sub">Once an exchange is accepted, your shared agreement and session progress appear here.</p>
          )}
        </div>
      </div>

      {showTermsModal && activeAgreement && (
        <Modal
          title="Update exchange terms"
          subtitle={`Modify agreement terms with ${partnerNameFor(activeAgreement)}.`}
          onClose={() => setShowTermsModal(false)}
        >
          <form className="form-stack" onSubmit={handleSaveTerms}>
            <div className="form-group">
              <label className="form-label">Planned sessions count</label>
              <input
                type="number"
                min={1}
                max={50}
                className="input-field"
                value={targetSessions}
                onChange={(e) => setTargetSessions(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Agreement details</label>
              <textarea
                className="textarea-field"
                rows={4}
                value={termsText}
                onChange={(e) => setTermsText(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowTermsModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save terms'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
