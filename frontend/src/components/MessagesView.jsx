import React, { useEffect, useMemo, useState } from 'react';
import HeroBanner from './HeroBanner';
import Modal from './Modal';
import { api } from '../api';

function formatClock(iso) {
  if (!iso) return '';
  const d = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export default function MessagesView({
  user,
  conversations,
  sessions,
  ratingsData,
  onNavigate,
  onRefresh,
  notify,
}) {
  const [selectedMatchId, setSelectedMatchId] = useState(conversations[0]?.match_id || null);
  const [threadMessages, setThreadMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  // Review / Reply / Report modals
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewSessionId, setReviewSessionId] = useState('');
  const [reviewScore, setReviewScore] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState('');

  const [reportTarget, setReportTarget] = useState(null); // { target_type, target_id, label }
  const [reportReason, setReportReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (conversations.length && !conversations.some((c) => c.match_id === selectedMatchId)) {
      setSelectedMatchId(conversations[0].match_id);
    }
  }, [conversations, selectedMatchId]);

  const activeConvo = conversations.find((c) => c.match_id === selectedMatchId) || conversations[0] || null;
  const completedSessions = useMemo(() => sessions.filter((s) => s.status === 'completed'), [sessions]);

  async function loadThread(matchId) {
    if (!matchId) {
      setThreadMessages([]);
      return;
    }
    try {
      const msgs = await api.getMessages(matchId);
      setThreadMessages(msgs);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    if (selectedMatchId) {
      loadThread(selectedMatchId).then(() => onRefresh());
    }
  }, [selectedMatchId]);

  async function handleSend(e) {
    e.preventDefault();
    if (!selectedMatchId || !draft.trim()) return;
    setSending(true);
    try {
      const sent = await api.sendMessage(selectedMatchId, draft.trim());
      setThreadMessages((prev) => [...prev, sent]);
      setDraft('');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSending(false);
    }
  }

  function openReviewModal() {
    setReviewSessionId(completedSessions[0] ? String(completedSessions[0].id) : '');
    setReviewScore(5);
    setReviewComment('');
    setShowReviewModal(true);
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (!reviewSessionId) return;
    setBusy(true);
    try {
      await api.createRating({
        session_id: Number(reviewSessionId),
        score: Number(reviewScore),
        comment: reviewComment,
      });
      setShowReviewModal(false);
      await onRefresh();
      notify('Rating and review submitted');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveReply(e) {
    e.preventDefault();
    if (!replyTarget) return;
    setBusy(true);
    try {
      await api.replyToRating(replyTarget.id, replyText);
      setReplyTarget(null);
      setReplyText('');
      await onRefresh();
      notify('Reply posted');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitReport(e) {
    e.preventDefault();
    if (!reportTarget) return;
    setBusy(true);
    try {
      await api.submitReport({
        target_type: reportTarget.target_type,
        target_id: reportTarget.target_id,
        reason: reportReason,
      });
      setReportTarget(null);
      setReportReason('');
      notify('Report submitted for admin review');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const totalUnread = conversations.reduce((sum, c) => sum + (c.unread_count || 0), 0);
  const reviews = ratingsData?.reviews || [];
  const latestReview = reviews[0] || null;
  const averageLabel = ratingsData?.average ? `${ratingsData.average} / 5` : 'No ratings';

  return (
    <div className="service-overview">
      <HeroBanner
        serviceCode="SERVICE 06  /  08"
        title="Feedback & communication"
        subtitle="Coordinate with matched partners and share feedback after your sessions."
        iconSrc="/assets/hero-message.svg"
      />

      <div className="metrics-row">
        <div className="metric-card">
          <p className="metric-label">Unread messages</p>
          <p className="metric-value">{totalUnread}</p>
          <p className="metric-caption">From matched partners</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Reviews received</p>
          <p className="metric-value">{ratingsData?.count || 0}</p>
          <p className="metric-caption">Visible on your profile</p>
        </div>
        <div className="metric-card">
          <p className="metric-label">Average rating</p>
          <p className="metric-value">{averageLabel}</p>
          <p className="metric-caption">From completed sessions</p>
        </div>
      </div>

      <div className="panels-grid">
        <div className="panel-main">
          <div className="panel-heading">
            <h2 className="panel-title">Messages</h2>
            <p className="panel-subtitle">Private conversations with your matched partners.</p>
          </div>

          <div className="chat-split">
            <div className="inbox-pane">
              <p className="section-micro-label">INBOX</p>
              {conversations.length === 0 ? (
                <p className="row-sub">No accepted exchanges yet.</p>
              ) : (
                conversations.map((c) => {
                  const isActive = activeConvo?.match_id === c.match_id;
                  return (
                    <button
                      key={c.match_id}
                      type="button"
                      className={`inbox-card${isActive ? ' active' : ''}`}
                      onClick={() => setSelectedMatchId(c.match_id)}
                    >
                      <span className="inbox-card-name">{c.partner_name}</span>
                      <span className="inbox-card-meta">
                        {c.unread_count > 0
                          ? `${c.unread_count} unread · ${c.skill}`
                          : `${formatClock(c.last_message_at) || 'Ready'} · ${c.skill}`}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="thread-pane">
              {activeConvo ? (
                <>
                  <div className="panel-heading-row" style={{ alignItems: 'center' }}>
                    <div className="row-main">
                      <p className="row-title">{activeConvo.partner_name}</p>
                      <p className="row-sub">Matched partner · {activeConvo.skill}</p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() =>
                        setReportTarget({
                          target_type: 'user',
                          target_id: activeConvo.partner_id,
                          label: activeConvo.partner_name,
                        })
                      }
                    >
                      Report user
                    </button>
                  </div>

                  <div className="divider-line" />
                  <p className="section-micro-label">CONVERSATION</p>

                  <div className="thread-messages">
                    {threadMessages.length === 0 ? (
                      <p className="row-sub">No messages yet. Say hello to coordinate your next session!</p>
                    ) : (
                      threadMessages.map((msg) => {
                        const isMine = msg.sender_id === user.id;
                        return (
                          <div key={msg.id} className={`msg-bubble ${isMine ? 'sent' : 'received'}`}>
                            <p className="msg-text">{msg.body}</p>
                            <p className="msg-time">
                              {msg.sender_name} · {formatClock(msg.created_at)}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form className="input-row" onSubmit={handleSend}>
                    <input
                      className="input-field"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write a message..."
                    />
                    <button type="submit" className="btn-primary" disabled={sending || !draft.trim()}>
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <p className="row-sub">Accept an exchange request to start messaging your partner.</p>
              )}
            </div>
          </div>

          <div>
            <button type="button" className="btn-secondary" onClick={() => onNavigate('sessions')}>
              See upcoming sessions →
            </button>
          </div>
        </div>

        <div className="panel-side">
          <div className="panel-heading">
            <h2 className="panel-title">Ratings &amp; reviews</h2>
            <p className="panel-subtitle">Feedback from completed learning sessions.</p>
          </div>

          <div>
            <span className="pill pill-success">
              {ratingsData?.average ? `${ratingsData.average} / 5 average` : 'No reviews yet'}
            </span>
          </div>

          {latestReview ? (
            <>
              <div className="highlight-box">
                <p className="highlight-title">
                  {latestReview.score} / 5 · {latestReview.rater_name}
                </p>
                <p className="highlight-text">
                  {latestReview.comment ? `“${latestReview.comment}”` : 'Submitted a session rating.'}
                </p>
                {latestReview.reply && (
                  <p className="row-sub" style={{ marginTop: 4 }}>
                    <strong>Your reply:</strong> {latestReview.reply}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setReplyTarget(latestReview);
                    setReplyText(latestReview.reply || '');
                  }}
                >
                  {latestReview.reply ? 'Edit reply' : 'Reply to review'}
                </button>
                <button
                  type="button"
                  className="btn-danger-outline"
                  onClick={() =>
                    setReportTarget({
                      target_type: 'review',
                      target_id: latestReview.id,
                      label: `review by ${latestReview.rater_name}`,
                    })
                  }
                >
                  Report review
                </button>
              </div>
            </>
          ) : (
            <p className="row-sub">Complete a session with a partner to receive ratings and reviews.</p>
          )}

          <div className="divider-line" />

          <div className="row-main">
            <p className="row-title">Leave a rating and review</p>
            <p className="row-sub">You can review a partner once per completed session.</p>
          </div>

          <div>
            <button
              type="button"
              className="btn-primary"
              onClick={openReviewModal}
              disabled={completedSessions.length === 0}
              title={completedSessions.length === 0 ? 'Complete a session first' : undefined}
            >
              Write a review
            </button>
          </div>
        </div>
      </div>

      {showReviewModal && (
        <Modal
          title="Write a session review"
          subtitle="Rate a completed session from 1 to 5 stars."
          onClose={() => setShowReviewModal(false)}
        >
          <form className="form-stack" onSubmit={handleSubmitReview}>
            <div className="form-group">
              <label className="form-label">Completed session</label>
              <select
                className="select-field"
                value={reviewSessionId}
                onChange={(e) => setReviewSessionId(e.target.value)}
                required
              >
                {completedSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.skill} with {s.requester_id === user.id ? s.provider_name : s.requester_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Rating score (1–5)</label>
              <select
                className="select-field"
                value={reviewScore}
                onChange={(e) => setReviewScore(e.target.value)}
              >
                <option value={5}>5 — Excellent</option>
                <option value={4}>4 — Good</option>
                <option value={3}>3 — Average</option>
                <option value={2}>2 — Fair</option>
                <option value={1}>1 — Poor</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Comment</label>
              <textarea
                className="textarea-field"
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share helpful feedback about the session..."
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setShowReviewModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Submitting...' : 'Submit review'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {replyTarget && (
        <Modal
          title="Reply to review"
          subtitle={`Respond to ${replyTarget.rater_name}'s feedback.`}
          onClose={() => setReplyTarget(null)}
        >
          <form className="form-stack" onSubmit={handleSaveReply}>
            <div className="form-group">
              <label className="form-label">Your reply</label>
              <textarea
                className="textarea-field"
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setReplyTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Posting...' : 'Post reply'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {reportTarget && (
        <Modal
          title={`Report ${reportTarget.label}`}
          subtitle="Reports are sent to platform administrators for moderation."
          onClose={() => setReportTarget(null)}
        >
          <form className="form-stack" onSubmit={handleSubmitReport}>
            <div className="form-group">
              <label className="form-label">Reason (required)</label>
              <textarea
                className="textarea-field"
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Describe the policy or conduct issue..."
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-secondary" onClick={() => setReportTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Submitting...' : 'Submit report'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
