# AGENTS.md — Civix Project Instructions

## 1. Project Overview
**Civix** is a full-stack civic issue reporting, community verification, admin escalation, and resolution verification platform built as a solo college project. Citizens report local civic issues with photos, optional GPS coordinates, and manual addresses; the community independently confirms and supports complaints until configurable thresholds trigger admin review; admins escalate verified complaints to authorities with official tracking references and X post URLs; and citizens verify whether reported resolutions actually happened on the ground before admins make the final resolution decision.

## 2. Tech Stack & Free-Tier Services
- **Frontend:** React + Vite, Tailwind CSS, React Router, Leaflet + OpenStreetMap (free map tiles; no paid Google Maps key required)
- **Backend:** Node.js + Express (REST API)
- **Database:** MongoDB Atlas (M0 Free Tier) via Mongoose (with sparse GeoJSON `2dsphere` index for optional GPS coordinates)
- **Media Storage:** Cloudinary (Free Tier) via server-side `multer` memory upload + Cloudinary SDK
- **Testing:**
  - Backend: Vitest + Supertest + `mongodb-memory-server`
  - Frontend: Vitest + React Testing Library

## 3. Repository Structure
```text
Civix/
├── AGENTS.md
├── .gitignore
├── README.md
├── docs/
│   ├── PROJECT_PLAN.md
│   ├── DATABASE_SCHEMA.md
│   └── API_SPECIFICATION.md
├── client/                  # React + Vite + Tailwind CSS frontend
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── api/             # Fetch/Axios API client & endpoint wrappers
│       ├── components/      # Reusable UI components
│       ├── context/         # Auth and app-level React contexts
│       ├── hooks/           # Custom hooks
│       ├── pages/           # Route-level page components
│       └── utils/           # Formatting, validation, constants
└── server/                  # Node.js + Express backend
    ├── .env.example
    ├── package.json
    └── src/
        ├── config/          # DB, Cloudinary, env, thresholds & lifecycle matrix
        ├── controllers/     # HTTP request/response handlers
        ├── middleware/      # Auth, RBAC, upload, validation, error handler
        ├── models/          # Mongoose schemas & indexes
        ├── routes/          # Express route definitions (/api/v1/*)
        ├── services/        # Business logic, notifications, lifecycle & Cloudinary
        ├── utils/           # Custom AppError, asyncHandler, tracking ID generator
        └── tests/           # Unit & integration tests
```

## 4. Mandatory Product Requirements

### 4.1 Complaint Reporting
- Citizens can submit civic complaints with title, description, category, optional GPS location (`coordinates: [lng, lat]`), and required manual street/landmark address.
- **Submission Transition (`submitted -> community_review`):** When a citizen submits a valid complaint (all fields validated and photos uploaded to Cloudinary), the complaint is initialized with status `submitted` (logged in `statusHistory`) and immediately transitioned atomically in the creation service to `community_review` (logged as the second `statusHistory` entry). This preserves the full audit trail while immediately opening complaints for community verification.
- **Photos:** Support `image/jpeg`, `image/png`, and `image/webp` (`<= 5MB` per file, max 3 photos per complaint) uploaded to Cloudinary.
- **Unique Tracking ID:** Generate a unique, human-readable complaint tracking ID for every complaint (e.g., `CIV-YYYY-XXXXXX`), stored with a unique index and searchable via API/UI.
- **Categories:** Support `water`, `electricity`, `roads`, `garbage`, `drainage`, `streetlights` (and `other`).

### 4.2 Community Verification
- Maintain **two independent voting actions** per complaint while in `community_review`:
  1. **Confirm Issue (`confirm`)**: User personally observed the issue.
  2. **Support Issue (`support`)**: User supports escalation of the issue.
