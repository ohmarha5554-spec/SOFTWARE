# CSE251 Project Bonus — Demo Video Walkthrough Script

This guide maps directly to all **4 required parts of the Demo Video (20 Marks)** in the CSE251 grading rubric.

---

## Pre-Recording Checklist (30 seconds)
1. Start local fullstack server (`npm start` -> `http://localhost:3000`) **or** open the live Vercel deployment (`https://softwarer.vercel.app`).
   > Tip: Running locally on `http://localhost:3000` lets you run `npm run db:inspect` in the terminal right beside the browser to show rows inserting into SQLite live!
2. Keep two browser windows or use the built-in **Switch Account** modal in the top-right bar to demonstrate both user types (`Student` and `Admin`).
3. Have a Gmail inbox open if demonstrating live OTP registration.

---

## Part 1 · Registration, Login & Website Functionality (All 8 Pages)
1. **Authentication (`AuthScreen.jsx`):**
   - Show the **Create Account** tab: enter name + any real Gmail + password, click **Send verification code to Gmail**, check the Gmail inbox for the 6-digit OTP, and complete registration.
   - Alternatively show **Sign In** / quick demo buttons (`omar@aiu.edu.eg` / `123456`).
2. **Screen 01 — Account & Availability (`AccountView.jsx`):**
   - Update bio/major, add a skill you teach/want, add a weekly availability slot (day, time, Online/On campus).
3. **Screen 02 — Discover Skills (`DiscoverView.jsx`):**
   - Show personalized match recommendations ranked by matching skills + `match_score`, bookmark a partner (`Save`), and send an **Exchange Request**.
4. **Screen 03 — Exchanges (`ExchangesView.jsx`):**
   - Filter Sent / Received / All requests, edit exchange agreement terms & target session count, and accept/decline incoming requests.
5. **Screen 04 — Sessions (`SessionsView.jsx`):**
   - Schedule a future session (explain overlap validation), export `.ics` calendar file, and mark a session completed.
6. **Screen 05 — Learning Workspace (`LearningView.jsx`):**
   - Create a learning goal, toggle its status (`not_started` -> `in_progress` -> `completed`), watch the progress bar update, and share an HTTP(S) learning resource link.
7. **Screen 06 — Messages & Feedback (`MessagesView.jsx`):**
   - Send a live message in an accepted exchange thread, show unread counts, submit a 1–5 star rating after a completed session, and reply to a review.
8. **Screen 08 — Notifications (`NotificationsView.jsx`):**
   - Open notifications bell/tab, jump to the linked screen, and mark notifications read.

---

## Part 2 · Backend Code Explanation (Node.js + Express 5)
Open the `backend/src/` folder in VS Code and briefly walk through:
- **`backend/src/app.js`:** Express middleware (`cors`, `express.json`), mounting all 12 route modules under `/api/*`, serving compiled React static files (`frontend/dist`), and auto-seeding via `ensureSeeded()`.
- **`backend/src/middleware/auth.js`:** JWT authentication (`signToken`, `requireAuth`), admin guard (`requireRole('admin')`), and fast HMAC-SHA256 OTP hashing (`hashOtpCode`, `verifyOtpCode`).
- **`backend/src/routes/auth.js` & `backend/src/lib/mailer.js`:** Gmail OTP verification (`send-verification`, `register`, `forgot-password`) and forwarding notifications via `lib/notify.js`.
- **`backend/src/routes/matches.js` & `sessions.js`:** Mutual skill matching algorithm and SQLite `julianday()` time-interval clash detection returning `409 Conflict`.
- **`backend/tests/smoke.test.js`:** Run `npm test` in terminal to show `ALL TESTS PASSED`.

---

## Part 3 · Live Database Proof (Action on Website -> Row in SQLite)
1. Run in terminal BEFORE action:
   ```bash
   npm run db:inspect
   ```
   Point out the current counts across all **14 tables** (`users`, `match_requests`, `sessions`, `learning_goals`, `messages`, `notifications`).
2. On the website (Student account), add a **new learning goal** or **schedule a session** or **register a new account**.
3. Run again in terminal immediately after:
   ```bash
   npm run db:inspect
   ```
   Show the **row count incremented** and the **exact new record** printed in the SQLite table (`users` / `sessions` / `notifications`).

---

## Part 4 · Multiple User Types (`Student` vs `Admin`)
1. Show that `Student` role accesses Screens **01–06 & 08** (`student` sidebar & routes; attempting `/api/admin/*` returns `403`).
2. Click **Switch Workspace** (or log in with `admin@aiu.edu.eg` / `123456`).
3. **Screen 07 — Administration (`AdminView.jsx`):**
   - Show the completely separate **Administration** interface (`admin@aiu.edu.eg`).
   - Show live SQLite KPIs (`Student registrations`, `Completed sessions`, `Average rating`), click **Refresh live DB**, open the **Moderation Queue** to review/resolve a report (`dismiss`, `suspend_account`, `delete_account`, `delete_review`), manage **Students** (`Suspend` / `Reactivate`), and add/rename skill categories.
