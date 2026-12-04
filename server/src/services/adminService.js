import { AdminNotification } from '../models/AdminNotification.js';
import { Complaint } from '../models/Complaint.js';
import { AppError } from '../utils/AppError.js';

const ACTIVE_ESCALATION_STATUSES = ['escalated', 'in_progress', 'reopened'];

export async function listNotifications({ isRead, page = 1, limit = 20 }) {
  const filter = {};
  if (isRead !== undefined) {
    filter.isRead = isRead === true || isRead === 'true';
  }

  const [notifications, unreadCount, total] = await Promise.all([
    AdminNotification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AdminNotification.countDocuments({ isRead: false }),
    AdminNotification.countDocuments(filter),
  ]);

  return {
    notifications,
    unreadCount,
    meta: { page, limit, total },
  };
}

export async function markNotificationRead(notificationId, admin) {
  const notification = await AdminNotification.findByIdAndUpdate(
    notificationId,
    {
      $set: {
        isRead: true,
        readBy: admin._id,
        readAt: new Date(),
      },
    },
    { new: true }
  );

  if (!notification) {
    throw new AppError('Notification not found', 404);
  }

  return notification;
}

/**
 * Admin review queue: complaints that have passed community thresholds and now
 * sit in `admin_review` awaiting the admin's manual review decision.
 */
export async function listCommunityReviewQueue({
  page = 1,
  limit = 20,
  category,
  search,
  submittedFrom,
  submittedTo,
} = {}) {
  const filter = { status: 'admin_review' };

  if (category) {
    filter.category = category;
  }

  if (search && search.trim()) {
    const term = search.trim();
    filter.$or = [
      { manualAddress: { $regex: term, $options: 'i' } },
      { title: { $regex: term, $options: 'i' } },
      { description: { $regex: term, $options: 'i' } },
    ];
  }

  if (submittedFrom || submittedTo) {
    filter.createdAt = {};
    if (submittedFrom) {
      filter.createdAt.$gte = submittedFrom;
    }
    if (submittedTo) {
      filter.createdAt.$lte = submittedTo;
    }
  }

  const [items, total] = await Promise.all([
    Complaint.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Complaint.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

/**
 * Approve a complaint in `admin_review`: transition `admin_review -> escalated`,
 * append an `escalationHistory` entry, set `currentEscalation`, and record the
 * status change in `statusHistory`. Only the authenticated admin identity is
 * recorded; caller-supplied admin ids are never trusted.
 */
export async function approveComplaint({ complaintId, admin, payload }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }
  if (complaint.status !== 'admin_review') {
    throw new AppError(
      'Only complaints in admin review can be approved',
      409
    );
  }

  const now = new Date();
  const escalationEntry = {
    authorityName: payload.authorityName,
    department: payload.department,
    contact: payload.contact || '',
    officialReferenceNumber: payload.officialReferenceNumber || '',
    xPostUrl: payload.xPostUrl || '',
    notes: payload.notes || '',
    escalatedBy: admin._id,
    escalatedAt: now,
  };

  const updated = await Complaint.findByIdAndUpdate(
    complaintId,
    {
      $set: {
        status: 'escalated',
        currentEscalation: escalationEntry,
      },
      $push: {
        escalationHistory: escalationEntry,
        statusHistory: {
          fromStatus: 'admin_review',
          toStatus: 'escalated',
          changedBy: admin._id,
          actorRole: 'admin',
          reason: payload.notes || 'Approved for authority escalation',
          changedAt: now,
        },
      },
    },
    { new: true }
  );

  return updated;
}

/**
 * Reject a complaint in `admin_review`: transition `admin_review -> rejected`
 * with a mandatory reason, and record the status change plus rejection reason.
 */
export async function rejectComplaint({ complaintId, admin, payload }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }
  if (complaint.status !== 'admin_review') {
    throw new AppError(
      'Only complaints in admin review can be rejected',
      409
    );
  }

  const now = new Date();
  const updated = await Complaint.findByIdAndUpdate(
    complaintId,
    {
      $set: {
        status: 'rejected',
        rejectionReason: payload.rejectionReason,
      },
      $push: {
        statusHistory: {
          fromStatus: 'admin_review',
          toStatus: 'rejected',
          changedBy: admin._id,
          actorRole: 'admin',
          reason: payload.rejectionReason,
          changedAt: now,
        },
      },
    },
    { new: true }
  );

  return updated;
}

/**
 * Append an escalation update to an already-escalated complaint and update
 * `currentEscalation`. The history is strictly append-only; prior entries are
 * never overwritten or erased.
 */
export async function addEscalationUpdate({ complaintId, admin, payload }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  if (!ACTIVE_ESCALATION_STATUSES.includes(complaint.status)) {
    throw new AppError(
      'Escalation updates only apply to escalated complaints',
      409
    );
  }

  const previous = complaint.currentEscalation || {};
  const now = new Date();
  const entry = {
    authorityName: payload.authorityName || previous.authorityName,
    department: payload.department || previous.department,
    contact: payload.contact ?? previous.contact ?? '',
    officialReferenceNumber:
      payload.officialReferenceNumber ?? previous.officialReferenceNumber ?? '',
    xPostUrl: payload.xPostUrl ?? previous.xPostUrl ?? '',
    notes: payload.notes || '',
    escalatedBy: admin._id,
    escalatedAt: now,
  };

  const updated = await Complaint.findByIdAndUpdate(
    complaintId,
    {
      $set: { currentEscalation: entry },
      $push: { escalationHistory: entry },
    },
    { new: true }
  );

  return updated;
}

/**
 * Perform a controlled admin lifecycle transition. Currently only
 * `escalated -> in_progress` is exposed for Phase 4; the transition is
 * validated centrally and recorded append-only in `statusHistory`.
 */
export async function updateComplaintStatus({
  complaintId,
  admin,
  toStatus,
  note,
}) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  let allowed = false;
  if (toStatus === 'in_progress') {
    allowed = complaint.status === 'escalated' || complaint.status === 'reopened';
  }

  if (!allowed) {
    throw new AppError(
      `Cannot transition from ${complaint.status} to ${toStatus}`,
      409
    );
  }

  const now = new Date();
  const updated = await Complaint.findByIdAndUpdate(
    complaintId,
    {
      $set: { status: toStatus },
      $push: {
        statusHistory: {
          fromStatus: complaint.status,
          toStatus,
          changedBy: admin._id,
          actorRole: 'admin',
          reason: note || '',
          changedAt: now,
        },
      },
    },
    { new: true }
  );

  return updated;
}
