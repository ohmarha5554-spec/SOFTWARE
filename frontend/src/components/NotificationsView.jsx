import React, { useMemo, useState } from 'react';
import HeroBanner from './HeroBanner';
import { api } from '../api';

function formatNotifStamp(iso) {
  if (!iso) return 'Now';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return 'Now';
  const today = new Date().toISOString().slice(0, 10);
  if (d.toISOString().slice(0, 10) === today) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function NotificationsView({ user, notificationsData, onNavigate, onRefresh, notify }) {
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unread'

  const items = notificationsData?.items || [];
  const shown = useMemo(
    () => (filterMode === 'unread' ? items.filter((i) => !i.is_read) : items),
    [items, filterMode]
  );

  async function handleMarkAllRead() {
    try {
      await api.markAllNotificationsRead();
      await onRefresh();
      notify('All notifications marked as read');
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleNotificationClick(item) {
    try {
      if (!item.is_read) {
        await api.markNotificationRead(item.id);
        await onRefresh();
      }
      if (item.link_tab) {
        onNavigate(item.link_tab);
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const unreadCount = notificationsData?.unread_count || 0;
  const sessionUnread = notificationsData?.unread_session_count || 0;
  const profileUnread = notificationsData?.unread_profile_count || 0;

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 08  /  08"
        title="Notification management"
        subtitle="Catch up on exchanges, messages, session updates and profile reminders."
        iconSrc="/assets/hero-bell.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Unread updates</p>
          <p className="metric-value">{unreadCount}</p>
          <p className="metric-caption">Across all notification types</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Session updates</p>
          <p className="metric-value">{sessionUnread}</p>
          <p className="metric-caption">Unread scheduling activity</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Profile reminders</p>
          <p className="metric-value">{profileUnread}</p>
          <p className="metric-caption">Unread profile review notice</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading">
            <h2 className="panel-title">Notification center</h2>
            <p className="panel-subtitle">All your exchange, message and session updates in one feed.</p>
          </div>

          <div className="panel-heading-row" style={{ alignItems: 'center' }}>
            <div className="pill-row">
              <button
                type="button"
                className={`pill pill-btn ${filterMode === 'all' ? 'pill-purple' : 'pill-neutral'}`}
                onClick={() => setFilterMode('all')}
              >
                All ({items.length})
              </button>
              <button
                type="button"
                className={`pill pill-btn ${filterMode === 'unread' ? 'pill-purple' : 'pill-neutral'}`}
                onClick={() => setFilterMode('unread')}
              >
                Unread · {unreadCount}
              </button>
            </div>
            <button
              type="button"
              className="btn-secondary"
              disabled={unreadCount === 0}
              onClick={handleMarkAllRead}
            >
              Mark all as read
            </button>
          </div>

          <div className="item-list">
            {shown.length === 0 ? (
              <p className="row-sub" style={{ padding: '12px 0' }}>
                You are all caught up! No notifications to show.
              </p>
            ) : (
              shown.map((item) => (
                <div
                  key={item.id}
                  className="list-row list-row-clickable"
                  onClick={() => handleNotificationClick(item)}
                >
                  <div className="date-chip">{formatNotifStamp(item.created_at)}</div>
                  <div className="row-main">
                    <p className="row-title">{item.title}</p>
                    <p className="row-sub">{item.body}</p>
                  </div>
                  <span className={`pill ${item.is_read ? 'pill-neutral' : 'pill-purple'}`}>
                    {item.is_read ? 'Read' : 'Unread'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Profile review reminder</h2>
            <p className="panel-subtitle">Keep your student profile accurate.</p>
          </div>

          <div>
            <span className={`pill ${profileUnread > 0 ? 'pill-warning' : 'pill-success'}`}>
              {profileUnread > 0 ? 'Needs review' : 'Up to date'}
            </span>
          </div>

          <div className="highlight-box">
            <p className="highlight-title">Check next week’s availability</p>
            <p className="highlight-text">
              Keep your listed skills and weekly time slots accurate for {user?.name} so matched students can schedule
              sessions smoothly.
            </p>
          </div>

          <div>
            <button type="button" className="btn-secondary" onClick={() => onNavigate('profile')}>
              Review profile →
            </button>
          </div>

          <div className="divider-line" />

          <div className="panel-heading">
            <p className="row-title">Quick links</p>
            <p className="row-sub">Pick up where you left off.</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' }}>
            <button type="button" className="btn-secondary" onClick={() => onNavigate('sessions')}>
              Open upcoming sessions →
            </button>
            <button type="button" className="btn-secondary" onClick={() => onNavigate('messages')}>
              Open messages →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
