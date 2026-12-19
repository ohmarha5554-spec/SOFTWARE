import React, { useEffect, useMemo, useState } from 'react';
import HeroBanner from './HeroBanner';
import Modal from './Modal';
import { api } from '../api';

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function goalStatusPill(status) {
  if (status === 'completed') return { cls: 'pill-success', label: 'Achieved' };
  if (status === 'in_progress') return { cls: 'pill-warning', label: 'In progress' };
  return { cls: 'pill-purple', label: 'Upcoming' };
}

export default function LearningView({ user, matches, sessions, mySkills, notify }) {
  const acceptedMatches = useMemo(() => matches.filter((m) => m.status === 'accepted'), [matches]);
  const [selectedMatchId, setSelectedMatchId] = useState(acceptedMatches[0]?.id || null);
  const [learningData, setLearningData] = useState({ summary: { total_goals: 0, completed_goals: 0, in_progress_goals: 0, progress_percent: 0 }, goals: [], resources: [] });
  const [activeSubTab, setActiveSubTab] = useState('goals'); // 'goals' | 'notes' | 'skills'

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [showResourceModal, setShowResourceModal] = useState(false);

  const [goalTitle, setGoalTitle] = useState('');
  const [goalDesc, setGoalDesc] = useState('');
  const [goalStatus, setGoalStatus] = useState('not_started');
  const [goalNotes, setGoalNotes] = useState('');

  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (acceptedMatches.length && !acceptedMatches.some((m) => m.id === selectedMatchId)) {
      setSelectedMatchId(acceptedMatches[0].id);
    }
  }, [acceptedMatches, selectedMatchId]);

  async function loadLearning(matchId) {
    if (!matchId) {
      setLearningData({ summary: { total_goals: 0, completed_goals: 0, in_progress_goals: 0, progress_percent: 0 }, goals: [], resources: [] });
      return;
    }
    try {
      const data = await api.getLearning(matchId);
      setLearningData(data);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadLearning(selectedMatchId);
  }, [selectedMatchId]);

  const completedSessionsCount = useMemo(
    () => sessions.filter((s) => s.status === 'completed').length,
    [sessions]
  );

  const latestNotedGoal = useMemo(
    () => learningData.goals.find((g) => g.notes && g.notes.trim()) || null,
    [learningData.goals]
  );

  const partnerNameFor = (m) => (m.requester_id === user.id ? m.provider_name : m.requester_name);

  function openNewGoal() {
    setEditingGoal(null);
    setGoalTitle('');
    setGoalDesc('');
    setGoalStatus('not_started');
    setGoalNotes('');
    setShowGoalModal(true);
  }

  function openEditGoal(goal) {
    setEditingGoal(goal);
    setGoalTitle(goal.title);
    setGoalDesc(goal.description || '');
    setGoalStatus(goal.status);
    setGoalNotes(goal.notes || '');
    setShowGoalModal(true);
  }

  async function handleSaveGoal(e) {
    e.preventDefault();
    if (!selectedMatchId) return;
    setBusy(true);
    try {
      if (editingGoal) {
        await api.updateGoal(editingGoal.id, {
          title: goalTitle,
          description: goalDesc,
          status: goalStatus,
          notes: goalNotes,
        });
        notify('Learning goal updated');
      } else {
        await api.addGoal(selectedMatchId, { title: goalTitle, description: goalDesc });
        notify('Learning goal added');
      }
      setShowGoalModal(false);
      await loadLearning(selectedMatchId);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCycleGoalStatus(goal) {
    const order = ['not_started', 'in_progress', 'completed'];
    const next = order[(order.indexOf(goal.status) + 1) % order.length];
    try {
      await api.updateGoal(goal.id, { status: next });
      await loadLearning(selectedMatchId);
      notify(`Goal marked ${next.replace('_', ' ')}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteGoal(goalId) {
    try {
      await api.deleteGoal(goalId);
      await loadLearning(selectedMatchId);
      notify('Goal deleted');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAddResource(e) {
    e.preventDefault();
    if (!selectedMatchId) return;
    setBusy(true);
    try {
      await api.addResource(selectedMatchId, { title: resTitle, url: resUrl, description: resDesc });
      setShowResourceModal(false);
      setResTitle('');
      setResUrl('');
      setResDesc('');
      await loadLearning(selectedMatchId);
      notify('Learning resource shared');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteResource(resourceId) {
    try {
      await api.deleteResource(resourceId);
      await loadLearning(selectedMatchId);
      notify('Resource removed');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const wantedSkills = mySkills.filter((s) => s.type === 'want');

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 05  /  08"
        title="Learning progress & resources"
        subtitle="Track goals, take session notes and keep useful resources close."
        iconSrc="/assets/hero-learning.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Sessions completed</p>
          <p className="metric-value">{completedSessionsCount}</p>
          <p className="metric-caption">Across your exchanges</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Goals achieved</p>
          <p className="metric-value">
            {learningData.summary.completed_goals} / {learningData.summary.total_goals}
          </p>
          <p className="metric-caption">
            {learningData.summary.progress_percent || 0}% completion in active exchange
          </p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Resources saved</p>
          <p className="metric-value">{learningData.resources.length}</p>
          <p className="metric-caption">Links attached to this exchange</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading-row">
            <div className="panel-heading">
              <h2 className="panel-title">Goals &amp; session notes</h2>
              <p className="panel-subtitle">Keep a record of what you plan to learn and what you achieved.</p>
            </div>
            {acceptedMatches.length > 0 && (
              <select
                className="select-field"
                style={{ width: 230 }}
                value={selectedMatchId || ''}
                onChange={(e) => setSelectedMatchId(Number(e.target.value))}
                aria-label="Active exchange"
              >
                {acceptedMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.skill} · {partnerNameFor(m)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="pill-row">
            <button
              type="button"
              className={`pill pill-btn ${activeSubTab === 'goals' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setActiveSubTab('goals')}
            >
              Learning goals
            </button>
            <button
              type="button"
              className={`pill pill-btn ${activeSubTab === 'notes' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setActiveSubTab('notes')}
            >
              Session notes
            </button>
            <button
              type="button"
              className={`pill pill-btn ${activeSubTab === 'skills' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setActiveSubTab('skills')}
            >
              Learned skills
            </button>
          </div>

          {acceptedMatches.length === 0 ? (
            <p className="row-sub">Accept an exchange request first to manage shared goals and notes.</p>
          ) : activeSubTab === 'skills' ? (
            <div className="item-list">
              {wantedSkills.length === 0 ? (
                <p className="row-sub">Add skills you want to learn in your profile to track mastery here.</p>
              ) : (
                wantedSkills.map((sk) => (
                  <div key={sk.id} className="list-row">
                    <div className="row-main">
                      <p className="row-title">{sk.name}</p>
                      <p className="row-sub">
                        {sk.category} · Target level ({sk.level})
                      </p>
                    </div>
                    <span className="pill pill-purple">Active track</span>
                  </div>
                ))
              )}
            </div>
          ) : activeSubTab === 'notes' ? (
            <div className="item-list">
              {learningData.goals.filter((g) => g.notes || g.description).length === 0 ? (
                <p className="row-sub">Click any learning goal to add session notes.</p>
              ) : (
                learningData.goals
                  .filter((g) => g.notes || g.description)
                  .map((g) => (
                    <div key={g.id} className="list-row list-row-clickable" onClick={() => openEditGoal(g)}>
                      <div className="row-main">
                        <p className="row-title">{g.title}</p>
                        <p className="row-sub">{g.notes || g.description}</p>
                      </div>
                      <span className={`pill ${goalStatusPill(g.status).cls}`}>{goalStatusPill(g.status).label}</span>
                    </div>
                  ))
              )}
            </div>
          ) : (
            <div className="item-list">
              {learningData.goals.length === 0 ? (
                <p className="row-sub" style={{ padding: '12px 0' }}>
                  No learning goals added for this exchange yet.
                </p>
              ) : (
                learningData.goals.map((g) => {
                  const badge = goalStatusPill(g.status);
                  return (
                    <div key={g.id} className="list-row">
                      <div className="row-main" style={{ cursor: 'pointer' }} onClick={() => openEditGoal(g)}>
                        <p className="row-title">{g.title}</p>
                        <p className="row-sub">
                          {g.owner_name} · {formatShortDate(g.created_at)}
                          {g.description ? ` · ${g.description}` : ''}
                        </p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className={`pill pill-btn ${badge.cls}`}
                          onClick={() => handleCycleGoalStatus(g)}
                          title="Click to cycle status"
                        >
                          {badge.label}
                        </button>
                        <button
                          type="button"
                          className="pill-remove"
                          style={{ color: '#655f79', fontSize: 15 }}
                          onClick={() => handleDeleteGoal(g.id)}
                          title="Delete goal"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {latestNotedGoal && (
            <div className="highlight-box">
              <p className="highlight-title">Latest note · {latestNotedGoal.title}</p>
              <p className="highlight-text">{latestNotedGoal.notes}</p>
            </div>
          )}

          <div>
            <button
              type="button"
              className="btn-primary"
              onClick={openNewGoal}
              disabled={!selectedMatchId}
            >
              + Add learning goal
            </button>
          </div>
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Learning resources</h2>
            <p className="panel-subtitle">Links shared in your learning sessions.</p>
          </div>

          <div className="item-list">
            {learningData.resources.length === 0 ? (
              <p className="row-sub" style={{ padding: '10px 0' }}>
                No resources shared yet.
              </p>
            ) : (
              learningData.resources.map((res) => (
                <div key={res.id} className="list-row">
                  <div className="row-main">
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noreferrer"
                      className="row-title"
                      style={{ color: '#5639cc', textDecoration: 'none' }}
                    >
                      {res.title} ↗
                    </a>
                    <p className="row-sub">
                      {res.description || res.url} · {res.added_by_name}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="pill-remove"
                    style={{ color: '#655f79', fontSize: 15 }}
                    onClick={() => handleDeleteResource(res.id)}
                    title="Remove resource"
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>

          <div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowResourceModal(true)}
              disabled={!selectedMatchId}
            >
              + Add resource
            </button>
          </div>
        </div>
      </div>

      {showGoalModal && (
        <Modal
          title={editingGoal ? 'Update learning goal' : 'Add learning goal'}
          subtitle="Track milestones and session notes for your active exchange."
          onClose={() => setShowGoalModal(false)}
        >
          <form className="form-stack" onSubmit={handleSaveGoal}>
            <div className="form-group">
              <label className="form-label">Goal title</label>
              <input
                className="input-field"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="e.g. Build a Python data visualization script"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Description</label>
              <input
                className="input-field"
                value={goalDesc}
                onChange={(e) => setGoalDesc(e.target.value)}
                placeholder="Optional details"
              />
            </div>
            {editingGoal && (
              <>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select className="select-field" value={goalStatus} onChange={(e) => setGoalStatus(e.target.value)}>
                    <option value="not_started">Upcoming (Not started)</option>
                    <option value="in_progress">In progress</option>
                    <option value="completed">Achieved (Completed)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Session notes</label>
                  <textarea
                    className="textarea-field"
                    rows={3}
                    value={goalNotes}
                    onChange={(e) => setGoalNotes(e.target.value)}
                    placeholder="Record key takeaways and next steps..."
                  />
                </div>
              </>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowGoalModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Saving...' : editingGoal ? 'Save goal' : 'Add goal'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showResourceModal && (
        <Modal
          title="Share a learning resource"
          subtitle="Attach an HTTP or HTTPS tutorial, notebook, or guide."
          onClose={() => setShowResourceModal(false)}
        >
          <form className="form-stack" onSubmit={handleAddResource}>
            <div className="form-group">
              <label className="form-label">Title</label>
              <input
                className="input-field"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="e.g. Official Python Docs"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">URL</label>
              <input
                type="url"
                className="input-field"
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                placeholder="https://..."
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Label / Topic</label>
              <input
                className="input-field"
                value={resDesc}
                onChange={(e) => setResDesc(e.target.value)}
                placeholder="e.g. Python basics · Documentation"
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowResourceModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Sharing...' : 'Share resource'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
