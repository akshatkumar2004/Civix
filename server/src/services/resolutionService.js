import { Complaint } from '../models/Complaint.js';
import { ResolutionVerification } from '../models/ResolutionVerification.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';
import { cleanupUploadedImages, uploadImage } from './cloudinaryService.js';

const RESOLUTION_SOURCE_STATUSES = ['escalated', 'in_progress', 'reopened'];
const RESOLUTION_AWAITING_STATUS = 'awaiting_resolution_verification';

/**
 * Idempotent, cycle-scoped admin notification. A unique `eventKey` that
 * includes the verification cycle guarantees each threshold can produce only
 * one notification per cycle, even under concurrent requests. The unique index
 * on `{ complaint, type, cycle }` and the unique `eventKey` enforce this at the
 * database level.
 */
async function ensureResolutionNotification(complaint, type, cycle) {
  const eventKey = `${type}:${complaint._id}:${cycle}`;
  const { title, message } =
    type === 'resolution_ready'
      ? {
        title: 'Resolution confirmation threshold reached',
        message:
          `"${complaint.title}" reached ` +
          `${complaint.resolutionSummary.confirmedResolvedCount} ` +
          `resolution confirmations in cycle ${cycle}. ` +
          `Review the resolution and make a final decision.`,
      }
      : {
        title: 'Unresolved dispute reported',
        message:
          `"${complaint.title}" received ` +
          `${complaint.resolutionSummary.flaggedUnresolvedCount} ` +
          `unresolved flags in cycle ${cycle}. ` +
          `Review the dispute and make a final decision.`,
      };

  try {
    await AdminNotification.create({
      complaint: complaint._id,
      trackingId: complaint.trackingId,
      type,
      cycle,
      title,
      message,
      eventKey,
    });
  } catch (error) {
    // Duplicate key means a concurrent request already created the
    // notification — exactly the idempotency we want.
    if (error?.code !== 11000) {
      throw error;
    }
  }
}

async function uploadEvidence(files) {
  if (!files || files.length === 0) {
    return [];
  }
  const uploaded = [];
  try {
    for (const file of files) {
      uploaded.push(await uploadImage(file));
    }
  } catch (error) {
    await cleanupUploadedImages(uploaded);
    throw new AppError('Failed to upload one or more evidence images', 500);
  }
  return uploaded;
}

/**
 * Admin marks an escalated/in-progress complaint as reported resolved,
 * transitioning it to `awaiting_resolution_verification`. Requires a summary;
 * evidence photos, work date and remarks are optional. The report is stored on
 * `currentResolutionReport`, and the transition is appended to `statusHistory`.
 * `escalationHistory` is never touched.
 */
export async function submitResolution({ complaintId, admin, payload, files = [] }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  if (!RESOLUTION_SOURCE_STATUSES.includes(complaint.status)) {
    throw new AppError(
      'Only escalated or in-progress complaints can be marked resolved',
      409
    );
  }

  const evidenceImages = await uploadEvidence(files);
  const now = new Date();

  const report = {
    summary: payload.summary,
    workCompletedAt: payload.workCompletedAt ? new Date(payload.workCompletedAt) : undefined,
    notes: payload.notes || '',
    evidenceImages,
    submittedBy: admin._id,
    submittedAt: now,
  };

  try {
    return await Complaint.findByIdAndUpdate(
      complaintId,
      {
        $set: {
          status: RESOLUTION_AWAITING_STATUS,
          currentResolutionReport: report,
        },
        $push: {
          statusHistory: {
            fromStatus: complaint.status,
            toStatus: RESOLUTION_AWAITING_STATUS,
            changedBy: admin._id,
            actorRole: 'admin',
            reason: payload.summary.slice(0, 500),
            changedAt: now,
          },
        },
      },
      { new: true }
    );
  } catch (error) {
    if (evidenceImages.length > 0) {
      await cleanupUploadedImages(evidenceImages);
    }
    throw error;
  }
}

/**
 * Citizen resolution vote. Identity comes exclusively from the authenticated
 * session. A response is only accepted while the complaint is awaiting
 * resolution verification; duplicates within a cycle are rejected by the unique
 * index `{ complaint, user, verificationCycle }`. Counts are incremented
 * server-side (never trusted from the client), and the active cycle's counts
 * are the only ones considered.
 */
