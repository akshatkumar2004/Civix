# Civix — Database Schema Specification (MongoDB + Mongoose)

All collections reside in MongoDB Atlas (M0 Free Tier) and use Mongoose `timestamps: true` where applicable.

---

## 1. `users` (`User`)

| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `_id` | ObjectId | Auto | Primary key |
| `name` | String | Required, trimmed, `minlength: 2`, `maxlength: 80` | Display name |
| `email` | String | Required, unique, lowercase, trimmed | Indexed uniquely |
| `passwordHash` | String | Required, `select: false` | `bcryptjs` hash; never returned in API payloads |
| `role` | String | Enum: `['citizen', 'admin']`, default `'citizen'` | RBAC role |
| `createdAt` | Date | Auto | Timestamp |
| `updatedAt` | Date | Auto | Timestamp |

**Indexes:**
- `{ email: 1 }` (`unique: true`)

---

## 2. `complaints` (`Complaint`)

| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `_id` | ObjectId | Auto | Primary key |
| `trackingId` | String | Required, unique, immutable | Format `CIV-YYYY-XXXXXX` |
| `title` | String | Required, trimmed, `minlength: 5`, `maxlength: 120` | Issue summary |
| `description` | String | Required, trimmed, `minlength: 10`, `maxlength: 2000` | Detailed report |
| `category` | String | Enum: `['water', 'electricity', 'roads', 'garbage', 'drainage', 'streetlights', 'other']` | Required |
| `status` | String | Enum: `['submitted', 'community_review', 'admin_review', 'escalated', 'in_progress', 'awaiting_resolution_verification', 'resolved', 'rejected', 'reopened']`, default `'submitted'` | Controlled by `lifecycleService` |
| `manualAddress` | String | Required, trimmed, `minlength: 5`, `maxlength: 300` | Street/landmark address |
| `location` | GeoJSON Point | Optional `{ type: 'Point', coordinates: [lng, lat] }` | Omitted if GPS not provided |
| `images` | Array | `[{ url: String, publicId: String }]`, max 3 | Cloudinary assets |
| `reporter` | ObjectId | Ref `'User'`, required | Complaint author |
| `confirmCount` | Number | Default `0`, min `0` | Independent Confirm Issue count |
| `supportCount` | Number | Default `0`, min `0` | Independent Support Issue count |
| `thresholdsReachedAt` | Date | Optional | Timestamp when both community thresholds were first met |
| `commentCount` | Number | Default `0`, min `0` | Cached comment count |
| `verificationCycle` | Number | Default `1`, min `1` | Increments each time complaint transitions `awaiting_resolution_verification -> reopened` |
| `resolutionSummary` | Object | `{ confirmedResolvedCount: Number (0), flaggedUnresolvedCount: Number (0) }` | Counts for current `verificationCycle` |
| `resolutionHistory` | Array | `[{ cycle, confirmedResolvedCount, flaggedUnresolvedCount, outcome, decidedBy, note, decidedAt }]` | Archived cycle summaries on `resolved` or `reopened` |
| `currentEscalation` | Object | Optional `{ authorityName, department, contact, officialReferenceNumber, xPostUrl, notes, escalatedBy, escalatedAt }` | Latest escalation snapshot |
| `escalationHistory` | Array | `[{ authorityName, department, contact, officialReferenceNumber, xPostUrl, notes, escalatedBy, escalatedAt }]` | Strictly append-only |
| `statusHistory` | Array | `[{ fromStatus, toStatus, changedBy, actorRole, reason, changedAt }]` | Strictly append-only (`fromStatus: null` on initial `submitted`) |
| `rejectionReason` | String | Optional, `maxlength: 500` | Populated when `status === 'rejected'` |
| `createdAt` | Date | Auto | Timestamp |
| `updatedAt` | Date | Auto | Timestamp |

