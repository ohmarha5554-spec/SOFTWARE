# Student Skill Exchange Platform (CSE251 – Software Engineering Project Bonus)

**Course:** CSE251 — Software Engineering  
**University:** Alamein International University (AIU), Faculty of Computer Science & Engineering  
**Project:** Student Skill Exchange Platform

A full-stack peer-to-peer platform enabling university students to register skills they offer and want, manage weekly availability, discover mutual skill matches, shortlist saved partners, coordinate exchange agreements, schedule non-overlapping sessions (with `.ics` calendar export), track learning goals and shared resources, message partners, submit ratings/reviews, manage notifications, and administer moderation queues via a dedicated admin dashboard.

---

## Team Members & Responsibilities

| Team Member | Primary Responsibility | Git Branch |
|---|---|---|
| **Omar Hany Adel** | Backend Implementation + GitHub Repository | `omar-hany` |
| **Shahd Emad** | Backend Implementation + Team Integration | `shahd-emad` |
| **Ahmed Genidy** | Frontend Implementation | `ahmed-genidy` |
| **Ali Mohamed** | Database Integration | `ali-mohamed` |
| **Moamen** | Deployment | `moamen` |
| **Mohannad** | Clickable UI Prototype | `mohannad` |

---

## Repository Structure

```text
SOFTWARE/
├── .gitignore
├── package.json             # Root npm workspaces & scripts for building, seeding, and running fullstack app
├── vercel.json              # Vercel build, static output, and /api rewrite configuration
├── README.md
├── api/
│   └── index.js             # Vercel Serverless entry wrapping backend/src/app.js
├── backend/                 # Node.js + Express + SQLite REST API
│   ├── .env.example
│   ├── package.json
│   ├── README.md            # Detailed backend & API reference
│   ├── src/
│   │   ├── app.js           # Express app, API mounting, and production frontend static serving
│   │   ├── db.js            # SQLite schema initialization (users, skills, availability, matches, sessions, ratings, reports, messages, learning, notifications)
│   │   ├── seed.js          # Demo accounts, skills, availability, exchanges, sessions, messages, learning, reports & notifications
│   │   ├── server.js        # HTTP server entry point
│   │   ├── lib/             # Notification helper
│   │   ├── middleware/      # JWT auth & role-based access control
│   │   └── routes/          # auth, users, skills, availability, matches, sessions, ratings, reports, messages, learning, notifications, admin
│   └── tests/
│       └── smoke.test.js    # End-to-end API smoke test suite
└── frontend/                # React + Vite SPA implementing all 8 Figma workspace screens
    ├── index.html
    ├── package.json
    ├── vite.config.js       # Proxies /api requests to backend during local dev
    ├── public/assets/       # Figma SVG icons and hero motifs
    └── src/
        ├── App.jsx          # Auth session state, workspace shell & screen router
        ├── api.js           # Fetch client for all backend endpoints
        ├── styles.css       # Design system tokens & responsive layout
        └── components/      # AuthScreen, Sidebar, WorkspaceBar, HeroBanner, Modal, AccountView, DiscoverView, ExchangesView, SessionsView, LearningView, MessagesView, AdminView, NotificationsView
```

---

## How to Run the Full-Stack Project Locally

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended; verified on Node.js v26.13.1)
- npm

### 1. Clone the repository
```bash
git clone https://github.com/ohmarha5554-spec/SOFTWARE.git
cd SOFTWARE
```

### 2. Install dependencies (backend & frontend)
```bash
npm run install:all
```

### 3. Configure environment variables
Create `backend/.env` based on `backend/.env.example` and set `JWT_SECRET` (minimum 24 characters):
```bash
cp backend/.env.example backend/.env
```
```env
PORT=3000
JWT_SECRET=replace-with-a-random-secret-at-least-24-characters
DB_FILE=./data/skill-exchange.db
CORS_ORIGIN=*
```

*(Optional — for live Gmail OTP verification & email notifications on registration/matches/sessions)* add either **Gmail API OAuth2** (`GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_SENDER_EMAIL`) or a **Gmail App Password** (`GMAIL_USER`, `GMAIL_APP_PASSWORD`) to `backend/.env` (see [backend/README.md](./backend/README.md)).

### 4. Build the frontend & seed the database
```bash
npm run build
npm run seed
```

**Demo accounts (password for all: `123456`):**
- **Admin:** `admin@aiu.edu.eg`
- **Students:** `shahd@aiu.edu.eg`, `omar@aiu.edu.eg`, `ali@aiu.edu.eg`, `ahmed@aiu.edu.eg`, `moamen@aiu.edu.eg`, `mohannad@aiu.edu.eg`

### 5. Start the application
```bash
npm start
```
Open `http://localhost:3000` in your browser (Express serves the built React frontend and handles `/api/*` endpoints).

For frontend hot-reload during development, run backend and frontend in separate terminals:
```bash
npm run dev:backend   # http://localhost:3000
npm run dev:frontend  # http://localhost:5173 (proxies /api -> 3000)
```

### 6. Run automated tests
```bash
npm test
```
Runs the end-to-end smoke test suite (`backend/tests/smoke.test.js`) against an isolated in-memory SQLite database.

---

## Deploying to Vercel

1. Import the GitHub repository in Vercel using the repository root (`.` — do not set Root Directory to `frontend` or `backend`).
2. `vercel.json` automatically configures `npm install`, `npm run build`, `frontend/dist` output, and `/api/*` routing to `api/index.js`.
3. Add the following Environment Variables in **Vercel Project Settings → Environment Variables**:
   - `JWT_SECRET` (random string, 24+ characters)
   - *(Optional for live Gmail OTP & notifications)* `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `REQUIRE_EMAIL_VERIFICATION=true`, `EMAIL_NOTIFICATIONS=true`
4. Note: Serverless `/tmp/skill-exchange.db` resets on cold starts; for permanent cloud storage use a persistent-disk host (e.g. Render / Railway) or configure `DB_FILE` on a mounted volume.

---

## Git Workflow for Team Members

Each team member has a dedicated branch created from `main`. To contribute your part:

```bash
git fetch origin
git checkout <your-branch>   # e.g. shahd-emad, ahmed-genidy, ali-mohamed, moamen, mohannad
git pull origin main
# ... make your changes ...
git add .
git commit -m "feat: describe your changes"
git push -u origin <your-branch>
```

For full API endpoint documentation, see [backend/README.md](./backend/README.md).
