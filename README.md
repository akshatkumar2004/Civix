# Civix

**Civix** is a full-stack civic issue reporting, community verification, admin escalation, and resolution verification platform.

## Tech Stack
- **Frontend:** React + Vite, Tailwind CSS, React Router, Axios, Leaflet + OpenStreetMap
- **Backend:** Node.js + Express (ES Modules)
- **Database:** MongoDB Atlas (Mongoose)
- **Media Storage:** Cloudinary
- **Testing:** Vitest, Supertest, MongoDB Memory Server, React Testing Library

## Project Structure
```text
Civix/
├── AGENTS.md
├── README.md
├── .gitignore
├── docs/
│   ├── PROJECT_PLAN.md
│   ├── DATABASE_SCHEMA.md
│   └── API_SPECIFICATION.md
├── client/                  # React + Vite frontend
└── server/                  # Node.js + Express backend
```

## Setup (Local Development)
1. Copy environment templates:
   - `server/.env.example` -> `server/.env`
   - `client/.env.example` -> `client/.env`
2. Fill in your MongoDB Atlas URI, JWT secret, and Cloudinary credentials in `server/.env`.
3. Install dependencies:
   - `cd server && npm install`
   - `cd client && npm install`
4. Run tests:
   - Backend: `cd server && npm test`
   - Frontend: `cd client && npm test`
5. Start development servers:
   - Backend: `cd server && npm run dev`
   - Frontend: `cd client && npm run dev`

## Documentation
- [Project Plan](docs/PROJECT_PLAN.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Specification](docs/API_SPECIFICATION.md)

## Frontend Pages (Citizen)
- **Report Issue** (`/report`) — citizen-only. Title, description, category
  dropdown, up to 3 photo uploads (JPEG/PNG/WEBP, 5MB max) with previews and
  removal, optional browser GPS detection, required manual address, client-side
  validation, upload progress, and a success screen showing the tracking ID.
- **My Complaints** (`/my-complaints`) — citizen-only. Lists the logged-in
  citizen's complaints (tracking ID, category, date, status) with loading,
  empty, and pagination states.
- **Track a Complaint** (`/track`) — public. Search by tracking ID; shows the
  complaint's details and current status, with not-found and error states.
- **Complaint Details** (`/complaints/:id`) — public read view. Photos, address,
  optional map link, tracking ID, and full status timeline.

The frontend integrates with the existing real backend APIs via the Axios client
(`src/api/apiClient.js`, `withCredentials: true` for cookie auth). Multipart
uploads use the exact `images` field name the backend multer middleware expects.
Citizen-only routes are wrapped in `ProtectedRoute`; tracking follows the public
API authorization spec.

## Community Feed & Voting (Phase 3)
- **Community Feed** (`/community`) — public feed of open `community_review`
  complaints. Supports category filter, locality/address search, optional nearby
  GPS search, pagination, and sorting by newest or popularity. Each card shows
  photo, title, description, category, locality, tracking ID, confirm/support
  counts, and per-threshold progress.
- **Voting** — authenticated citizens can cast one `confirm` and one `support`
  vote per complaint (independent actions). Duplicate votes and reporter
  self-votes are rejected. After voting, the UI refreshes counts from the
  backend and disables only the action already cast, leaving the other available.
- **Threshold engine** — when both `MIN_CONFIRM_VOTES` (default 5) and
  `MIN_SUPPORT_VOTES` (default 10) are reached, the complaint atomically
  transitions `community_review -> admin_review`, appends `statusHistory`, and
  generates exactly one idempotent `AdminNotification` (`eventKey` unique,
  concurrency-safe). Complaints are never auto-escalated; an admin must review
  them.
- **Admin workspace** — `AdminNotifications` (unread/read) and the admin review
  queue of community-verified complaints, both RBAC-protected.
- **Real E2E scenario** — `server/src/scripts/e2e_voting.mjs` exercises the live
  backend (Atlas + real auth) end-to-end with dedicated citizen accounts: 13
  checks covering voting, duplicates, independence, thresholds, transition,
  notification idempotency, status-history preservation, and post-transition
  vote blocking. `server/src/scripts/e2e_cleanup.mjs` removes only those
  dedicated records.

## Resolution Verification & Reopening (Phase 5)
- **Admin resolution submission** — an admin marks an `escalated`/`in_progress`/
  `reopened` complaint as `awaiting_resolution_verification` with a mandatory
  summary and optional evidence, work date, and remarks (Cloudinary uploads).
  Every transition appends `statusHistory`; `escalationHistory` is untouched.
- **Citizen verification** — authenticated citizens may submit one response per
  complaint per verification cycle: `confirm_resolved` or `flag_unresolved`
  (with optional note + photo). Duplicate responses are rejected by the unique
  index `{ complaint, user, verificationCycle }`. Counts are scoped to the
  active cycle only.
- **Threshold notifications** — idempotent, cycle-scoped `AdminNotification`s:
  `resolution_ready` at 3 confirmations, `resolution_disputed` at 2 flags
  (`eventKey` includes the cycle, so past cycles stay distinct). Complaints
  remain `awaiting_resolution_verification` until an admin decides.
- **Final decision** — admin marks `resolved` (requires ≥3 confirmations) or
  `reopened` (mandatory reason). Reopening archives the cycle into
  `resolutionHistory`, preserves all prior records, increments
  `verificationCycle`, and lets admin re-submit a report for a new cycle.
- **Real E2E scenario** — `server/src/scripts/e2e_resolution.mjs` runs against
  the live stack (Atlas + Cloudinary): 34 checks across resolution success,
  reopen + new-cycle participation, duplicate rejection, notification
  idempotency, security, and invalid transitions. `e2e_resolution_cleanup.mjs`
  removes only those dedicated test records.

## Phase Status
Phases 0–5 complete. Backend **77/77** tests, frontend **46/46** tests, and
production build all green. Remaining roadmap work: map/feed view, comments, and
final deployment hardening.

