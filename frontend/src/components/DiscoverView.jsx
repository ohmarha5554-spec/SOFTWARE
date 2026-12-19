import React, { useMemo, useState } from 'react';
import HeroBanner from './HeroBanner';
import Modal from './Modal';
import { api } from '../api';

function summarizeAvailability(slots = []) {
  if (!slots.length) return 'Flexible schedule';
  const days = [...new Set(slots.map((s) => s.day_of_week.slice(0, 3)))].slice(0, 2).join(' / ');
  const modes = [...new Set(slots.map((s) => s.mode))];
  const modeLabel = modes.length > 1 ? 'Hybrid' : modes[0];
  return `${days} · ${modeLabel}`;
}

export default function DiscoverView({
  skillsCatalog,
  suggestions,
  directoryUsers,
  savedPartners,
  onNavigate,
  onRefresh,
  notify,
}) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [availabilityOnly, setAvailabilityOnly] = useState(false);
  const [formatFilter, setFormatFilter] = useState('Any');
  const [viewMode, setViewMode] = useState('suggestions'); // 'suggestions' | 'all'

  // Request modal
  const [requestTarget, setRequestTarget] = useState(null);
  const [requestSkillId, setRequestSkillId] = useState('');
  const [requestMessage, setRequestMessage] = useState('');
  const [requestTerms, setRequestTerms] = useState('4 sessions · 60 min each · Online');
  const [busy, setBusy] = useState(false);

  const categories = useMemo(() => {
    const cats = [...new Set(skillsCatalog.map((s) => s.category))];
    return ['All', ...cats];
  }, [skillsCatalog]);

  const savedIds = useMemo(() => new Set(savedPartners.map((s) => s.user_id)), [savedPartners]);

  const availableThisWeekCount = useMemo(
    () => suggestions.filter((s) => (s.availability || []).length > 0).length,
    [suggestions]
  );

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base =
      viewMode === 'suggestions'
        ? suggestions.map((s) => ({
            id: s.user_id,
            name: s.name,
            major: s.major,
            offeredNames: s.matching_skills,
            offeredItems: s.matching_skill_items || [],
            wantedNames: (s.wanted_skills || []).map((w) => w.name),
            availability: s.availability || [],
            matchLabel: `${s.match_score || (s.mutual ? 95 : 82)}% match`,
            mutual: s.mutual,
          }))
        : directoryUsers.map((u) => ({
            id: u.id,
            name: u.name,
            major: u.major,
            offeredNames: (u.offered_skills || []).map((sk) => sk.name),
            offeredItems: (u.offered_skills || []).map((sk) => ({
              id: sk.skill_id,
              name: sk.name,
              category: sk.category,
            })),
            wantedNames: (u.wanted_skills || []).map((sk) => sk.name),
            availability: u.availability || [],
            matchLabel: u.avg_rating ? `${u.avg_rating} ★` : 'Student',
            mutual: false,
          }));

    return base.filter((item) => {
      if (q) {
        const hay = `${item.name} ${item.major || ''} ${item.offeredNames.join(' ')} ${item.wantedNames.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'All') {
        const hasCat = item.offeredItems.some((sk) => sk.category === categoryFilter);
        if (!hasCat) return false;
      }
      if (availabilityOnly && item.availability.length === 0) return false;
      if (formatFilter !== 'Any') {
        const hasFmt = item.availability.some((a) => a.mode === formatFilter);
        if (!hasFmt) return false;
      }
      return true;
    });
  }, [viewMode, suggestions, directoryUsers, query, categoryFilter, availabilityOnly, formatFilter]);

  async function toggleSave(partnerId) {
    try {
      if (savedIds.has(partnerId)) {
        await api.unsavePartner(partnerId);
        notify('Removed from saved partners');
      } else {
        await api.savePartner(partnerId);
        notify('Partner saved to shortlist');
      }
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function openRequestModal(item) {
    setRequestTarget(item);
    setRequestSkillId(item.offeredItems[0] ? String(item.offeredItems[0].id) : '');
    setRequestMessage(`Hi ${item.name.split(' ')[0]}, I'd like to exchange skills with you!`);
    setRequestTerms('4 sessions · 60 min each · Online');
  }

  async function handleSendRequest(e) {
    e.preventDefault();
    if (!requestTarget || !requestSkillId) return;
    setBusy(true);
    try {
      await api.createMatch({
        provider_id: requestTarget.id,
        skill_id: Number(requestSkillId),
        message: requestMessage,
        terms: requestTerms,
        target_sessions: 4,
      });
      setRequestTarget(null);
      await onRefresh();
      notify(`Exchange request sent to ${requestTarget.name}`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 02  /  08"
        title="Skill matching & search"
        subtitle="Find students whose skills, availability and meeting preferences match yours."
        iconSrc="/assets/hero-search.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Suggested partners</p>
          <p className="metric-value">{suggestions.length}</p>
          <p className="metric-caption">Based on your skill interests</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Available this week</p>
          <p className="metric-value">{availableThisWeekCount}</p>
          <p className="metric-caption">Across your suggestions</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Saved partners</p>
          <p className="metric-value">{savedPartners.length}</p>
          <p className="metric-caption">On your shortlist</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading-row">
            <div className="panel-heading">
              <h2 className="panel-title">Suggested partners</h2>
              <p className="panel-subtitle">Find a partner who can teach what you want to learn.</p>
            </div>
            <div className="pill-row">
              <button
                type="button"
                className={`pill pill-btn ${viewMode === 'suggestions' ? 'pill-purple' : 'pill-neutral'}`}
                onClick={() => setViewMode('suggestions')}
              >
                Matches ({suggestions.length})
              </button>
              <button
                type="button"
                className={`pill pill-btn ${viewMode === 'all' ? 'pill-purple' : 'pill-neutral'}`}
                onClick={() => setViewMode('all')}
              >
                All students ({directoryUsers.length})
              </button>
            </div>
          </div>

          <div className="input-row">
            <input
              className="input-field"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by skill or name: e.g. Python, SQL, Design"
            />
            <button type="button" className="btn-primary" onClick={() => setQuery(query.trim())}>
              Search
            </button>
          </div>

          <div className="pill-row">
            <select
              className="pill pill-purple pill-btn"
              style={{ border: 'none', outline: 'none' }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All categories' : c}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`pill pill-btn ${availabilityOnly ? 'pill-purple' : 'pill-neutral'}`}
              onClick={() => setAvailabilityOnly((v) => !v)}
            >
              This week
            </button>
            <select
              className={`pill pill-btn ${formatFilter !== 'Any' ? 'pill-purple' : 'pill-neutral'}`}
              style={{ border: 'none', outline: 'none' }}
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              aria-label="Meeting format"
            >
              <option value="Any">Any meeting format</option>
              <option value="Online">Online</option>
              <option value="On campus">On campus</option>
              <option value="Hybrid">Hybrid</option>
            </select>
          </div>

          <div className="form-stack" style={{ gap: 8 }}>
            {filteredList.length === 0 ? (
              <div className="surface-card-sm">
                <p className="row-sub">
                  No matching students found. Try switching to “All students” or adding more skills to your learning list.
                </p>
              </div>
            ) : (
              filteredList.map((item) => {
                const isSaved = savedIds.has(item.id);
                return (
                  <div key={item.id} className="surface-card-sm">
                    <div className="row-main">
                      <p className="row-title">{item.name}</p>
                      <p className="row-sub">
                        Teaches {item.offeredNames.join(', ') || 'No skills listed'} · Wants{' '}
                        {item.wantedNames.slice(0, 2).join(', ') || 'Open to explore'} •{' '}
                        {summarizeAvailability(item.availability)}
                      </p>
                    </div>
                    <span className="pill pill-success">{item.matchLabel}</span>
                    <button
                      type="button"
                      className={isSaved ? 'pill pill-purple pill-btn' : 'btn-secondary btn-sm'}
                      onClick={() => toggleSave(item.id)}
                    >
                      {isSaved ? 'Saved' : 'Save'}
                    </button>
                    {item.offeredItems.length > 0 && (
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        onClick={() => openRequestModal(item)}
                      >
                        Request
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div>
            <button type="button" className="btn-secondary" onClick={() => onNavigate('exchanges')}>
              See exchange requests →
            </button>
          </div>
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Saved partners</h2>
            <p className="panel-subtitle">Keep a shortlist to revisit before requesting an exchange.</p>
          </div>

          <div className="item-list">
            {savedPartners.length === 0 ? (
              <p className="row-sub" style={{ padding: '10px 0' }}>
                Click “Save” on any partner to keep them in your shortlist.
              </p>
            ) : (
              savedPartners.map((sp) => {
                const mainSkill = sp.offered_skills?.[0]?.name || 'Skill partner';
                const mode = sp.availability?.[0]?.mode || 'Online';
                return (
                  <div key={sp.user_id} className="list-row">
                    <div className="row-main">
                      <p className="row-title">{sp.name}</p>
                      <p className="row-sub">
                        {mainSkill} · {mode}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="pill pill-purple pill-btn"
                      onClick={() => toggleSave(sp.user_id)}
                      title="Remove from shortlist"
                    >
                      Saved ×
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="highlight-box">
            <p className="highlight-title">How matching works</p>
            <p className="highlight-text">
              Match suggestions compare the skills you offer and want, plus your availability and meeting preferences.
            </p>
          </div>
        </div>
      </div>

      {requestTarget && (
        <Modal
          title={`Request exchange with ${requestTarget.name}`}
          subtitle="Select the skill you want to learn and send an initial agreement proposal."
          onClose={() => setRequestTarget(null)}
        >
          <form className="form-stack" onSubmit={handleSendRequest}>
            <div className="form-group">
              <label className="form-label">Skill to learn</label>
              <select
                className="select-field"
                value={requestSkillId}
                onChange={(e) => setRequestSkillId(e.target.value)}
                required
              >
                {requestTarget.offeredItems.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.name} ({sk.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Introductory message</label>
              <textarea
                className="textarea-field"
                rows={3}
                value={requestMessage}
                onChange={(e) => setRequestMessage(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Proposed terms</label>
              <input
                className="input-field"
                value={requestTerms}
                onChange={(e) => setRequestTerms(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setRequestTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Sending...' : 'Send request'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
