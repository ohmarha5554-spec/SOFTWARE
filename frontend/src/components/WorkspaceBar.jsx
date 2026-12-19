import React from 'react';

export default function WorkspaceBar({
  user,
  sectionLabel,
  pageLabel,
  isAdminView,
  unreadNotifications = 0,
  onOpenNotifications,
  onOpenAccountSwitch,
  onLogout,
}) {
  return (
    <header className="workspace-bar">
      <div className="breadcrumb">
        <span className="breadcrumb-root">{sectionLabel}</span>
        <span className="breadcrumb-sep">/</span>
        <span className="breadcrumb-current">{pageLabel}</span>
      </div>

      <div className="topbar-right">
        <span className="topbar-user-name">{user?.name}</span>
        <button
          type="button"
          className="pill pill-purple pill-btn"
          onClick={onOpenAccountSwitch}
          title="Switch demo account or user role"
        >
          {isAdminView ? 'Admin view' : 'Student view'}
        </button>
        {!isAdminView && (
          <button
            type="button"
            className="topbar-notif-btn"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
          >
            <img src="/assets/bell-topbar.svg" alt="" width={16} height={16} />
            <span>{unreadNotifications}</span>
          </button>
        )}
        <button type="button" className="topbar-signout-btn" onClick={onLogout}>
          Sign out
        </button>
      </div>
    </header>
  );
}
