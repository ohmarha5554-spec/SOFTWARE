import React, { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import Sidebar from './components/Sidebar';
import WorkspaceBar from './components/WorkspaceBar';
import AuthScreen from './components/AuthScreen';
import Modal from './components/Modal';
import AccountView from './components/AccountView';
import DiscoverView from './components/DiscoverView';
import ExchangesView from './components/ExchangesView';
import SessionsView from './components/SessionsView';
import LearningView from './components/LearningView';
import MessagesView from './components/MessagesView';
import AdminView from './components/AdminView';
import NotificationsView from './components/NotificationsView';

const PAGE_LABELS = {
  profile: 'Account & availability',
  discover: 'Discover skills',
  exchanges: 'Exchanges',
  sessions: 'Sessions',
  learning: 'Learning workspace',
  messages: 'Messages & feedback',
  notifications: 'Notifications',
  admin: 'Overview',
};

const QUICK_SWITCH_ACCOUNTS = [
  { label: 'Omar Hany Adel', role: 'student', email: 'omar@aiu.edu.eg' },
  { label: 'Shahd Emad', role: 'student', email: 'shahd@aiu.edu.eg' },
  { label: 'Ali Mohamed', role: 'student', email: 'ali@aiu.edu.eg' },
  { label: 'Admin', role: 'admin', email: 'admin@aiu.edu.eg' },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState('profile');
  const [toast, setToast] = useState(null);
  const [showSwitchModal, setShowSwitchModal] = useState(false);

  // Student live data state
  const [skillsCatalog, setSkillsCatalog] = useState([]);
  const [mySkills, setMySkills] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [savedPartners, setSavedPartners] = useState([]);
  const [matches, setMatches] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [ratingsData, setRatingsData] = useState({ count: 0, average: null, reviews: [] });
  const [notificationsData, setNotificationsData] = useState({ unread_count: 0, items: [] });

  const notify = useCallback((text, type = 'info') => {
    setToast({ text, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const loadStudentData = useCallback(async (currentUser) => {
    if (!currentUser || currentUser.role !== 'student') return;
    const [
      catalog,
      mine,
      avail,
      sug,
      dir,
      saved,
      matchList,
      sessionList,
      convos,
      ratings,
      notifs,
    ] = await Promise.all([
      api.getSkills(),
      api.getMySkills(),
      api.getAvailability(),
      api.getSuggestions(),
      api.getUsers(),
      api.getSavedPartners(),
      api.getMatches('all'),
      api.getSessions(),
      api.getConversations(),
      api.getUserRatings(currentUser.id),
      api.getNotifications(),
    ]);
    setSkillsCatalog(catalog);
    setMySkills(mine);
    setAvailability(avail);
    setSuggestions(sug);
    setDirectoryUsers(dir);
    setSavedPartners(saved);
    setMatches(matchList);
    setSessions(sessionList);
    setConversations(convos);
    setRatingsData(ratings);
    setNotificationsData(notifs);
  }, []);

  const refreshActiveUser = useCallback(async () => {
    if (!user) return;
    if (user.role === 'student') {
      await loadStudentData(user);
    }
  }, [user, loadStudentData]);

  useEffect(() => {
    async function init() {
      const token = getToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const me = await api.me();
        setUser(me);
        setActiveTab(me.role === 'admin' ? 'admin' : 'profile');
        if (me.role === 'student') {
          await loadStudentData(me);
        }
      } catch {
        setToken('');
      } finally {
        setBooting(false);
      }
    }
    init();
  }, [loadStudentData]);

  async function handleAuthenticated(token, authedUser) {
    setToken(token);
    setUser(authedUser);
    setActiveTab(authedUser.role === 'admin' ? 'admin' : 'profile');
    setShowSwitchModal(false);
    if (authedUser.role === 'student') {
      await loadStudentData(authedUser);
    }
    notify(`Signed in as ${authedUser.name}`);
  }

  function handleLogout() {
    setToken('');
    setUser(null);
    setActiveTab('profile');
  }

  async function handleQuickSwitch(email) {
    try {
      const res = await api.login({ email, password: '123456' });
      await handleAuthenticated(res.token, res.user);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleSwitchWorkspace() {
    const targetEmail = user?.role === 'admin' ? 'omar@aiu.edu.eg' : 'admin@aiu.edu.eg';
    try {
      const res = await api.login({ email: targetEmail, password: '123456' });
      await handleAuthenticated(res.token, res.user);
    } catch {
      setShowSwitchModal(true);
    }
  }

  if (booting) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#655f79', fontSize: 13 }}>
        Loading SkillExchange workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen onAuthenticated={handleAuthenticated} />
        {toast && <div className={`toast-banner ${toast.type === 'error' ? 'error' : ''}`}>{toast.text}</div>}
      </>
    );
  }

  const isAdminView = user.role === 'admin' || activeTab === 'admin';
  const unreadMessages = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
  const unreadNotifications = notificationsData?.unread_count || 0;

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        activeTab={isAdminView ? 'admin' : activeTab}
        onSelectTab={setActiveTab}
        unreadNotifications={unreadNotifications}
        unreadMessages={unreadMessages}
        onSwitchWorkspace={handleSwitchWorkspace}
        onLogout={handleLogout}
      />

      <main className="workspace-main">
        <WorkspaceBar
          user={user}
          sectionLabel={isAdminView ? 'Administration' : 'Student workspace'}
          pageLabel={PAGE_LABELS[isAdminView ? 'admin' : activeTab] || 'Overview'}
          isAdminView={isAdminView}
          unreadNotifications={unreadNotifications}
          onOpenNotifications={() => setActiveTab('notifications')}
          onOpenAccountSwitch={() => setShowSwitchModal(true)}
          onLogout={handleLogout}
        />

        {isAdminView ? (
          <AdminView notify={notify} />
        ) : activeTab === 'discover' ? (
          <DiscoverView
            skillsCatalog={skillsCatalog}
            suggestions={suggestions}
            directoryUsers={directoryUsers}
            savedPartners={savedPartners}
            onNavigate={setActiveTab}
            onRefresh={refreshActiveUser}
            notify={notify}
          />
        ) : activeTab === 'exchanges' ? (
          <ExchangesView
            user={user}
            matches={matches}
            onNavigate={setActiveTab}
            onRefresh={refreshActiveUser}
            notify={notify}
          />
        ) : activeTab === 'sessions' ? (
          <SessionsView
            user={user}
            matches={matches}
            sessions={sessions}
            onNavigate={setActiveTab}
            onRefresh={refreshActiveUser}
            notify={notify}
          />
        ) : activeTab === 'learning' ? (
          <LearningView
            user={user}
            matches={matches}
            sessions={sessions}
            mySkills={mySkills}
            notify={notify}
          />
        ) : activeTab === 'messages' ? (
          <MessagesView
            user={user}
            conversations={conversations}
            sessions={sessions}
            ratingsData={ratingsData}
            onNavigate={setActiveTab}
            onRefresh={refreshActiveUser}
            notify={notify}
          />
        ) : activeTab === 'notifications' ? (
          <NotificationsView
            user={user}
            notificationsData={notificationsData}
            onNavigate={setActiveTab}
            onRefresh={refreshActiveUser}
            notify={notify}
          />
        ) : (
          <AccountView
            user={user}
            skillsCatalog={skillsCatalog}
            mySkills={mySkills}
            availability={availability}
            onUserUpdated={setUser}
            onRefresh={refreshActiveUser}
            notify={notify}
          />
        )}
      </main>

      {showSwitchModal && (
        <Modal
          title="Switch user account"
          subtitle="Test student and administrator roles live against the database."
          onClose={() => setShowSwitchModal(false)}
        >
          <div className="demo-grid">
            {QUICK_SWITCH_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="demo-btn"
                onClick={() => handleQuickSwitch(acc.email)}
              >
                <span className="demo-btn-name">{acc.label}</span>
                <span className="demo-btn-role">{acc.role} · {acc.email}</span>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" className="btn-secondary" onClick={handleLogout}>
              Sign out to login page
            </button>
          </div>
        </Modal>
      )}

      {toast && <div className={`toast-banner ${toast.type === 'error' ? 'error' : ''}`}>{toast.text}</div>}
    </div>
  );
}
