import { asyncHandler } from '../utils/asyncHandler.js';
import {
  castResolutionVote,
  decideResolution,
  getMyResolutionState,
  getResolutionCounts,
  listResolutionRecords,
  submitResolution,
} from '../services/resolutionService.js';

export const submitResolutionHandler = asyncHandler(async (req, res) => {
  const complaint = await submitResolution({
    complaintId: req.params.id,
    admin: req.user,
    payload: req.body,
    files: req.files || [],
  });

  res.status(200).json({
    success: true,
    data: { complaint },
    message: 'Complaint marked as awaiting resolution verification',
  });
});

export const confirmResolutionHandler = asyncHandler(async (req, res) => {
  const complaint = await castResolutionVote({
    complaintId: req.params.id,
    user: req.user,
    decision: 'confirm_resolved',
  });

  res.status(201).json({
    success: true,
    data: { complaint },
    message: 'Resolution confirmed',
  });
});

export const flagUnresolvedHandler = asyncHandler(async (req, res) => {
  const complaint = await castResolutionVote({
    complaintId: req.params.id,
    user: req.user,
    decision: 'flag_unresolved',
    note: req.body.note,
    files: req.files || [],
  });

  res.status(201).json({
    success: true,
    data: { complaint },
    message: 'Unresolved issue flagged',
  });
});

export const getResolutionCountsHandler = asyncHandler(async (req, res) => {
  const counts = await getResolutionCounts(req.params.id);

  res.status(200).json({
    success: true,
    data: { counts },
  });
});

export const getMyResolutionStateHandler = asyncHandler(async (req, res) => {
  const state = await getMyResolutionState(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    data: { state },
  });
});

export const listResolutionRecordsHandler = asyncHandler(async (req, res) => {
  const records = await listResolutionRecords(req.params.id);

  res.status(200).json({
    success: true,
    data: { records },
  });
});

export const decideResolutionHandler = asyncHandler(async (req, res) => {
  const complaint = await decideResolution({
    complaintId: req.params.id,
    admin: req.user,
    decision: req.body.decision,
    reason: req.body.reason,
  });

  res.status(200).json({
    success: true,
    data: { complaint },
    message:
      req.body.decision === 'resolved'
        ? 'Complaint marked resolved'
        : 'Complaint reopened',
  });
});
