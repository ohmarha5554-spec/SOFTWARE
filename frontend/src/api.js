const API_BASE = import.meta.env.VITE_API_URL || '';

export function getToken() {
  return localStorage.getItem('sx_token') || '';
}

export function setToken(token) {
  if (token) localStorage.setItem('sx_token', token);
  else localStorage.removeItem('sx_token');
}

export async function apiRequest(path, { method = 'GET', body, token = getToken() } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  // Auth
  emailStatus: () => apiRequest('/api/auth/email-status', { token: '' }),
  sendVerification: (payload) => apiRequest('/api/auth/send-verification', { method: 'POST', body: payload, token: '' }),
  forgotPassword: (payload) => apiRequest('/api/auth/forgot-password', { method: 'POST', body: payload, token: '' }),
  resetPasswordWithCode: (payload) => apiRequest('/api/auth/reset-password', { method: 'POST', body: payload, token: '' }),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload, token: '' }),
  register: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload, token: '' }),
  me: () => apiRequest('/api/auth/me'),
  updateMe: (payload) => apiRequest('/api/auth/me', { method: 'PUT', body: payload }),
  changePassword: (payload) => apiRequest('/api/auth/change-password', { method: 'POST', body: payload }),

  // Skills & Availability
  getSkills: (q = '', category = '') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    const qs = params.toString();
    return apiRequest(`/api/skills${qs ? `?${qs}` : ''}`);
  },
  getMySkills: () => apiRequest('/api/skills/mine'),
  addMySkill: (payload) => apiRequest('/api/skills/mine', { method: 'POST', body: payload }),
  removeMySkill: (id) => apiRequest(`/api/skills/mine/${id}`, { method: 'DELETE' }),
  getAvailability: () => apiRequest('/api/availability'),
  addAvailability: (payload) => apiRequest('/api/availability', { method: 'POST', body: payload }),
  updateAvailability: (id, payload) => apiRequest(`/api/availability/${id}`, { method: 'PATCH', body: payload }),
  deleteAvailability: (id) => apiRequest(`/api/availability/${id}`, { method: 'DELETE' }),

  // Users & Saved Partners
  getUsers: (q = '', skillId = '') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (skillId) params.set('skill_id', String(skillId));
    const qs = params.toString();
    return apiRequest(`/api/users${qs ? `?${qs}` : ''}`);
  },
  getUserProfile: (id) => apiRequest(`/api/users/${id}`),
  getSavedPartners: () => apiRequest('/api/users/saved'),
  savePartner: (partnerId) => apiRequest('/api/users/saved', { method: 'POST', body: { partner_id: partnerId } }),
  unsavePartner: (partnerId) => apiRequest(`/api/users/saved/${partnerId}`, { method: 'DELETE' }),

  // Matches
  getSuggestions: () => apiRequest('/api/matches/suggestions'),
  getMatches: (box = 'all') => apiRequest(`/api/matches?box=${encodeURIComponent(box)}`),
  createMatch: (payload) => apiRequest('/api/matches', { method: 'POST', body: payload }),
  updateMatchStatus: (id, status) => apiRequest(`/api/matches/${id}`, { method: 'PATCH', body: { status } }),
  updateMatchTerms: (id, payload) => apiRequest(`/api/matches/${id}/terms`, { method: 'PATCH', body: payload }),

  // Sessions
  getSessions: (status = '') => apiRequest(`/api/sessions${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  createSession: (payload) => apiRequest('/api/sessions', { method: 'POST', body: payload }),
  updateSession: (id, payload) => apiRequest(`/api/sessions/${id}`, { method: 'PATCH', body: payload }),

  // Learning
  getLearning: (matchId) => apiRequest(`/api/learning/${matchId}`),
  addGoal: (matchId, payload) => apiRequest(`/api/learning/${matchId}/goals`, { method: 'POST', body: payload }),
  updateGoal: (goalId, payload) => apiRequest(`/api/learning/goals/${goalId}`, { method: 'PATCH', body: payload }),
  deleteGoal: (goalId) => apiRequest(`/api/learning/goals/${goalId}`, { method: 'DELETE' }),
  addResource: (matchId, payload) => apiRequest(`/api/learning/${matchId}/resources`, { method: 'POST', body: payload }),
  deleteResource: (resourceId) => apiRequest(`/api/learning/resources/${resourceId}`, { method: 'DELETE' }),

  // Messages & Ratings & Reports
  getConversations: () => apiRequest('/api/messages/conversations'),
  getUnreadMessageCount: () => apiRequest('/api/messages/unread-count'),
  getMessages: (matchId) => apiRequest(`/api/messages/${matchId}`),
  sendMessage: (matchId, body) => apiRequest(`/api/messages/${matchId}`, { method: 'POST', body: { body } }),
  getUserRatings: (userId) => apiRequest(`/api/ratings/user/${userId}`),
  createRating: (payload) => apiRequest('/api/ratings', { method: 'POST', body: payload }),
  replyToRating: (ratingId, reply) => apiRequest(`/api/ratings/${ratingId}/reply`, { method: 'PATCH', body: { reply } }),
  submitReport: (payload) => apiRequest('/api/reports', { method: 'POST', body: payload }),
  getMyReports: () => apiRequest('/api/reports/mine'),

  // Notifications
  getNotifications: (unreadOnly = false) => apiRequest(`/api/notifications${unreadOnly ? '?unread=true' : ''}`),
  markAllNotificationsRead: () => apiRequest('/api/notifications/read-all', { method: 'PATCH', body: {} }),
  markNotificationRead: (id) => apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH', body: {} }),

  // Admin
  getAdminStats: () => apiRequest('/api/admin/stats'),
  getAdminUsers: () => apiRequest('/api/admin/users'),
  toggleAdminUser: (id, isActive) => apiRequest(`/api/admin/users/${id}`, { method: 'PATCH', body: { is_active: isActive } }),
  getAdminReports: (status = '') => apiRequest(`/api/admin/reports${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  resolveAdminReport: (id, payload) => apiRequest(`/api/admin/reports/${id}`, { method: 'PATCH', body: payload }),
  createSkill: (payload) => apiRequest('/api/skills', { method: 'POST', body: payload }),
  deleteSkill: (id) => apiRequest(`/api/skills/${id}`, { method: 'DELETE' }),
  renameSkillCategory: (payload) => apiRequest('/api/skills/categories/rename', { method: 'PATCH', body: payload }),
  deleteSkillCategory: (category) => apiRequest(`/api/skills/categories/${encodeURIComponent(category)}`, { method: 'DELETE' }),
};
