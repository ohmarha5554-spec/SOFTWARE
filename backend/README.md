# Student Skill Exchange Platform – Backend (CSE251 Bonus)

Node.js + Express REST API with SQLite, JWT authentication, student/admin roles, moderation, messaging, and learning progress tracking.

## Run locally

```bash
npm install
cp .env.example .env
# Set JWT_SECRET to a random string of at least 24 characters
npm run seed
npm start                 # http://localhost:3000
npm test                  # end-to-end smoke tests using an in-memory database
```

Demo accounts (password `123456`): `admin@aiu.edu.eg`, `shahd@aiu.edu.eg`, `omar@aiu.edu.eg`, `ali@aiu.edu.eg`, `ahmed@aiu.edu.eg`, `moamen@aiu.edu.eg`, `mohannad@aiu.edu.eg`.

## Project structure

```text
src/app.js             Express app, route mounting, and production frontend static serving
src/db.js              SQLite schema (users, email_verifications, skills, availability, saved_partners, matches, sessions, ratings, reports, messages, learning, notifications)
src/lib/mailer.js      Gmail API (OAuth2) and Gmail SMTP (App Password) email delivery
src/lib/notify.js      In-app and Gmail notification helper
src/middleware/auth.js JWT authentication and role authorization
src/routes/            auth, users, skills, availability, matches, sessions, ratings, reports, messages, learning, notifications, admin
src/scripts/           test-gmail.js CLI check for Gmail credentials
src/seed.js            Demo accounts, skills, availability, exchanges, sessions, chat, learning, reports & notifications
tests/smoke.test.js    End-to-end tests for main flows and added features
```

## API overview

All protected endpoints require `Authorization: Bearer <token>`.

| Method & path | Access | Purpose |
|---|---|---|
| GET `/`, `/api/health` | Public | Serves built frontend (or JSON status) and API health check |
| GET `/api/auth/email-status` | Public | Check whether Gmail API / Gmail SMTP verification is active |
| POST `/api/auth/send-verification` | Public | Send 6-digit verification code to Gmail before registration |
| POST `/api/auth/register`, `/login` | Public | Register/login; returns token, user, and welcome email status |
| POST `/api/auth/forgot-password`, `/reset-password` | Public | Send 6-digit reset code to Gmail and update password |
| GET/PUT `/api/auth/me` | Signed-in user | View/update profile |
| POST `/api/auth/change-password` | Signed-in user | Change account password |
| GET `/api/users?q=&skill_id=` | Signed-in user | Browse active students and their skills/availability/ratings |
| GET `/api/users/saved`, POST, DELETE `/:partnerId` | Signed-in user | Manage saved partner shortlist |
| GET `/api/users/:id` | Signed-in user | View a student profile with offered/wanted skills, availability, and rating summary |
| GET `/api/skills?q=&category=` | Public | Browse skill catalog |
| POST/DELETE `/api/skills` | Admin | Manage skill catalog |
| PATCH `/api/skills/categories/rename`, DELETE `/:category` | Admin | Rename or delete skill categories |
| GET/POST/DELETE `/api/skills/mine` | Signed-in user | Manage offered/wanted skills |
| GET/POST/PATCH/DELETE `/api/availability` | Signed-in user | Manage weekly recurring availability slots |
| GET `/api/matches/suggestions` | Signed-in user | Matching students (one result per student, with `matching_skill_items`, `match_score`, `availability`) |
| POST `/api/matches` | Signed-in user | Send exchange request (with optional `terms` and `target_sessions`) |
| GET `/api/matches?box=sent\|received\|all` | Signed-in user | List requests with session counts |
| PATCH `/api/matches/:id`, `/:id/terms` | Participants | Accept/reject/cancel requests or update agreement terms |
| POST `/api/sessions` | Participants | Schedule a session for an accepted match; prevents overlapping bookings |
| GET/PATCH `/api/sessions` | Participants | List, reschedule, complete, or cancel sessions |
| POST `/api/ratings` | Session participant | Rate partner after a completed session |
| PATCH `/api/ratings/:id/reply` | Reviewed student | Reply to a received review |
| GET `/api/ratings/user/:id` | Signed-in user | View rating average and reviews (includes `id`, `rater_id`, `reply`) |
| POST `/api/reports` | Student | Report a student account or review; a reason is mandatory |
| GET `/api/reports/mine` | Student | View reports submitted by the current student |
| GET `/api/admin/reports?status=` | Admin | Review submitted reports |
| PATCH `/api/admin/reports/:id` | Admin | `dismiss`, `suspend_account`, `delete_account`, or `delete_review` |
| GET `/api/messages/conversations` | Signed-in user | List accepted-match conversations and unread counts |
| GET `/api/messages/unread-count` | Signed-in user | Total unread messages |
| GET/POST `/api/messages/:matchId` | Match participants | Read/send messages; opening a chat marks incoming messages as read |
| GET `/api/learning/:matchId` | Match participants | View learning goals, resources, and progress summary |
| POST `/api/learning/:matchId/goals` | Match participants | Add a learning goal |
| PATCH/DELETE `/api/learning/goals/:id` | Match participants | Update goal title/description/status/notes or delete goal |
| POST `/api/learning/:matchId/resources` | Match participants | Share an HTTP(S) learning resource |
| DELETE `/api/learning/resources/:id` | Match participants | Delete a shared learning resource |
| GET `/api/notifications`, PATCH `/read-all`, `/:id/read` | Signed-in user | List notifications and mark read |
| GET `/api/admin/stats`, `/users`, `/reports` | Admin | Dashboard, users, and moderation queue |
| PATCH `/api/admin/users/:id` | Admin | Enable/disable a student account |

