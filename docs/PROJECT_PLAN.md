# Civix — Architecture & Development Plan

## 1. System Architecture

```mermaid
flowchart LR
    Citizen["Citizen / Admin Browser"] -->|"HTTPS JSON + Multipart"| Client["React + Vite + Tailwind + Leaflet"]
    Client -->|"REST API (/api/v1/*)"| Server["Node.js + Express API"]
    Server -->|"Mongoose + Sparse 2dsphere"| DB[("MongoDB Atlas M0 Free")]
    Server -->|"Server-Side Memory Upload"| Media["Cloudinary Free Tier"]
    Client -.->|"Free Tiles"| OSM["OpenStreetMap"]
```

### Core Architectural Principles
1. **Free-Tier First:** React + Vite (Vercel/Netlify), Node + Express (Render/Railway), MongoDB Atlas M0 (512 MB), Cloudinary Free Tier, and Leaflet + OpenStreetMap (zero map API keys or billing).
2. **Thin Routes & Modular Services:** `route -> middleware (auth, RBAC, zod validation, multer) -> controller -> service -> model`.
3. **Centralized Lifecycle & Threshold Engine:** All state transitions pass through a single transition validator checking **authorized role** and **allowed previous state**, backed by atomic MongoDB conditional updates (`findOneAndUpdate({ _id, status: expectedFromStatus }, ...)`).
4. **Configurable Thresholds:** Loaded and Zod-validated in `server/src/config/env.js`:
   - `MIN_CONFIRM_VOTES` (default `5`)
   - `MIN_SUPPORT_VOTES` (default `10`)
   - `MIN_RESOLUTION_CONFIRM_VOTES` (default `3`)
   - `MIN_UNRESOLVED_FLAGS` (default `2`)
5. **Idempotent Notifications:** Enforced both in the service layer and via MongoDB unique compound index `{ complaint: 1, type: 1, cycle: 1 }` on `AdminNotification`.
6. **Audit-First History Preservation:** `statusHistory`, `escalationHistory`, `resolutionHistory`, and `ResolutionVerification` cycle records are strictly append-only and never deleted or overwritten on reopen.

---

## 2. Complaint Lifecycle & State Machine

```mermaid
stateDiagram-v2
    [*] --> submitted: Citizen submits complaint
    submitted --> community_review: Automatic on creation
    community_review --> admin_review: Confirm >= MIN_CONFIRM & Support >= MIN_SUPPORT (Idempotent Alert)
    admin_review --> escalated: Admin approves & records authority/ref/X URL
    admin_review --> rejected: Admin rejects with reason
    escalated --> in_progress: Admin marks in progress
    escalated --> awaiting_resolution_verification: Admin marks reported resolved
    in_progress --> awaiting_resolution_verification: Admin marks reported resolved
    awaiting_resolution_verification --> resolved: Admin final decision (after citizen verification)
    awaiting_resolution_verification --> reopened: Admin reopens disputed resolution (archives cycle, cycle + 1)
    reopened --> escalated: Admin re-escalates
    reopened --> in_progress: Admin resumes work
    reopened --> awaiting_resolution_verification: Admin marks new fix reported resolved
```

### Key Transition Rules
- **`submitted -> community_review`:** Happens automatically inside the complaint creation service after validation and Cloudinary image upload succeed, recording both `submitted` and `community_review` entries in `statusHistory`.
- **`community_review -> admin_review`:** Happens automatically and atomically when a vote causes both `confirmCount >= MIN_CONFIRM_VOTES` and `supportCount >= MIN_SUPPORT_VOTES`, generating one idempotent `thresholds_reached` notification.
- **Admin Review Gate:** Complaints cannot be escalated until they are in `admin_review` (or `reopened` during a re-escalation).
- **Admin Final Resolution Decision:** Reaching `MIN_RESOLUTION_CONFIRM_VOTES` (`3`) or `MIN_UNRESOLVED_FLAGS` (`2`) emits idempotent admin notifications (`resolution_ready` or `resolution_disputed`) without changing status automatically; only an `admin` can move `awaiting_resolution_verification` to `resolved` or `reopened`.

---

## 3. Phased Development Roadmap (MVP-First)