export async function castResolutionVote({
  complaintId,
  user,
  decision,
  note,
  files = [],
}) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  if (complaint.status !== RESOLUTION_AWAITING_STATUS) {
    throw new AppError(
      'This complaint is not awaiting resolution verification',
      409
    );
  }

  const cycle = complaint.verificationCycle;
  const evidenceImages = await uploadEvidence(files);

  try {
    await ResolutionVerification.create({
      complaint: complaintId,
      user: user._id,
      verificationCycle: cycle,
      decision,
      note: note || '',
      evidenceImages,
    });
  } catch (error) {
    if (evidenceImages.length > 0) {
      await cleanupUploadedImages(evidenceImages);
    }
    if (error?.code === 11000) {
      throw new AppError('You have already responded in this verification cycle', 409);
    }
    throw error;
  }

  const countField =
    decision === 'confirm_resolved'
      ? 'confirmedResolvedCount'
      : 'flaggedUnresolvedCount';

  await Complaint.updateOne(
    { _id: complaintId },
    { $inc: { [`resolutionSummary.${countField}`]: 1 } }
  );

  const updated = await Complaint.findById(complaintId);
  const summary = updated.resolutionSummary || {};
  const actual =
    decision === 'confirm_resolved'
      ? summary.confirmedResolvedCount || 0
      : summary.flaggedUnresolvedCount || 0;

  const threshold =
    decision === 'confirm_resolved'
      ? env.thresholds.minResolutionConfirmVotes
      : env.thresholds.minUnresolvedFlags;

  if (actual >= threshold) {
    const type =
      decision === 'confirm_resolved' ? 'resolution_ready' : 'resolution_disputed';
    await ensureResolutionNotification(updated, type, cycle);
  }

  return updated;
}

export async function listResolutionRecords(complaintId) {
  const complaint = await Complaint.findById(complaintId).select('_id');
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }
  const records = await ResolutionVerification.find({ complaint: complaintId })
    .sort({ verificationCycle: 1, createdAt: 1 })
    .select('verificationCycle decision note evidenceImages createdAt');
  return records;
}

export async function getResolutionCounts(complaintId) {
  const complaint = await Complaint.findById(complaintId).select(
    'verificationCycle resolutionSummary'
  );
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }
  const summary = complaint.resolutionSummary || {};
  return {
    cycle: complaint.verificationCycle,
    confirmedResolvedCount: summary.confirmedResolvedCount || 0,
    flaggedUnresolvedCount: summary.flaggedUnresolvedCount || 0,
  };
}

export async function getMyResolutionState(complaintId, userId) {
  const complaint = await Complaint.findById(complaintId).select('verificationCycle');
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }
  const record = await ResolutionVerification.findOne({
    complaint: complaintId,
    user: userId,
    verificationCycle: complaint.verificationCycle,
  });
  return {
    responded: Boolean(record),
    decision: record?.decision || null,
  };
}

/**
 * Admin final decision. `resolved` requires the configured minimum number of
 * confirmations; `reopened` requires a reason, archives the cycle summary into
 * `resolutionHistory` and increments `verificationCycle` (resetting the active
 * counts for the next cycle). All previous verification records and history
 * are preserved.
 */
export async function decideResolution({ complaintId, admin, decision, reason }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  if (complaint.status !== RESOLUTION_AWAITING_STATUS) {
    throw new AppError('Complaint is not awaiting resolution verification', 409);
  }

  const cycle = complaint.verificationCycle;
  const summary = complaint.resolutionSummary || {};
  const confirmed = summary.confirmedResolvedCount || 0;
  const flagged = summary.flaggedUnresolvedCount || 0;
  const now = new Date();

  const historyEntry = {
    cycle,
    confirmedResolvedCount: confirmed,
    flaggedUnresolvedCount: flagged,
    decidedBy: admin._id,
  };

  if (decision === 'resolved') {
    if (confirmed < env.thresholds.minResolutionConfirmVotes) {
      throw new AppError(
        `Requires at least ${env.thresholds.minResolutionConfirmVotes} ` +
        `confirmations to mark resolved`,
        409
      );
    }
    historyEntry.outcome = 'resolved';
    historyEntry.note = reason || '';

    return Complaint.findByIdAndUpdate(
      complaintId,
      {
        $set: { status: 'resolved' },
        $push: {
          resolutionHistory: historyEntry,
          statusHistory: {
            fromStatus: RESOLUTION_AWAITING_STATUS,
            toStatus: 'resolved',
            changedBy: admin._id,
            actorRole: 'admin',
            reason: reason || 'Marked resolved',
            changedAt: now,
          },
        },
      },
      { new: true }
    );
  }

  if (!reason || !reason.trim()) {
    throw new AppError('A reason is required to reopen a complaint', 400);
  }
  historyEntry.outcome = 'reopened';
  historyEntry.note = reason;

  return Complaint.findByIdAndUpdate(
    complaintId,
    {
      $set: {
        status: 'reopened',
        verificationCycle: cycle + 1,
        resolutionSummary: { confirmedResolvedCount: 0, flaggedUnresolvedCount: 0 },
      },
      $push: {
        resolutionHistory: historyEntry,
        statusHistory: {
          fromStatus: RESOLUTION_AWAITING_STATUS,
          toStatus: 'reopened',
          changedBy: admin._id,
          actorRole: 'admin',
          reason,
          changedAt: now,
        },
      },
    },
    { new: true }
  );
}