**Indexes:**
- `{ trackingId: 1 }` (`unique: true`)
- `{ location: '2dsphere' }` (`sparse: true` — allows complaints without GPS coordinates)
- `{ status: 1, category: 1, createdAt: -1 }`
- `{ reporter: 1, createdAt: -1 }`
- Text index `{ trackingId: 'text', title: 'text', description: 'text', manualAddress: 'text' }`

---

## 3. `votes` (`Vote`)

Stores independent `confirm` and `support` community verification actions.

| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `_id` | ObjectId | Auto | Primary key |
| `complaint` | ObjectId | Ref `'Complaint'`, required | Target complaint |
| `user` | ObjectId | Ref `'User'`, required | Voter (must NOT equal `complaint.reporter`) |
| `type` | String | Enum: `['confirm', 'support']`, required | Independent vote action |
| `createdAt` | Date | Auto | Timestamp |

**Indexes:**
- `{ complaint: 1, user: 1, type: 1 }` (`unique: true` — prevents duplicate votes per action while allowing one `confirm` and one `support` per user)

---

## 4. `resolutionverifications` (`ResolutionVerification`)

Stores citizen resolution checks per verification cycle. Records from previous cycles are **never deleted** when a complaint is reopened.

| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `_id` | ObjectId | Auto | Primary key |
| `complaint` | ObjectId | Ref `'Complaint'`, required | Target complaint |
| `user` | ObjectId | Ref `'User'`, required | Verifying citizen |
| `cycle` | Number | Required, min `1` | Snapshot of `complaint.verificationCycle` |
| `verdict` | String | Enum: `['confirmed_resolved', 'flagged_unresolved']`, required | Resolution verdict |
| `note` | String | Optional, trimmed, `maxlength: 500` | Citizen observation |
| `proofImage` | Object | Optional `{ url: String, publicId: String }` | Optional verification photo |
| `createdAt` | Date | Auto | Timestamp |

**Indexes:**
- `{ complaint: 1, user: 1, cycle: 1 }` (`unique: true` — one verdict per user per cycle; preserves all previous cycles across reopens)
- `{ complaint: 1, cycle: 1, createdAt: -1 }`

---

## 5. `adminnotifications` (`AdminNotification`)

Idempotent notification records triggered when configurable thresholds are reached.

| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `_id` | ObjectId | Auto | Primary key |
| `complaint` | ObjectId | Ref `'Complaint'`, required | Target complaint |
| `trackingId` | String | Required | Denormalized tracking ID |
| `type` | String | Enum: `['thresholds_reached', 'resolution_ready', 'resolution_disputed']`, required | Notification kind |
| `cycle` | Number | Required, default `0` | `0` for `thresholds_reached`; `complaint.verificationCycle` for resolution notifications |
| `message` | String | Required | Human-readable summary |
| `isRead` | Boolean | Default `false` | Admin read state |
| `readBy` | ObjectId | Ref `'User'`, optional | Admin who read it |
| `readAt` | Date | Optional | Read timestamp |
| `createdAt` | Date | Auto | Timestamp |

**Indexes:**
- `{ complaint: 1, type: 1, cycle: 1 }` (`unique: true` — guarantees idempotent notification creation even under concurrent requests)
- `{ isRead: 1, createdAt: -1 }`

---

## 6. `comments` (`Comment`)

| Field | Type | Constraints / Default | Notes |
|---|---|---|---|
| `_id` | ObjectId | Auto | Primary key |
| `complaint` | ObjectId | Ref `'Complaint'`, required | Target complaint |
| `author` | ObjectId | Ref `'User'`, required | Comment author |
| `body` | String | Required, trimmed, `minlength: 1`, `maxlength: 1000` | Comment text |
| `isAdminNote` | Boolean | Default `false` | `true` when author role is `'admin'` |
| `createdAt` | Date | Auto | Timestamp |
| `updatedAt` | Date | Auto | Timestamp |

**Indexes:**
- `{ complaint: 1, createdAt: 1 }`

