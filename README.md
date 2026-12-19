# Student Skill Exchange Platform (CSE251 – Software Engineering Project Bonus)

**Course:** CSE251 — Software Engineering  
**University:** Alamein International University (AIU), Faculty of Computer Science & Engineering  
**Project:** Student Skill Exchange Platform

A full-stack peer-to-peer platform enabling university students to register skills they offer and want, discover mutual skill matches, exchange messages, track learning goals and shared resources, schedule non-overlapping sessions, submit ratings/reviews, and manage platform moderation through an admin dashboard.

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
├── README.md
└── backend/                 # Node.js + Express + SQLite REST API
    ├── .env.example
    ├── package.json
    ├── README.md            # Detailed backend & API reference
    ├── src/
    │   ├── app.js           # Express configuration & route mounting
    │   ├── db.js            # SQLite schema initialization
    │   ├── seed.js          # Demo accounts & skill catalog seed script
    │   ├── server.js        # HTTP server entry point
    │   ├── middleware/      # JWT auth & role-based access control
    │   └── routes/          # auth, users, skills, matches, sessions, ratings, reports, messages, learning, admin
    └── tests/
        └── smoke.test.js    # End-to-end API smoke test suite
```

---

## How to Run the Project (Backend)

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+ recommended; verified on Node.js v26.13.1)
- npm

### 1. Clone the repository
```bash
git clone https://github.com/ohmarha5554-spec/SOFTWARE.git
cd SOFTWARE
```

### 2. Install backend dependencies
```bash
cd backend
npm install
```

### 3. Configure environment variables
Create a `.env` file inside `backend/` based on `backend/.env.example`:
```bash
cp .env.example .env
```
Update `JWT_SECRET` in `backend/.env` with a secret string of **at least 24 characters**:
```env
PORT=3000
JWT_SECRET=replace-with-a-random-secret-at-least-24-characters
DB_FILE=./data/skill-exchange.db
CORS_ORIGIN=*
```

### 4. Seed the database
```bash
npm run seed
```

**Demo accounts (password for all: `123456`):**
- **Admin:** `admin@aiu.edu.eg`
- **Students:** `shahd@aiu.edu.eg`, `omar@aiu.edu.eg`, `ali@aiu.edu.eg`, `ahmed@aiu.edu.eg`, `moamen@aiu.edu.eg`, `mohannad@aiu.edu.eg`

### 5. Start the API server
```bash
npm start
# Or for auto-reload during development:
npm run dev
```
The API will be available at `http://localhost:3000` (health check: `GET /api/health`).

### 6. Run automated tests
```bash
npm test
```
Runs the end-to-end smoke test suite (`tests/smoke.test.js`) against an isolated in-memory SQLite database.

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
