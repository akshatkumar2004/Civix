# Civix — REST API Specification (`/api/v1`)

## Conventions
- **Base Path:** `/api/v1`
- **Authentication:** `Authorization: Bearer <jwt>`
- **Response Envelope:**
```json
{
  "success": true,
  "data": {},
  "message": "Optional message",
  "meta": {
    "page": 1,
    "limit": 12,
    "total": 40
  }
}
```
- **Error Envelope:**
```json
{
  "success": false,
  "message": "Human-readable error message",
  "errors": []
}
```

---

## 1. System & Configuration

### `GET /api/v1/health`
- **Auth:** Public
- **Response (`200`):** Service health, MongoDB status, and active public threshold configuration:
  `{ status: "ok", db: "connected", thresholds: { minConfirmVotes, minSupportVotes, minResolutionConfirmVotes, minUnresolvedFlags } }`

---

## 2. Authentication (`/api/v1/auth`)

### `POST /api/v1/auth/register`
- **Auth:** Public (rate-limited)
- **Body:** `{ name, email, password }` (always registers with `role: "citizen"`)
- **Response (`201`):** `{ user: { _id, name, email, role }, token }`
- **Errors:** `400` validation error, `409` email already exists.

### `POST /api/v1/auth/login`
- **Auth:** Public (rate-limited)
- **Body:** `{ email, password }`
- **Response (`200`):** `{ user: { _id, name, email, role }, token }`
- **Errors:** `401` invalid credentials.

### `GET /api/v1/auth/me`
- **Auth:** Required (`citizen` or `admin`)
- **Response (`200`):** `{ user: { _id, name, email, role, createdAt } }`

---

## 3. Complaints (`/api/v1/complaints`)

### `GET /api/v1/complaints`
- **Auth:** Public
- **Query Params:** `page`, `limit`, `status`, `category`, `search`, `trackingId`, `reporter`, `sort` (`recent | confirm | support`)
- **Response (`200`):** Paginated list of complaints with `meta`.

### `GET /api/v1/complaints/track/:trackingId`
- **Auth:** Public
- **Response (`200`):** Full complaint detail + complete `statusHistory`, `escalationHistory`, and `resolutionHistory` for the given `trackingId` (case-insensitive normalized).
- **Errors:** `404` tracking ID not found.

### `GET /api/v1/complaints/nearby`
- **Auth:** Public
- **Query Params:** `lat`, `lng`, `radiusMeters` (default `1000`, max `25000`)
- **Response (`200`):** GPS-tagged complaints within radius (using sparse `2dsphere` index).

### `POST /api/v1/complaints`
- **Auth:** Required (`citizen` or `admin`)
- **Content-Type:** `multipart/form-data`
- **Fields:**
  - `title`, `description`, `category`, `manualAddress` (required)
  - `lat`, `lng` (optional pair; if one is provided both must be valid coordinates)
  - `images` (optional/up to 3 files; `image/jpeg`, `image/png`, `image/webp`, `<= 5MB` each)
- **Behavior:**
  1. Validates payload and image files.
  2. Uploads images to Cloudinary.
  3. Generates unique `trackingId` (`CIV-YYYY-XXXXXX`).
  4. Saves complaint starting at `submitted` (`statusHistory[0]`) and immediately transitions atomically to `community_review` (`statusHistory[1]`).
- **Response (`201`):** Created complaint with `trackingId` and initial `statusHistory`.

### `GET /api/v1/complaints/:id`
- **Auth:** Optional (if authenticated, includes `userVotes: { confirmed: boolean, supported: boolean }` and `userResolutionVerdict` for current `verificationCycle`)
- **Response (`200`):** Complaint details, `statusHistory`, `escalationHistory`, `resolutionSummary`, `resolutionHistory`.

---

## 4. Community Verification Votes (`/api/v1/complaints/:id/votes`)

### `POST /api/v1/complaints/:id/votes/confirm`
### `POST /api/v1/complaints/:id/votes/support`
- **Auth:** Required (`citizen` or `admin`, rate-limited)
- **Rules Enforced:**
  1. Complaint must currently be in `community_review` (`409` otherwise).
  2. Voter must **not** be `complaint.reporter` (`403` self-voting forbidden).
  3. Duplicate vote of the same `type` by the same `user` is rejected (`409` already voted).
  4. `confirm` and `support` are strictly independent.
  5. After persisting vote and incrementing `confirmCount` or `supportCount`, checks:
     `confirmCount >= MIN_CONFIRM_VOTES && supportCount >= MIN_SUPPORT_VOTES`.
     If satisfied, atomically transitions `community_review -> admin_review`, appends `statusHistory`, sets `thresholdsReachedAt`, and creates an **idempotent** `AdminNotification` (`type: 'thresholds_reached'`, `cycle: 0`).
- **Response (`201`):** `{ complaint, vote, transitionedToAdminReview: boolean }`

---

## 5. Resolution Verification & Comments

