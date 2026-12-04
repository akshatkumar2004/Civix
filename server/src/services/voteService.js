import { Complaint } from '../models/Complaint.js';
import { Vote } from '../models/Vote.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

const VOTE_TYPE_FIELD = {
  confirm: 'confirmCount',
  support: 'supportCount',
};

/**
 * Return the current user's vote state for a complaint (`confirm`/`support`).
 */
export async function getMyVotes(complaintId, userId) {
  const [confirm, support] = await Promise.all([
    Vote.exists({ complaint: complaintId, user: userId, type: 'confirm' }),
    Vote.exists({ complaint: complaintId, user: userId, type: 'support' }),
  ]);

  return {
    confirmed: Boolean(confirm),
    supported: Boolean(support),
  };
}

/**
 * Persist an idempotent `thresholds_reached` notification. The unique
 * `eventKey` (backed by a unique index) makes this race-safe: concurrent
 * callers that both cross a threshold can only ever create one notification.
 */
async function ensureThresholdNotification(complaint) {
  const eventKey = `thresholds:${complaint._id}:0`;
  try {
    await AdminNotification.create({
      complaint: complaint._id,
      trackingId: complaint.trackingId,
      type: 'thresholds_reached',
      cycle: 0,
      title: 'Community thresholds reached',
      message:
        `"${complaint.title}" reached ${complaint.confirmCount} ` +
        `confirmations and ${complaint.supportCount} supports ` +
        `and now requires admin review.`,
      eventKey,
    });
  } catch (error) {
    // Duplicate key means another concurrent request already created the
    // notification — that is exactly the idempotency we want.
    if (error?.code !== 11000) {
      throw error;
    }
  }
}

/**
 * Cast a `confirm` or `support` vote. Voter identity is derived exclusively
 * from the authenticated session (`user`), never from client input.
 *
 * Concurrency safety:
 *  - No duplicate votes: enforced by the unique index `{ complaint, user,
 *    type }` on `Vote` (a concurrent duplicate surfaces as E11000 → 409).
 *  - Single transition: `community_review -> admin_review` is performed with a
 *    guarded `findOneAndUpdate({ _id, status: 'community_review' }, ...)` so
 *    only one of several concurrent threshold-crossing votes can win.
 *  - Single notification: enforced by the unique `eventKey` upsert above.
 */
export async function castVote({ complaintId, user, type }) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  if (complaint.status !== 'community_review') {
    throw new AppError(
      'Voting is closed for this complaint — it is no longer in community review',
      409
    );
  }

  if (complaint.reporter.equals(user._id)) {
    throw new AppError('You cannot vote on your own complaint', 403);
  }

  // Persist the vote. The unique index rejects duplicates (including races).
  let vote;
  try {
    vote = await Vote.create({ complaint: complaintId, user: user._id, type });
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError('You have already cast this vote', 409);
    }
    throw error;
  }

  const countField = VOTE_TYPE_FIELD[type];
  await Complaint.updateOne({ _id: complaintId }, { $inc: { [countField]: 1 } });

  const updated = await Complaint.findById(complaintId);
  const minConfirm = env.thresholds.minConfirmVotes;
  const minSupport = env.thresholds.minSupportVotes;

  let transitionedToAdminReview = false;

  const thresholdsMet =
    updated.confirmCount >= minConfirm && updated.supportCount >= minSupport;

  if (thresholdsMet && updated.status === 'community_review') {
    // Guarded atomic transition: only one concurrent caller matches the
    // `status: 'community_review'` predicate, so the transition runs exactly
    // once even if several votes cross the threshold simultaneously.
    const next = await Complaint.findOneAndUpdate(
      { _id: complaintId, status: 'community_review' },
      {
        $set: { status: 'admin_review', thresholdsReachedAt: new Date() },
        $push: {
          statusHistory: {
            fromStatus: 'community_review',
            toStatus: 'admin_review',
            changedBy: user._id,
            actorRole: 'system',
            reason: 'Community verification thresholds reached — requires admin review',
            changedAt: new Date(),
          },
        },
      },
      { new: true }
    );

    if (next) {
      transitionedToAdminReview = true;
      await ensureThresholdNotification(next);
      return { complaint: next, vote, transitionedToAdminReview };
    }
  }

  return { complaint: updated, vote, transitionedToAdminReview };
}
