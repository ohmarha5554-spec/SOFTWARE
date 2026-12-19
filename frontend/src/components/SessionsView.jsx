import React, { useEffect, useMemo, useState } from 'react';
import HeroBanner from './HeroBanner';
import Modal from './Modal';
import { api } from '../api';

function toLocalDateKey(dateOrIso) {
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getWeekDays(anchorDate = new Date()) {
  const base = new Date(anchorDate);
  const day = base.getDay();
  const diffToMon = (day === 0 ? -6 : 1) - day;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMon);
  monday.setHours(0, 0, 0, 0);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return {
      isoDate: toLocalDateKey(d),
      dateObj: d,
      dow: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
      dayNum: d.getDate(),
      fullDate: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    };
  });
}

function formatTimeRange(iso, durationMinutes) {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return '';
  const end = new Date(start.getTime() + durationMinutes * 60000);
  const fmt = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${fmt(start)}–${fmt(end)}`;
}

function downloadIcs(session, partnerName) {
  const start = new Date(session.scheduled_at);
  const end = new Date(start.getTime() + session.duration_minutes * 60000);
  const toIcsDate = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkillExchange//CSE251//EN',
    'BEGIN:VEVENT',
    `UID:skillexchange-session-${session.id}@aiu.edu.eg`,
    `DTSTAMP:${toIcsDate(new Date())}`,
    `DTSTART:${toIcsDate(start)}`,
    `DTEND:${toIcsDate(end)}`,
    `SUMMARY:${session.skill} with ${partnerName}`,
    `LOCATION:${session.location || 'Online'}`,
    'DESCRIPTION:SkillExchange learning session',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `skillexchange-session-${session.id}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function SessionsView({ user, matches, sessions, onNavigate, onRefresh, notify }) {
  const [filterTab, setFilterTab] = useState('scheduled'); // 'scheduled' | 'all' | 'completed'
  const [selectedDayIso, setSelectedDayIso] = useState(null);
  const [selectedSessionId, setSelectedSessionId] = useState(null);

  const [showProposeModal, setShowProposeModal] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);

  // Form states
  const acceptedMatches = useMemo(() => matches.filter((m) => m.status === 'accepted'), [matches]);
  const [matchId, setMatchId] = useState('');
  const [dateTimeLocal, setDateTimeLocal] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [location, setLocation] = useState('Online');
  const [busy, setBusy] = useState(false);

  const scheduledSessions = useMemo(() => sessions.filter((s) => s.status === 'scheduled'), [sessions]);
  const completedSessions = useMemo(() => sessions.filter((s) => s.status === 'completed'), [sessions]);

  const weekAnchor = useMemo(() => {
    if (scheduledSessions.length > 0) return new Date(scheduledSessions[0].scheduled_at);
    return new Date();
  }, [scheduledSessions]);

  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);

  const filteredSessions = useMemo(() => {
    let list =
      filterTab === 'scheduled'
        ? scheduledSessions
        : filterTab === 'completed'
          ? sessions.filter((s) => s.status !== 'scheduled')
          : sessions;
    if (selectedDayIso) {
      list = list.filter((s) => toLocalDateKey(s.scheduled_at) === selectedDayIso);
    }
    return list;
  }, [filterTab, scheduledSessions, sessions, selectedDayIso]);

  useEffect(() => {
    if (filteredSessions.length && !filteredSessions.some((s) => s.id === selectedSessionId)) {
      setSelectedSessionId(filteredSessions[0].id);
    } else if (!filteredSessions.length && sessions.length && !selectedSessionId) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [filteredSessions, sessions, selectedSessionId]);

  const activeSession = sessions.find((s) => s.id === selectedSessionId) || scheduledSessions[0] || sessions[0] || null;
  const partnerNameFor = (se) => (se.requester_id === user.id ? se.provider_name : se.requester_name);
  const partnerIdFor = (se) => (se.requester_id === user.id ? se.provider_id : se.requester_id);

  function openPropose() {
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setHours(14, 0, 0, 0);
    const localIso = new Date(tomorrow.getTime() - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setMatchId(acceptedMatches[0] ? String(acceptedMatches[0].id) : '');
    setDateTimeLocal(localIso);
    setDurationMinutes(60);
    setLocation('Online');
    setShowProposeModal(true);
  }

  function openReschedule() {
    if (!activeSession) return;
    const dt = new Date(activeSession.scheduled_at);
    const localIso = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setDateTimeLocal(localIso);
    setDurationMinutes(activeSession.duration_minutes || 60);
    setLocation(activeSession.location || 'Online');
    setShowRescheduleModal(true);
  }

  async function handleProposeSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createSession({
        match_id: Number(matchId),
        scheduled_at: new Date(dateTimeLocal).toISOString(),
        duration_minutes: Number(durationMinutes),
        location,
      });
      setShowProposeModal(false);
      await onRefresh();
      notify('Session scheduled');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRescheduleSubmit(e) {
    e.preventDefault();
    if (!activeSession) return;
    setBusy(true);
    try {
      await api.updateSession(activeSession.id, {
        scheduled_at: new Date(dateTimeLocal).toISOString(),
        duration_minutes: Number(durationMinutes),
        location,
      });
      setShowRescheduleModal(false);
      await onRefresh();
      notify('Session rescheduled');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(sessionId, status) {
    try {
      await api.updateSession(sessionId, { status });
      await onRefresh();
      notify(`Session marked as ${status}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleReportMissed(session) {
    try {
      await api.submitReport({
        target_type: 'user',
        target_id: partnerIdFor(session),
        reason: `Missed scheduled ${session.skill} session (${new Date(session.scheduled_at).toLocaleString()}).`,
      });
      notify('Missed session report submitted to admin');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const weekLabel = `${weekDays[0].dayNum}–${weekDays[6].dayNum} ${weekDays[6].dateObj.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  })}`;

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 04  /  08"
        title="Session scheduling"
        subtitle="Plan learning sessions, confirm attendance and export accepted sessions."
        iconSrc="/assets/hero-calendar.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Upcoming sessions</p>
          <p className="metric-value">{scheduledSessions.length}</p>
          <p className="metric-caption">Confirmed and scheduled</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Active exchanges</p>
          <p className="metric-value">{acceptedMatches.length}</p>
          <p className="metric-caption">Ready for scheduling</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Completed sessions</p>
          <p className="metric-value">{completedSessions.length}</p>
          <p className="metric-caption">Across all exchanges</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading">
            <h2 className="panel-title">Session calendar</h2>
            <p className="panel-subtitle">{weekLabel} · Local time</p>
          </div>

          <div className="pill-row">
            <button
              type="button"
              className={`pill pill-btn ${filterTab === 'scheduled' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setFilterTab('scheduled')}
            >
              Upcoming ({scheduledSessions.length})
            </button>
            <button
              type="button"
              className={`pill pill-btn ${filterTab === 'all' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setFilterTab('all')}
            >
              All · {sessions.length}
            </button>
            <button
              type="button"
              className={`pill pill-btn ${filterTab === 'completed' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setFilterTab('completed')}
            >
              Attendance ({sessions.length - scheduledSessions.length})
            </button>
            {selectedDayIso && (
              <button type="button" className="pill pill-purple pill-btn" onClick={() => setSelectedDayIso(null)}>
                Clear day filter ×
              </button>
            )}
          </div>

          <div className="week-strip">
            {weekDays.map((day) => {
              const hasSes = sessions.some((s) => toLocalDateKey(s.scheduled_at) === day.isoDate);
              const isSelected = selectedDayIso === day.isoDate;
              return (
                <button
                  key={day.isoDate}
                  type="button"
                  className={`day-tile${isSelected ? ' active' : ''}`}
                  onClick={() => setSelectedDayIso(isSelected ? null : day.isoDate)}
                >
                  <span className="day-tile-dow">{day.dow}</span>
                  <span className="day-tile-num">{day.dayNum}</span>
                  {hasSes && <span className="day-tile-dot" />}
                </button>
              );
            })}
          </div>

          <div className="item-list">
            {filteredSessions.length === 0 ? (
              <p className="row-sub" style={{ padding: '12px 0' }}>
                No sessions match this filter.
              </p>
            ) : (
              filteredSessions.map((se) => {
                const dayNum = new Date(se.scheduled_at).getDate();
                const isSelected = activeSession?.id === se.id;
                return (
                  <div
                    key={se.id}
                    className={`list-row list-row-clickable${isSelected ? ' list-row-active' : ''}`}
                    onClick={() => setSelectedSessionId(se.id)}
                  >
                    <div className="date-chip">{dayNum}</div>
                    <div className="row-main">
                      <p className="row-title">{se.skill}</p>
                      <p className="row-sub">
                        {partnerNameFor(se)} · {formatTimeRange(se.scheduled_at, se.duration_minutes)} ·{' '}
                        {se.location || 'Online'}
                      </p>
                    </div>
                    <span
                      className={`pill ${
                        se.status === 'scheduled' || se.status === 'completed' ? 'pill-success' : 'pill-neutral'
                      }`}
                    >
                      {se.status === 'scheduled'
                        ? 'Confirmed'
                        : se.status.charAt(0).toUpperCase() + se.status.slice(1)}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          <div>
            <button
              type="button"
              className="btn-primary"
              onClick={openPropose}
              disabled={acceptedMatches.length === 0}
              title={acceptedMatches.length === 0 ? 'Accept an exchange first' : undefined}
            >
              + Propose a session
            </button>
          </div>
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Next session</h2>
            <p className="panel-subtitle">
              {activeSession
                ? new Date(activeSession.scheduled_at).toLocaleDateString('en-GB', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'No session selected'}
            </p>
          </div>

          {activeSession ? (
            <>
              <div>
                <span
                  className={`pill ${
                    activeSession.status === 'cancelled' ? 'pill-neutral' : 'pill-success'
                  }`}
                >
                  {activeSession.status === 'scheduled'
                    ? 'Confirmed'
                    : activeSession.status.charAt(0).toUpperCase() + activeSession.status.slice(1)}
                </span>
              </div>

              <div className="row-main">
                <p className="row-title">{activeSession.skill}</p>
                <p className="row-sub">
                  With {partnerNameFor(activeSession)} · {activeSession.location || 'Online'}
                </p>
              </div>

              <div className="highlight-box">
                <p className="highlight-title">
                  {formatTimeRange(activeSession.scheduled_at, activeSession.duration_minutes)} ({activeSession.duration_minutes} min)
                </p>
                <p className="highlight-text">
                  Confirm attendance once the session finishes to unlock partner ratings, or report a missed session.
                </p>
              </div>

              {activeSession.status === 'scheduled' && (
                <>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="btn-secondary" onClick={openReschedule}>
                      Reschedule
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => handleStatusChange(activeSession.id, 'cancelled')}
                    >
                      Cancel session
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => handleStatusChange(activeSession.id, 'completed')}
                    >
                      Mark completed
                    </button>
                    <button
                      type="button"
                      className="btn-danger-outline"
                      onClick={() => handleReportMissed(activeSession)}
                    >
                      Report missed
                    </button>
                  </div>
                </>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    downloadIcs(activeSession, partnerNameFor(activeSession));
                    notify('Calendar invite (.ics) downloaded');
                  }}
                >
                  Export calendar (.ics)
                </button>
                <button type="button" className="btn-secondary" onClick={() => onNavigate('learning')}>
                  Open learning workspace →
                </button>
              </div>
            </>
          ) : (
            <p className="row-sub">Schedule a session for one of your accepted exchanges to see details here.</p>
          )}
        </div>
      </div>

      {showProposeModal && (
        <Modal
          title="Propose a session"
          subtitle="Overlapping sessions for either student are automatically prevented."
          onClose={() => setShowProposeModal(false)}
        >
          <form className="form-stack" onSubmit={handleProposeSubmit}>
            <div className="form-group">
              <label className="form-label">Accepted exchange</label>
              <select className="select-field" value={matchId} onChange={(e) => setMatchId(e.target.value)} required>
                {acceptedMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.skill} with {m.requester_id === user.id ? m.provider_name : m.requester_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Date &amp; time</label>
                <input
                  type="datetime-local"
                  className="input-field"
                  value={dateTimeLocal}
                  onChange={(e) => setDateTimeLocal(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Duration (minutes)</label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  className="input-field"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Location / Meeting link</label>
              <input
                className="input-field"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Online or Campus Library"
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowProposeModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Scheduling...' : 'Schedule session'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showRescheduleModal && activeSession && (
        <Modal
          title="Reschedule session"
          subtitle={`Update date, duration, or location for ${activeSession.skill}.`}
          onClose={() => setShowRescheduleModal(false)}
        >
          <form className="form-stack" onSubmit={handleRescheduleSubmit}>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">New date &amp; time</label>
                <input
                  type="datetime-local"
                  className="input-field"
                  value={dateTimeLocal}
                  onChange={(e) => setDateTimeLocal(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Duration (minutes)</label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  className="input-field"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Location</label>
              <input className="input-field" value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowRescheduleModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Updating...' : 'Save schedule'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
