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

export default function AdminView({ notify }) {
  const [stats, setStats] = useState({ users: 0, completed_sessions: 0, average_rating: null, pending_reports: 0 });
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [skills, setSkills] = useState([]);

  const [queueFilter, setQueueFilter] = useState('open'); // 'open' | 'resolved' | 'users'
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);

  const [showAddSkillModal, setShowAddSkillModal] = useState(false);
  const [showRenameCatModal, setShowRenameCatModal] = useState(false);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('');
  const [renameTarget, setRenameTarget] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadAdminData() {
    try {
      const [st, rep, usr, skl] = await Promise.all([
        api.getAdminStats(),
        api.getAdminReports(),
        api.getAdminUsers(),
        api.getSkills(),
      ]);
      setStats(st);
      setReports(rep);
      setUsers(usr);
      setSkills(skl);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadAdminData();
  }, []);

  const openReports = useMemo(() => reports.filter((r) => r.status === 'pending'), [reports]);
  const resolvedReports = useMemo(() => reports.filter((r) => r.status !== 'pending'), [reports]);
  const shownReports = queueFilter === 'open' ? openReports : resolvedReports;

  useEffect(() => {
    if (shownReports.length && !shownReports.some((r) => r.id === selectedReportId)) {
      setSelectedReportId(shownReports[0].id);
    }
  }, [shownReports, selectedReportId]);

  const selectedReport = shownReports.find((r) => r.id === selectedReportId) || shownReports[0] || null;

  const categoryGroups = useMemo(() => {
    const map = new Map();
    for (const sk of skills) {
      if (!map.has(sk.category)) map.set(sk.category, []);
      map.get(sk.category).push(sk);
    }
    return [...map.entries()].map(([name, items]) => ({ name, items }));
  }, [skills]);

  useEffect(() => {
    if (categoryGroups.length && (!selectedCategory || !categoryGroups.some((c) => c.name === selectedCategory))) {
      setSelectedCategory(categoryGroups[0].name);
    }
  }, [categoryGroups, selectedCategory]);

  async function handleResolve(action) {
    if (!selectedReport) return;
    setBusy(true);
    try {
      await api.resolveAdminReport(selectedReport.id, { action });
      await loadAdminData();
      notify(`Report #R-${selectedReport.id} updated (${action.replace('_', ' ')})`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleUser(u) {
    try {
      await api.toggleAdminUser(u.id, !u.is_active);
      await loadAdminData();
      notify(`${u.name} ${u.is_active ? 'suspended' : 'reactivated'}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAddSkill(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createSkill({ name: newSkillName, category: newSkillCategory });
      setShowAddSkillModal(false);
      setNewSkillName('');
      setNewSkillCategory('');
      await loadAdminData();
      notify('Skill & category added');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameCategory(e) {
    e.preventDefault();
    if (!selectedCategory) return;
    setBusy(true);
    try {
      await api.renameSkillCategory({ old_category: selectedCategory, new_category: renameTarget });
      setSelectedCategory(renameTarget.trim());
      setShowRenameCatModal(false);
      await loadAdminData();
      notify('Category renamed');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCategory() {
    if (!selectedCategory) return;
    setBusy(true);
    try {
      await api.deleteSkillCategory(selectedCategory);
      setSelectedCategory(null);
      await loadAdminData();
      notify('Category deleted');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const activeCategoryObj = categoryGroups.find((c) => c.name === selectedCategory) || null;

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 07  /  08"
        title="Administration"
        subtitle="Review reports, manage skill categories and monitor platform activity."
        iconSrc="/assets/hero-shield.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Student registrations</p>
          <p className="metric-value">{stats.users}</p>
          <p className="metric-caption">Total registered students</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Completed sessions</p>
          <p className="metric-value">{stats.completed_sessions}</p>
          <p className="metric-caption">Across the platform</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Average rating</p>
          <p className="metric-value">{stats.average_rating ? `${stats.average_rating} / 5` : '—'}</p>
          <p className="metric-caption">Across all submitted reviews</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading">
            <h2 className="panel-title">Moderation queue</h2>
            <p className="panel-subtitle">Review student reports and take action on accounts or reviews.</p>
          </div>

          <div className="pill-row">
            <button
              type="button"
              className={`pill pill-btn ${queueFilter === 'open' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setQueueFilter('open')}
            >
              Open · {openReports.length}
            </button>
            <button
              type="button"
              className={`pill pill-btn ${queueFilter === 'resolved' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setQueueFilter('resolved')}
            >
              Resolved ({resolvedReports.length})
            </button>
            <button
              type="button"
              className={`pill pill-btn ${queueFilter === 'users' ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setQueueFilter('users')}
            >
              Students ({users.filter((u) => u.role === 'student').length})
            </button>
          </div>

          {queueFilter === 'users' ? (
            <div className="item-list">
              {users
                .filter((u) => u.role === 'student')
                .map((u) => (
                  <div key={u.id} className="list-row">
                    <div className="row-main">
                      <p className="row-title">{u.name}</p>
                      <p className="row-sub">
                        {u.email} · {u.major || 'Student'}
                      </p>
                    </div>
                    <span className={`pill ${u.is_active ? 'pill-success' : 'pill-danger'}`}>
                      {u.is_active ? 'Active' : 'Suspended'}
                    </span>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => handleToggleUser(u)}>
                      {u.is_active ? 'Suspend' : 'Reactivate'}
                    </button>
                  </div>
                ))}
            </div>
          ) : (
            <>
              <div className="data-table">
                <div className="table-header">
                  <span>REPORT</span>
                  <span>TYPE</span>
                  <span>DATE</span>
                  <span>STATUS</span>
                </div>
                {shownReports.length === 0 ? (
                  <p className="row-sub" style={{ padding: '14px 8px' }}>
                    No {queueFilter} reports in the moderation queue.
                  </p>
                ) : (
                  shownReports.map((r) => {
                    const isSel = selectedReport?.id === r.id;
                    const pillCls =
                      r.status === 'pending'
                        ? 'pill-danger'
                        : r.status === 'actioned'
                          ? 'pill-success'
                          : 'pill-neutral';
                    const pillText = r.status === 'pending' ? 'New' : r.status.charAt(0).toUpperCase() + r.status.slice(1);
                    return (
                      <div
                        key={r.id}
                        className={`table-row${isSel ? ' selected' : ''}`}
                        onClick={() => setSelectedReportId(r.id)}
                      >
                        <span className="table-row-title">
                          #R-{r.id} · {r.target_name || r.reason}
                        </span>
                        <span>{r.target_type === 'review' ? 'Review' : 'Account'}</span>
                        <span>{formatShortDate(r.created_at)}</span>
                        <span>
                          <span className={`pill ${pillCls}`}>{pillText}</span>
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {selectedReport && (
                <>
                  <div className="highlight-box">
                    <p className="highlight-title">
                      Selected report · #R-{selectedReport.id} ({selectedReport.target_type})
                    </p>
                    <p className="highlight-text">
                      <strong>Reason:</strong> {selectedReport.reason}
                      {selectedReport.review_comment ? ` · Review text: “${selectedReport.review_comment}”` : ''}
                    </p>
                  </div>

                  {selectedReport.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                      {selectedReport.target_type === 'review' && (
                        <button
                          type="button"
                          className="btn-secondary"
                          disabled={busy}
                          onClick={() => handleResolve('delete_review')}
                        >
                          Remove review
                        </button>
                      )}
                      {selectedReport.target_type === 'user' && (
                        <>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={busy}
                            onClick={() => handleResolve('suspend_account')}
                          >
                            Suspend account
                          </button>
                          <button
                            type="button"
                            className="btn-danger-outline"
                            disabled={busy}
                            onClick={() => handleResolve('delete_account')}
                          >
                            Delete account
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy}
                        onClick={() => handleResolve('dismiss')}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Skill categories</h2>
            <p className="panel-subtitle">Manage the categories students use to discover skills.</p>
          </div>

          <div className="item-list">
            {categoryGroups.map((cat) => (
              <div
                key={cat.name}
                className={`list-row list-row-clickable${selectedCategory === cat.name ? ' list-row-active' : ''}`}
                onClick={() => setSelectedCategory(cat.name)}
              >
                <div className="row-main">
                  <p className="row-title">{cat.name}</p>
                  <p className="row-sub">{cat.items.length} listed skills</p>
                </div>
              </div>
            ))}
          </div>

          {activeCategoryObj && (
            <div className="pill-row">
              {activeCategoryObj.items.map((sk) => (
                <span key={sk.id} className="pill pill-purple">
                  {sk.name}
                </span>
              ))}
            </div>
          )}

          <div>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setNewSkillCategory(selectedCategory || '');
                setShowAddSkillModal(true);
              }}
            >
              + Add category
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={!selectedCategory}
              onClick={() => {
                setRenameTarget(selectedCategory || '');
                setShowRenameCatModal(true);
              }}
            >
              Rename
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={!selectedCategory || busy}
              onClick={handleDeleteCategory}
            >
              Delete
            </button>
          </div>
        </div>
      </div>

      {showAddSkillModal && (
        <Modal
          title="Add skill / category"
          subtitle="Create a new skill under an existing or new category."
          onClose={() => setShowAddSkillModal(false)}
        >
          <form className="form-stack" onSubmit={handleAddSkill}>
            <div className="form-group">
              <label className="form-label">Category name</label>
              <input
                className="input-field"
                value={newSkillCategory}
                onChange={(e) => setNewSkillCategory(e.target.value)}
                placeholder="e.g. Cloud & DevOps"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Skill name</label>
              <input
                className="input-field"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                placeholder="e.g. Docker"
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowAddSkillModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Adding...' : 'Add to catalog'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showRenameCatModal && (
        <Modal
          title={`Rename category "${selectedCategory}"`}
          subtitle="Updates all skills belonging to this category."
          onClose={() => setShowRenameCatModal(false)}
        >
          <form className="form-stack" onSubmit={handleRenameCategory}>
            <div className="form-group">
              <label className="form-label">New category name</label>
              <input
                className="input-field"
                value={renameTarget}
                onChange={(e) => setRenameTarget(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowRenameCatModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Renaming...' : 'Rename'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