## Moderation workflow (PM2)

1. A student submits `POST /api/reports` with `target_type`, `target_id`, and a non-empty `reason`.
2. Only an admin can list reports using `GET /api/admin/reports`.
3. The admin resolves a pending report using `PATCH /api/admin/reports/:id` and one of the four actions: `dismiss`, `suspend_account`, `delete_account`, or `delete_review`.
4. The report stores its status, reviewer, optional admin note, and review timestamp. A report can be resolved only once.

Example request body:

```json
{ "target_type": "user", "target_id": 3, "reason": "Repeated inappropriate messages" }
```

## Messaging and learning progress

Messaging is available only between the two participants of an accepted exchange. Chat history is ordered, unread counts are available, and opening a conversation marks incoming messages as read. Learning goals and shared resources are also restricted to accepted-exchange participants. Goal statuses are `not_started`, `in_progress`, and `completed`.

## Integration notes

- Frontend: built in `../frontend` using React + Vite and served automatically from `frontend/dist` when built (`npm run build` at repo root).
- Database: tables are created automatically when the API starts; existing SQLite databases gain the new tables and columns without deleting existing records.
- Deployment: configure `PORT`, `JWT_SECRET`, `DB_FILE`, and `CORS_ORIGIN`. Use a persistent disk/database in deployment; ephemeral hosts may erase local SQLite files on restart.

## Important implementation notes

- `JWT_SECRET` is mandatory and must contain at least 24 characters; the insecure development fallback was removed.
- Session collision detection checks interval overlap, not just identical start timestamps. Duration must be 15–480 minutes.
- Match suggestions are grouped so a student appears once, with all matching skills listed.

## Gmail API & Email Notifications Setup

To send real 6-digit verification codes, welcome emails, password resets, and platform notifications to users' Gmail inboxes, configure **either** option in `backend/.env`:

### Option 1: Official Gmail API (OAuth 2.0)
1. Enable the **Gmail API** in Google Cloud Console and create an OAuth 2.0 Client ID.
2. Generate a refresh token with scope `https://www.googleapis.com/auth/gmail.send` (e.g. via OAuth 2.0 Playground).
3. Add to `backend/.env`:
   ```env
   GMAIL_CLIENT_ID=...
   GMAIL_CLIENT_SECRET=...
   GMAIL_REFRESH_TOKEN=...
   GMAIL_SENDER_EMAIL=yourname@gmail.com
   ```

### Option 2: Gmail SMTP (App Password — fastest local setup)
1. Enable **2-Step Verification** in your Google Account security settings.
2. Create an **App Password** for Mail (`16` characters).
3. Add to `backend/.env`:
   ```env
   GMAIL_USER=yourname@gmail.com
   GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
   ```

Verify Gmail delivery anytime from `backend/`:
```bash
npm run test:gmail -- recipient@gmail.com
```
