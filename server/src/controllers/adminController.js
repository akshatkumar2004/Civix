import { asyncHandler } from '../utils/asyncHandler.js';
import {
  addEscalationUpdate,
  approveComplaint,
  listCommunityReviewQueue,
  listNotifications,
  markNotificationRead,
  rejectComplaint,
  updateComplaintStatus,
} from '../services/adminService.js';

export const listNotificationsHandler = asyncHandler(async (req, res) => {
  const result = await listNotifications(req.query);

  res.status(200).json({
    success: true,
    data: { notifications: result.notifications, unreadCount: result.unreadCount },
    meta: result.meta,
  });
});

export const markNotificationReadHandler = asyncHandler(async (req, res) => {
  const notification = await markNotificationRead(req.params.notificationId, req.user);

  res.status(200).json({
    success: true,
    data: { notification },
  });
});

export const listCommunityReviewQueueHandler = asyncHandler(async (req, res) => {
  const result = await listCommunityReviewQueue(req.query);

  res.status(200).json({
    success: true,
    data: { complaints: result.items },
    meta: result.meta,
  });
});

export const reviewComplaintHandler = asyncHandler(async (req, res) => {
  const { decision } = req.body;
  const { id } = req.params;

  const complaint =
    decision === 'approve'
      ? await approveComplaint({ complaintId: id, admin: req.user, payload: req.body })
      : await rejectComplaint({ complaintId: id, admin: req.user, payload: req.body });

  res.status(200).json({
    success: true,
    data: { complaint },
    message:
      decision === 'approve'
        ? 'Complaint approved and escalated'
        : 'Complaint rejected',
  });
});

export const escalationUpdateHandler = asyncHandler(async (req, res) => {
  const complaint = await addEscalationUpdate({
    complaintId: req.params.id,
    admin: req.user,
    payload: req.body,
  });

  res.status(200).json({
    success: true,
    data: { complaint },
    message: 'Escalation updated',
  });
});

export const adminStatusUpdateHandler = asyncHandler(async (req, res) => {
  const complaint = await updateComplaintStatus({
    complaintId: req.params.id,
    admin: req.user,
    toStatus: req.body.toStatus,
    note: req.body.note,
  });

  res.status(200).json({
    success: true,
    data: { complaint },
    message: 'Complaint status updated',
  });
});