### `GET /api/v1/complaints/:id/resolutions`
- **Auth:** Public
- **Query Params:** Optional `cycle` (defaults to all cycles returned grouped/ordered chronologically so complete history is visible)
- **Response (`200`):** `{ currentCycle, resolutionSummary, verifications }`

### `POST /api/v1/complaints/:id/resolutions`
- **Auth:** Required (`citizen` or `admin`)
- **Content-Type:** `multipart/form-data` or `application/json`
- **Fields:** `verdict` (`'confirmed_resolved' | 'flagged_unresolved'`), optional `note`, optional `proofImage` (JPEG/PNG/WEBP `<= 5MB`)
- **Rules Enforced:**
  1. Complaint must be in `awaiting_resolution_verification` (`409` otherwise).
  2. One vote per `{ complaint, user, cycle }` (`409` duplicate in current cycle).
  3. Updates `resolutionSummary` for current `verificationCycle`.
  4. Checks configurable resolution thresholds:
     - If `confirmedResolvedCount >= MIN_RESOLUTION_CONFIRM_VOTES`, creates idempotent `AdminNotification` (`type: 'resolution_ready'`, `cycle`).
     - If `flaggedUnresolvedCount >= MIN_UNRESOLVED_FLAGS`, creates idempotent `AdminNotification` (`type: 'resolution_disputed'`, `cycle`).
  5. **Does NOT auto-transition** status to `resolved` or `reopened`; Admin makes the final resolution decision.
- **Response (`201`):** `{ verification, resolutionSummary }`

### `GET /api/v1/complaints/:id/comments`
- **Auth:** Public
- **Response (`200`):** Chronological comments list.

### `POST /api/v1/complaints/:id/comments`
- **Auth:** Required
- **Body:** `{ body }`
- **Response (`201`):** Created comment (`isAdminNote: req.user.role === 'admin'`).

---

## 6. Admin Review, Escalation & Lifecycle Management (`/api/v1/admin`)

*(All routes require `protect` + `requireRole('admin')`. Non-admins receive `403`.)*

### `GET /api/v1/admin/notifications`
- **Query Params:** `isRead` (`true | false`), `page`, `limit`
- **Response (`200`):** `{ notifications, unreadCount }`

### `PATCH /api/v1/admin/notifications/:notificationId/read`
- **Response (`200`):** Updated notification (`isRead: true`, `readBy`, `readAt`).

### `GET /api/v1/admin/complaints`
- **Query Params:** `status`, `category`, `page`, `limit`
- **Response (`200`):** Filtered admin queue.

### `POST /api/v1/admin/complaints/:id/review`
- **Purpose:** Approve (escalate) or reject a complaint in `admin_review`.
- **Rules Enforced:** Complaint must currently be in `admin_review` (`409` if still in `community_review` or any other state).
- **Body (Approve -> `escalated`):**
  `{ decision: 'approve', authorityName, department?, contact?, officialReferenceNumber?, xPostUrl?, notes? }`
  - `xPostUrl`, if provided, must be a valid `https://` URL on `x.com` or `twitter.com`.
  - Appends to `escalationHistory`, sets `currentEscalation`, transitions `admin_review -> escalated`, appends `statusHistory`.
- **Body (Reject -> `rejected`):**
  `{ decision: 'reject', rejectionReason }`
  - Transitions `admin_review -> rejected`, appends `statusHistory`, stores `rejectionReason`.
- **Response (`200`):** Updated complaint.

### `PATCH /api/v1/admin/complaints/:id/escalation`
- **Purpose:** Record/update official reference number, authority info, or manually published X post URL for an `escalated`, `in_progress`, or `reopened` complaint.
- **Behavior:** Appends new entry to `escalationHistory` and updates `currentEscalation` (never erases prior escalation records).
- **Response (`200`):** Updated complaint.

### `PATCH /api/v1/admin/complaints/:id/status`
- **Purpose:** Perform controlled admin lifecycle transitions validated by `lifecycleService`.
- **Body:** `{ toStatus, note?, escalation?: { authorityName, department?, contact?, officialReferenceNumber?, xPostUrl?, notes? } }`
- **Allowed Transitions:**
  - `escalated -> in_progress`
  - `escalated -> awaiting_resolution_verification`
  - `in_progress -> awaiting_resolution_verification`
  - `awaiting_resolution_verification -> resolved` *(Admin final resolution decision; archives current cycle in `resolutionHistory`)*
  - `awaiting_resolution_verification -> reopened` *(Admin reopens disputed resolution; archives current cycle in `resolutionHistory`, preserves all `ResolutionVerification` records, increments `verificationCycle`, resets `resolutionSummary` for the new cycle)*
  - `reopened -> escalated` *(appends `escalationHistory`)*
  - `reopened -> in_progress`
  - `reopened -> awaiting_resolution_verification`
- **Errors:** `400`/`409` if transition is not permitted from the complaint's current state; `403` if caller is not `admin`.
- **Response (`200`):** Updated complaint with full preserved histories.

### `GET /api/v1/admin/stats`
- **Response (`200`):** Aggregated counts by `status`, `category`, and unread notification count.