### Phase 0: Repository, Environment & Test Harness Setup
**Goal:** Establish clean project scaffolding, environment validation, security middleware, and passing test runners before writing feature code.
- Create `.gitignore` covering `.env`, `node_modules`, `dist`, `coverage`, and OS/editor artifacts.
- Initialize `server/` (`express`, `mongoose`, `zod`, `helmet`, `cors`, `express-rate-limit`, `dotenv`, `vitest`, `supertest`, `mongodb-memory-server`).
- Initialize `client/` (`react`, `react-dom`, `react-router-dom`, `tailwindcss`, `leaflet`, `react-leaflet`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`).
- Create `server/.env.example` and `client/.env.example`.
- Implement `server/src/config/env.js` (validating secrets + `MIN_CONFIRM_VOTES=5`, `MIN_SUPPORT_VOTES=10`, `MIN_RESOLUTION_CONFIRM_VOTES=3`, `MIN_UNRESOLVED_FLAGS=2`), `server/src/utils/AppError.js`, `server/src/middleware/errorHandler.js`, `server/src/app.js`, and `GET /api/v1/health`.
- **Verification Gate:**
  - Config unit tests verify threshold defaults and overrides.
  - `GET /api/v1/health` Supertest integration test passes.
  - Client sample Vitest render test passes.

### Phase 1: Auth, RBAC & User Foundation
- Implement `User` Mongoose schema (`citizen`, `admin`), `bcryptjs` hashing, JWT sign/verify helpers, `protect` & `requireRole` middleware, and auth Zod schemas.
- Implement `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`.
- **Verification Gate:** Tests cover registration, duplicate email rejection (`409`), login success/failure, `passwordHash` omission, `401` unauthenticated access, and `403` non-admin access.

### Phase 2: Complaint Reporting, Tracking IDs & Cloudinary Uploads
- Implement `Complaint` model (unique `trackingId` `CIV-YYYY-XXXXXX`, categories, `manualAddress`, optional GeoJSON `location` with `sparse: true` `2dsphere` index, `statusHistory`, `escalationHistory`, `resolutionHistory`).
- Implement `multer.memoryStorage()` + Cloudinary service (`image/jpeg`, `image/png`, `image/webp`, `<= 5MB`, max 3 photos) with orphan cleanup on DB failure.
- Implement `POST /api/v1/complaints` (recording `submitted` -> `community_review`), `GET /api/v1/complaints`, `GET /api/v1/complaints/track/:trackingId`, `GET /api/v1/complaints/nearby`, and `GET /api/v1/complaints/:id`.
- **Verification Gate:** Tests cover unique tracking IDs, `submitted -> community_review` creation history, submission with and without GPS, MIME/size rejection, and tracking ID / geospatial queries.

### Phase 3: Community Verification & Idempotent Threshold Triggers
- Implement `Vote` (`confirm` | `support`, unique `{ complaint, user, type }`) and `AdminNotification` (unique `{ complaint, type, cycle }`).
- Implement `POST /api/v1/complaints/:id/votes/confirm` and `POST /api/v1/complaints/:id/votes/support` (no duplicate votes, no self-voting, only allowed in `community_review`).
- Implement atomic threshold check transitioning `community_review -> admin_review` and creating idempotent `thresholds_reached` notification.
- **Verification Gate:** Tests cover independent `confirm`/`support` voting, duplicate vote rejection, self-vote rejection, configurable threshold triggers, and concurrent/repeated vote idempotency (strictly 1 notification).

### Phase 4: Lifecycle Engine, Admin Escalation & Resolution Verification
- Implement centralized `lifecycleService` enforcing `(fromStatus, toStatus)` + `allowedRoles` matrix.
- Implement `ResolutionVerification` (cycle-scoped `{ complaint, user, cycle }`) and `Comment` models.
- Implement `/api/v1/admin/*` endpoints: notifications (`GET`, `PATCH /read`), review (`escalated` / `rejected`), escalation updates, and lifecycle transitions (`in_progress`, `awaiting_resolution_verification`, `resolved`, `reopened`).
- Implement `/api/v1/complaints/:id/resolutions` (`confirmed_resolved` | `flagged_unresolved`) triggering idempotent `resolution_ready` / `resolution_disputed` notifications without auto-closing/auto-reopening.
- **Verification Gate:** Tests cover every allowed & disallowed transition, role checks, admin review gate before escalation, escalation metadata + append-only history, citizen resolution voting thresholds & idempotent notifications, admin-only final resolution decision, and reopening preserving all prior cycles & histories.

### Phase 5: Frontend Foundation & Auth UI
- Configure Tailwind CSS, React Router, API client (`src/api/`), `AuthContext`, responsive Navbar, Login/Register pages, and Citizen/Admin route guards.
- **Verification Gate:** React Testing Library tests for auth forms, validation, and protected/admin redirects.

### Phase 6: Frontend Citizen MVP — Report, Track, Feed/Map & Verification UI
- Build Complaint Feed + Leaflet Map view with category/status filters and Tracking ID search.
- Build Report Complaint form (category, manual address, optional Leaflet GPS pin picker, JPEG/PNG/WEBP preview & size validation).
- Build Complaint Detail view (photos, tracking ID, independent Confirm/Support vote bars, escalation card, Resolution Verification widget, complete history timeline, comments).
- **Verification Gate:** Component tests for voting rules, form validation, tracking ID lookup, and timeline rendering.

**Progress (pulled forward):** The citizen reporting/tracking portion is implemented:
Report Complaint form (`/report`), My Complaints (`/my-complaints`), Public
Tracking (`/track`), and Complaint Details (`/complaints/:id`). Photos, GPS
(browser geolocation), validation, upload progress, success/tracking screen,
pagination, empty/error states, and the status timeline are included.

**Progress (Phase 3 pulled forward):** The community feed and voting engine are
implemented end-to-end: a public Community Feed (`/community`) with category /
locality / GPS / sort / pagination filters, an issue card showing both vote
counts and per-threshold progress, `confirm`/`support` voting with duplicate and
self-vote rejection, refresh-from-backend counts with already-voted states, and
an RBAC-protected admin workspace (`AdminNotifications` + community-review
queue). The backend threshold engine atomically transitions
`community_review -> admin_review` and emits exactly one idempotent
notification when both thresholds are met.

Still pending in Phase 6: escalation cards, resolution-verification widgets,
comments, and the leaflet map feed view.

### Phase 7: Frontend Admin Dashboard & End-to-End Verification
- Build Admin Dashboard (idempotent notification inbox, Admin Review queue, Escalation modal with authority/reference/X post URL, Rejection modal, Resolution Verification summary & Final Resolve / Reopen controls).
- Run complete backend + frontend test suites, run `npm run build`, and verify full lifecycle end-to-end against live MongoDB Atlas + Cloudinary.

### Post-MVP Enhancements (Deferred)
- Email/SMS alerts alongside in-app admin notifications.
- Public ward/category heatmaps & analytics.
- Duplicate complaint similarity hints during submission.

