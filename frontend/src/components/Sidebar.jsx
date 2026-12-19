import React from 'react';

const STUDENT_NAV = [
  { id: 'profile', label: 'Account & availability', icon: '/assets/nav-profile.svg', activeIcon: '/assets/nav-profile-active.svg' },
  { id: 'discover', label: 'Discover skills', icon: '/assets/nav-search.svg', activeIcon: '/assets/nav-search-active.svg' },
  { id: 'exchanges', label: 'Exchanges', icon: '/assets/nav-exchange.svg', activeIcon: '/assets/nav-exchange-active.svg' },
  { id: 'sessions', label: 'Sessions', icon: '/assets/nav-calendar.svg', activeIcon: '/assets/nav-calendar-active.svg' },
  { id: 'learning', label: 'Learning workspace', icon: '/assets/nav-learning.svg', activeIcon: '/assets/nav-learning-active.svg' },
  { id: 'messages', label: 'Messages & feedback', icon: '/assets/nav-message.svg', activeIcon: '/assets/nav-message-active.svg' },
  { id: 'notifications', label: 'Notifications', icon: '/assets/nav-bell.svg', activeIcon: '/assets/nav-bell-active.svg' },
];

export default function Sidebar({
  user,
  activeTab,
  onSelectTab,
  unreadNotifications = 0,
  unreadMessages = 0,
  onSwitchWorkspace,
  onLogout,
}) {
  const isAdminView = activeTab === 'admin';

  return (
    <aside className="sidebar" aria-label="Service navigation">
      <div className="sidebar-top">
        <div
          className="brand-row"
          onClick={() => onSelectTab(user?.role === 'admin' ? 'admin' : 'profile')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSelectTab(user?.role === 'admin' ? 'admin' : 'profile');
          }}
        >
          <div className="brand-mark-box">
            <img src="/assets/exchange-mark.svg" alt="" width={18} height={18} />
          </div>
          <div>
            <p className="brand-title">SkillExchange</p>
            <p className="brand-subtitle">STUDENT SKILL EXCHANGE</p>
          </div>
        </div>

        <div className="sidebar-divider" />

        {isAdminView ? (
          <div className="nav-section">
            <p className="nav-heading">ADMIN WORKSPACE</p>
            <button
              type="button"
              className="nav-item active"
              onClick={() => onSelectTab('admin')}
            >
              <img src="/assets/shield-active.svg" alt="" width={18} height={18} />
              <span className="nav-item-label">Administration</span>
              <img src="/assets/active-dot.svg" alt="" width={5} height={5} />
            </button>
          </div>
        ) : (
          <div className="nav-section">
            <p className="nav-heading">STUDENT WORKSPACE</p>
            {STUDENT_NAV.map((item) => {
              const isActive = activeTab === item.id;
              const badge =
                item.id === 'notifications' && unreadNotifications > 0
                  ? unreadNotifications
                  : item.id === 'messages' && unreadMessages > 0
                    ? unreadMessages
                    : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item${isActive ? ' active' : ''}`}
                  onClick={() => onSelectTab(item.id)}
                >
                  <img
                    src={isActive ? item.activeIcon : item.icon}
                    alt=""
                    width={18}
                    height={18}
                  />
                  <span className="nav-item-label">{item.label}</span>
                  {badge > 0 && <span className="nav-badge-count">{badge}</span>}
                  {isActive && <img src="/assets/active-dot.svg" alt="" width={5} height={5} />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="sidebar-bottom">
        <div className="sidebar-divider" />
        <button
          type="button"
          className="role-switch-btn"
          onClick={onSwitchWorkspace}
        >
          <img
            src={isAdminView ? '/assets/nav-profile-active.svg' : '/assets/shield-active.svg'}
            alt=""
            width={18}
            height={18}
          />
          <span className="role-switch-text">
            {isAdminView ? 'Switch to student view' : 'Switch to admin view'}
          </span>
          <img src="/assets/arrow-right.svg" alt="" width={15} height={15} />
        </button>

        <div className="sidebar-footer-meta">
          <span>CSE251 / LIVE API</span>
          <button type="button" className="sidebar-logout-link" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}
