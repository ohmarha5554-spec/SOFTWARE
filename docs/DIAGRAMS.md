# SkillExchange — Software Engineering Diagrams & Figma Mapping

**Clickable Figma UI Prototype (View Access):**  
https://www.figma.com/design/Ym5E2yZFKOhP5H7MLTL0F4/Untitled?node-id=2-34&m=dev&t=rVY9OjIXVNRU70Nf-1

---

## 1. Use-Case & Figma Screen Traceability Matrix

| Actor | Use Case / Feature | Figma Service Screen | React Component | Express Route |
|---|---|---|---|---|
| **Guest / Student** | Gmail OTP Registration & Password Reset | Auth Flow | `AuthScreen.jsx` | `auth.js` |
| **Student** | Profile, Offered/Wanted Skills & Availability | 01 · Account & availability | `AccountView.jsx` | `auth.js`, `skills.js`, `availability.js` |
| **Student** | Match Discovery, Directory & Saved Partners | 02 · Discover skills | `DiscoverView.jsx` | `matches.js`, `users.js` |
| **Student** | Send/Accept Exchange Requests & Agreements | 03 · Exchanges | `ExchangesView.jsx` | `matches.js` |
| **Student** | Schedule Sessions, Overlap Check & `.ics` Export | 04 · Sessions | `SessionsView.jsx` | `sessions.js`, `reports.js` |
| **Student** | Track Learning Goals & Shared Study Resources | 05 · Learning workspace | `LearningView.jsx` | `learning.js` |
| **Student** | Partner Chat, Ratings, Replies & Abuse Reports | 06 · Messages & feedback | `MessagesView.jsx` | `messages.js`, `ratings.js`, `reports.js` |
| **Student** | In-App Alert Feed & Gmail Notifications | 08 · Notifications | `NotificationsView.jsx` | `notifications.js` |
| **Administrator** | KPIs, Moderation Queue, User Controls & Categories | 07 · Administration | `AdminView.jsx` | `admin.js`, `skills.js` |

---

## 2. System Architecture Diagram

```mermaid
flowchart LR
    U[Student & Admin Browsers] --> FE["React 18 + Vite 6 SPA (frontend/src)"]
    FE -->|"fetch + Bearer JWT (/api/*)"| VR["Vercel Edge / Rewrite (api/index.js)"]
    VR --> BE["Express 5 REST API (backend/src/app.js)"]
    BE --> MW["Auth & RBAC Middleware (JWT + HMAC OTP)"]
    BE --> ML["Gmail Mailer (SMTP App Password / OAuth2 API)"]
    BE --> DB[("SQLite Database via better-sqlite3 (14 Tables)")]
```

---

## 3. Data Flow Diagram (DFD Level 0 / Context & Core Flows)

```mermaid
flowchart TD
    S((Student)) -->|"Registration, Skills, Matches, Sessions, Chat, Goals, Reports"| SYS["SkillExchange Platform (API + UI)"]
    A((Admin)) -->|"Moderation Actions, Account Status, Skill Catalog"| SYS
    SYS -->|"OTP Codes & Activity Alerts"| GM["Gmail Inbox (SMTP / API)"]
    SYS <-->|"SQL Reads & Writes (14 Tables)"| DB[("SQLite DB")]
    SYS -->|"Live Dashboards, Matches, .ics, KPIs"| S
    SYS -->|"Stats, Reports Queue, User List"| A
```

---

## 4. Entity-Relationship / Class Model (Core Domain)

```mermaid
erDiagram
    USERS ||--o{ USER_SKILLS : declares
    SKILLS ||--o{ USER_SKILLS : categorized_in
    USERS ||--o{ AVAILABILITY_SLOTS : schedules
    USERS ||--o{ SAVED_PARTNERS : bookmarks
    USERS ||--o{ MATCH_REQUESTS : participates
    MATCH_REQUESTS ||--o{ SESSIONS : schedules
    SESSIONS ||--o{ RATINGS : receives
    MATCH_REQUESTS ||--o{ MESSAGES : contains
    MATCH_REQUESTS ||--o{ LEARNING_GOALS : tracks
    MATCH_REQUESTS ||--o{ LEARNING_RESOURCES : shares
    USERS ||--o{ REPORTS : submits
    USERS ||--o{ NOTIFICATIONS : receives
```

---

## 5. Key Sequence Diagrams

### A. Gmail OTP Account Creation (`POST /api/auth/send-verification` -> `/register`)

```mermaid
sequenceDiagram
    actor Student
    participant UI as AuthScreen.jsx
    participant API as auth.js
    participant Gmail as Gmail SMTP
    participant DB as SQLite

    Student->>UI: Enter Name, Any Gmail, Password & Click Send Code
    UI->>API: POST /api/auth/send-verification
    API->>DB: Store HMAC-SHA256 code_hash in email_verifications
    API->>Gmail: await sendMail(6-digit OTP to user Gmail)
    Gmail-->>API: 250 OK + Message-ID
    API-->>UI: 200 OK + verification_token (JWT)
    Student->>UI: Enter 6-digit OTP & Submit
    UI->>API: POST /api/auth/register
    API->>API: consumeOtp() (SQLite row or verification_token)
    API->>DB: INSERT INTO users (email_verified=1) & notifications
    API-->>UI: 201 Created + JWT Session Token
```

### B. Session Scheduling with Overlap Detection (`POST /api/sessions`)

```mermaid
sequenceDiagram
    actor Student
    participant UI as SessionsView.jsx
    participant API as sessions.js
    participant DB as SQLite
    participant Notify as notify.js + Gmail

    Student->>UI: Pick Accepted Exchange, Future Date, Duration & Location
    UI->>API: POST /api/sessions
    API->>DB: Check match status='accepted' & julianday() interval overlap
    alt Overlap found
        DB-->>API: Clash row exists
        API-->>UI: 409 Conflict ("already has a session at that time")
    else Slot available
        API->>DB: INSERT INTO sessions (status='scheduled')
        API->>Notify: createNotification(partnerId) + email partner Gmail
        API-->>UI: 201 Created
    end
```
