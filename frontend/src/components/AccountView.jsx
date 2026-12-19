import React, { useState } from 'react';
import HeroBanner from './HeroBanner';
import Modal from './Modal';
import { api } from '../api';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function formatDateLabel(iso) {
  if (!iso) return 'Recently';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AccountView({
  user,
  skillsCatalog,
  mySkills,
  availability,
  onUserUpdated,
  onRefresh,
  notify,
}) {
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showAddSkill, setShowAddSkill] = useState(null); // 'offer' | 'want' | null
  const [showAddSlot, setShowAddSlot] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // Edit profile state
  const [name, setName] = useState(user?.name || '');
  const [major, setMajor] = useState(user?.major || '');
  const [bio, setBio] = useState(user?.bio || '');

  // Add skill state
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [skillLevel, setSkillLevel] = useState('intermediate');

  // Add slot state
  const [slotDay, setSlotDay] = useState('Monday');
  const [slotStart, setSlotStart] = useState('10:00');
  const [slotEnd, setSlotEnd] = useState('11:00');
  const [slotMode, setSlotMode] = useState('Online');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const offered = mySkills.filter((s) => s.type === 'offer');
  const wanted = mySkills.filter((s) => s.type === 'want');

  const availableSkillsForType = (type) => {
    const takenIds = new Set(mySkills.filter((s) => s.type === type).map((s) => s.skill_id));
    return skillsCatalog.filter((s) => !takenIds.has(s.id));
  };

  function openEditModal() {
    setName(user?.name || '');
    setMajor(user?.major || '');
    setBio(user?.bio || '');
    setShowEditProfile(true);
  }

  function openSkillModal(type) {
    const choices = availableSkillsForType(type);
    setSelectedSkillId(choices[0] ? String(choices[0].id) : '');
    setSkillLevel('intermediate');
    setShowAddSkill(type);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await api.updateMe({ name, major, bio });
      onUserUpdated(updated);
      setShowEditProfile(false);
      notify('Profile updated');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSkill(e) {
    e.preventDefault();
    if (!selectedSkillId || !showAddSkill) return;
    setBusy(true);
    try {
      await api.addMySkill({ skill_id: Number(selectedSkillId), type: showAddSkill, level: skillLevel });
      setShowAddSkill(null);
      await onRefresh();
      notify(showAddSkill === 'offer' ? 'Teaching skill added' : 'Learning goal skill added');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveSkill(userSkillId) {
    try {
      await api.removeMySkill(userSkillId);
      await onRefresh();
      notify('Skill removed');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleAddSlot(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.addAvailability({
        day_of_week: slotDay,
        start_time: slotStart,
        end_time: slotEnd,
        mode: slotMode,
      });
      setShowAddSlot(false);
      await onRefresh();
      notify('Weekly time slot added');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSlotStatus(slot) {
    const next = slot.status === 'Open' ? 'Booked' : 'Open';
    try {
      await api.updateAvailability(slot.id, { status: next });
      await onRefresh();
      notify(`Slot marked ${next}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteSlot(id) {
    try {
      await api.deleteAvailability(id);
      await onRefresh();
      notify('Time slot removed');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword });
      setShowPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 01  /  08"
        title="Account & availability"
        subtitle="Manage your profile, skills and weekly availability in one place."
        iconSrc="/assets/hero-profile.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Skills offered</p>
          <p className="metric-value">{offered.length}</p>
          <p className="metric-caption">Available to teach</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Skills to learn</p>
          <p className="metric-value">{wanted.length}</p>
          <p className="metric-caption">Visible to potential partners</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Weekly slots</p>
          <p className="metric-value">{availability.length}</p>
          <p className="metric-caption">Listed on your profile</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading">
            <h2 className="panel-title">Profile &amp; skills</h2>
            <p className="panel-subtitle">What other students see when they find you.</p>
          </div>

          <div className="surface-card">
            <div className="row-main">
              <p className="row-title">{user?.name}</p>
              <p className="row-sub">
                {user?.major || 'Alamein International University'}
                {user?.bio ? ` · ${user.bio}` : ''}
              </p>
            </div>
            <button type="button" className="btn-secondary" onClick={openEditModal}>
              Edit profile
            </button>
          </div>

          <div className="panel-heading-row" style={{ alignItems: 'center' }}>
            <p className="section-micro-label">I CAN TEACH</p>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => openSkillModal('offer')}
              disabled={availableSkillsForType('offer').length === 0}
            >
              + Add skill
            </button>
          </div>
          <div className="pill-row">
            {offered.length === 0 ? (
              <span className="row-sub">No offered skills yet. Add skills you can teach.</span>
            ) : (
              offered.map((s) => (
                <span key={s.id} className="pill pill-purple">
                  {s.name}
                  <button
                    type="button"
                    className="pill-remove"
                    title={`Remove ${s.name}`}
                    onClick={() => handleRemoveSkill(s.id)}
                  >
                    ×
                  </button>
                </span>
              ))
            )}
          </div>

          <div className="panel-heading-row" style={{ alignItems: 'center' }}>
            <p className="section-micro-label">I WANT TO LEARN</p>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => openSkillModal('want')}
              disabled={availableSkillsForType('want').length === 0}
            >
              + Add skill
            </button>
          </div>
          <div className="pill-row">
            {wanted.length === 0 ? (
              <span className="row-sub">No learning interests added yet.</span>
            ) : (
              wanted.map((s) => (
                <span key={s.id} className="pill pill-purple">
                  {s.name}
                  <button
                    type="button"
                    className="pill-remove"
                    title={`Remove ${s.name}`}
                    onClick={() => handleRemoveSkill(s.id)}
                  >
                    ×
                  </button>
                </span>
              ))
            )}
          </div>

          <div className="divider-line" />

          <div className="item-list">
            <div className="list-row">
              <div className="row-main">
                <p className="row-title">Profile freshness</p>
                <p className="row-sub">Last updated {formatDateLabel(user?.updated_at || user?.created_at)}</p>
              </div>
              <span className="pill pill-success">Up to date</span>
            </div>
            <div className="list-row">
              <div className="row-main">
                <p className="row-title">Account recovery</p>
                <p className="row-sub">Update your password while signed in to keep your account secure.</p>
              </div>
            </div>
          </div>

          <div>
            <button type="button" className="btn-secondary" onClick={() => setShowPasswordModal(true)}>
              Reset password
            </button>
          </div>
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Weekly availability</h2>
            <p className="panel-subtitle">Recurring slots visible to potential partners.</p>
          </div>

          <div className="item-list">
            {availability.length === 0 ? (
              <p className="row-sub" style={{ padding: '12px 0' }}>
                No weekly slots added yet.
              </p>
            ) : (
              availability.map((slot) => (
                <div key={slot.id} className="list-row">
                  <div className="row-main">
                    <p className="row-title">{slot.day_of_week}</p>
                    <p className="row-sub">
                      {slot.start_time}–{slot.end_time} · {slot.mode}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className={`pill pill-btn ${slot.status === 'Open' ? 'pill-success' : 'pill-neutral'}`}
                      onClick={() => handleToggleSlotStatus(slot)}
                      title="Click to toggle Open/Booked"
                    >
                      {slot.status}
                    </button>
                    <button
                      type="button"
                      className="pill-remove"
                      style={{ color: '#655f79', fontSize: 15 }}
                      onClick={() => handleDeleteSlot(slot.id)}
                      title="Delete slot"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div>
            <button type="button" className="btn-primary" onClick={() => setShowAddSlot(true)}>
              + Add time slot
            </button>
          </div>
        </div>
      </div>

      {showEditProfile && (
        <Modal
          title="Edit profile"
          subtitle="Update your name, academic program, and short bio."
          onClose={() => setShowEditProfile(false)}
        >
          <form className="form-stack" onSubmit={handleSaveProfile}>
            <div className="form-group">
              <label className="form-label">Full name</label>
              <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Major / University</label>
              <input className="input-field" value={major} onChange={(e) => setMajor(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Bio</label>
              <textarea className="textarea-field" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowEditProfile(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showAddSkill && (
        <Modal
          title={showAddSkill === 'offer' ? 'Add teaching skill' : 'Add skill to learn'}
          subtitle="Choose a skill from the platform catalog."
          onClose={() => setShowAddSkill(null)}
        >
          <form className="form-stack" onSubmit={handleAddSkill}>
            <div className="form-group">
              <label className="form-label">Skill</label>
              <select
                className="select-field"
                value={selectedSkillId}
                onChange={(e) => setSelectedSkillId(e.target.value)}
                required
              >
                {availableSkillsForType(showAddSkill).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Proficiency level</label>
              <select className="select-field" value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)}>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowAddSkill(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Adding...' : 'Add skill'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showAddSlot && (
        <Modal
          title="Add weekly time slot"
          subtitle="Share recurring times when you are available for sessions."
          onClose={() => setShowAddSlot(false)}
        >
          <form className="form-stack" onSubmit={handleAddSlot}>
            <div className="form-group">
              <label className="form-label">Day of week</label>
              <select className="select-field" value={slotDay} onChange={(e) => setSlotDay(e.target.value)}>
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-grid-2">
              <div className="form-group">
                <label className="form-label">Start time</label>
                <input
                  type="time"
                  className="input-field"
                  value={slotStart}
                  onChange={(e) => setSlotStart(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">End time</label>
                <input
                  type="time"
                  className="input-field"
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Meeting mode</label>
              <select className="select-field" value={slotMode} onChange={(e) => setSlotMode(e.target.value)}>
                <option value="Online">Online</option>
                <option value="On campus">On campus</option>
                <option value="Hybrid">Hybrid</option>
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowAddSlot(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Saving...' : 'Add slot'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showPasswordModal && (
        <Modal
          title="Reset password"
          subtitle="Enter your current password and choose a new password."
          onClose={() => setShowPasswordModal(false)}
        >
          <form className="form-stack" onSubmit={handleChangePassword}>
            <div className="form-group">
              <label className="form-label">Current password</label>
              <input
                type="password"
                className="input-field"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">New password</label>
              <input
                type="password"
                className="input-field"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowPasswordModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Updating...' : 'Update password'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