- **Strict Voting Rules:**
  - **No duplicate votes:** A user may cast at most one `confirm` vote and one `support` vote per complaint (stored with unique compound index `{ complaint, user, type }`).
  - **No self-voting:** The complaint's reporter cannot cast `confirm` or `support` votes on their own complaint.
  - **Configurable thresholds:** Minimum required counts must be loaded from environment/config (`MIN_CONFIRM_VOTES` defaulting to `5`, `MIN_SUPPORT_VOTES` defaulting to `10`).
  - **Idempotent Admin Notification & Review Gate:** When both thresholds (`confirmCount >= MIN_CONFIRM_VOTES` AND `supportCount >= MIN_SUPPORT_VOTES`) are reached, transition `community_review -> admin_review` atomically and create exactly **one** `AdminNotification` (`type: 'thresholds_reached'`, `cycle: 0`). Notifications must be strictly idempotent (enforced by unique compound index `{ complaint, type, cycle }` and idempotent upsert/duplicate handling) and cannot be generated multiple times. **Admin must review a complaint before it can be escalated.**

### 4.3 Admin Escalation
- Admin can:
  - Review complaint photographs, location/address, and community vote counts (`confirm` and `support`).
  - Approve (`Admin Review -> Escalated`) or reject (`Admin Review -> Rejected`, with required reason) complaints currently in `admin_review`.
  - Record responsible authorities (authority name, department, contact/handle).
  - Record official complaint reference numbers.
  - Record manually published X (Twitter) post URLs (validated `https://` URLs for `x.com` / `twitter.com`).
  - Maintain a complete, append-only `escalationHistory` array on the complaint.

### 4.4 Resolution Verification
- Admin can mark an `escalated` or `in_progress` (or `reopened`) complaint as reported resolved (`Awaiting Resolution Verification`).
- Citizens can participate once per verification cycle (`{ complaint, user, cycle }`):
  - **Confirm resolution (`confirmed_resolved`)**: Verify the issue is actually resolved on the ground.
  - **Flag unresolved (`flagged_unresolved`)**: Report that the issue is still not fixed, with optional note/photo.
- **Configurable Resolution Thresholds & Idempotent Notifications:**
  - `MIN_RESOLUTION_CONFIRM_VOTES` (default `3`): When `confirmedResolvedCount >= MIN_RESOLUTION_CONFIRM_VOTES` in the current `verificationCycle`, generate an idempotent `resolution_ready` `AdminNotification` (`{ complaint, type: 'resolution_ready', cycle }`).
  - `MIN_UNRESOLVED_FLAGS` (default `2`): When `flaggedUnresolvedCount >= MIN_UNRESOLVED_FLAGS` in the current `verificationCycle`, generate an idempotent `resolution_disputed` `AdminNotification` (`{ complaint, type: 'resolution_disputed', cycle }`).
- **Admin Final Decision Rule:** Citizen resolution votes **never** automatically mark a complaint `resolved` or `reopened`. **Admin must make the final resolution decision** (`Awaiting Resolution Verification -> Resolved` or `Awaiting Resolution Verification -> Reopened`).
- **Reopening & Complete History Preservation:**
  - When Admin reopens a disputed complaint (`awaiting_resolution_verification -> reopened`), the previous cycle's summary is archived in `resolutionHistory`, all `ResolutionVerification` records from previous cycles remain intact in the database, `statusHistory` and `escalationHistory` remain strictly append-only, and `verificationCycle` increments (`+1`) for the next verification cycle.

### 4.5 Complaint Lifecycle States & Transition Matrix
All complaints must use the following controlled lifecycle states and preserve every transition in `statusHistory`:
- `submitted` (`Submitted`)
- `community_review` (`Community Review`)
- `admin_review` (`Admin Review`)
- `escalated` (`Escalated`)
- `in_progress` (`In Progress`)
- `awaiting_resolution_verification` (`Awaiting Resolution Verification`)
- `resolved` (`Resolved`)
- `rejected` (`Rejected`)
- `reopened` (`Reopened`)

Every lifecycle transition MUST pass centralized validation checking **both** authorized role (`system` internal workflow vs `admin`) and allowed previous states:

| From State | To State | Authorized Actor | Guard / Requirement |
|---|---|---|---|
| *(creation)* | `submitted` | `system` | Valid complaint payload & uploaded images |
| `submitted` | `community_review` | `system` | Automatic immediately on complaint creation |
| `community_review` | `admin_review` | `system` | `confirmCount >= MIN_CONFIRM_VOTES` AND `supportCount >= MIN_SUPPORT_VOTES` |
| `admin_review` | `escalated` | `admin` | Required `authorityName`, optional ref/X URL; appends `escalationHistory` |
| `admin_review` | `rejected` | `admin` | Required `rejectionReason` |
| `escalated` | `in_progress` | `admin` | Optional status note |
| `escalated` | `awaiting_resolution_verification` | `admin` | Admin marks issue reported resolved |
| `in_progress` | `awaiting_resolution_verification` | `admin` | Admin marks issue reported resolved |
| `awaiting_resolution_verification` | `resolved` | `admin` | Admin final decision after reviewing citizen resolution votes |
| `awaiting_resolution_verification` | `reopened` | `admin` | Admin reopens disputed resolution; archives cycle & increments `verificationCycle` |
| `reopened` | `escalated` | `admin` | Appends new escalation entry to `escalationHistory` |
| `reopened` | `in_progress` | `admin` | Optional status note |
| `reopened` | `awaiting_resolution_verification` | `admin` | Admin marks re-worked issue reported resolved for new `verificationCycle` |

## 5. Engineering & Security Standards (Non-Negotiable)
1. **Incremental Delivery:** Implement one roadmap phase at a time. Never generate the entire application in a single pass.
2. **No Mock Data in Final Functionality:** Every UI view and API route must connect to real MongoDB Atlas and Cloudinary persistence. Mock/stub external services only inside automated unit/integration tests.
3. **Never Skip Testing:** Every new backend module, route, voting rule, threshold trigger, and lifecycle transition must include automated tests, and the test suite must pass before moving to the next phase.
   - Required test coverage includes:
     - `submitted -> community_review` automatic transition and dual `statusHistory` logging.
     - Tracking ID uniqueness, optional GPS + required manual address validation, and MIME/size upload checks.
     - Independent `confirm`/`support` voting, duplicate vote prevention, and self-vote rejection.
     - Configurable thresholds (`MIN_CONFIRM_VOTES`, `MIN_SUPPORT_VOTES`, `MIN_RESOLUTION_CONFIRM_VOTES`, `MIN_UNRESOLVED_FLAGS`).
     - Idempotent threshold notifications (verified against concurrent/repeated triggers; never duplicated).
     - Strict lifecycle transition matrix enforcement (authorized role + allowed previous state checks, admin review gate before escalation, and admin-only final resolution decision).
     - Escalation metadata validation & append-only `escalationHistory`.
     - Resolution verification (`confirmed_resolved` / `flagged_unresolved`), reopening without losing prior verification cycles, `statusHistory`, or `escalationHistory`, and RBAC enforcement.
4. **Credential & Secret Hygiene:**
   - Never hardcode MongoDB URIs, JWT secrets, or Cloudinary API keys/secrets in source files or tests.
   - Always load secrets and configurable thresholds (`MIN_CONFIRM_VOTES`, `MIN_SUPPORT_VOTES`, `MIN_RESOLUTION_CONFIRM_VOTES`, `MIN_UNRESOLVED_FLAGS`) from `.env` (gitignored) and document all variables in `.env.example`.
   - Never send sensitive fields (`passwordHash`, Cloudinary `api_secret`, stack traces in production) to the client.
5. **Modular & Maintainable Code:**
   - Keep routes thin: `route -> validation/auth middleware -> controller -> service -> model`.
   - Use centralized error handling (`AppError` + global error middleware) and consistent API response envelopes:
     `{ success: true|false, data?, message?, meta? }`.
   - Keep React components focused and extract reusable hooks/API helpers.
6. **Input Validation & Security:**
   - Validate all request bodies, params, and query parameters (with `zod`).
   - Enforce file type (`image/jpeg`, `image/png`, `image/webp`) and file size limits (`<= 5MB`, max 3 images per complaint) on uploads.
   - Apply `helmet`, restricted `cors`, `bcryptjs`, JWT verification, and rate limiting on auth and write endpoints.
7. **MVP First:** Prioritize core complaint reporting, independent confirm/support voting, admin review & escalation, and citizen resolution verification before adding secondary enhancements.

## 6. Development & Verification Commands
*(Exact scripts to be initialized in Phase 0.)*
- Backend dev: `cd server && npm run dev`
- Backend tests: `cd server && npm test`
- Frontend dev: `cd client && npm run dev`
- Frontend tests: `cd client && npm test`
- Frontend production build: `cd client && npm run build`
