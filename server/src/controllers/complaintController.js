import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createComplaint,
  getComplaintById,
  getComplaintByTrackingId,
  getNearbyComplaints,
  listComplaints,
  listMyComplaints,
} from '../services/complaintService.js';

export const createComplaintHandler = asyncHandler(async (req, res) => {
  const complaint = await createComplaint({
    user: req.user,
    payload: req.body,
    files: req.files || [],
  });

  res.status(201).json({
    success: true,
    data: { complaint },
    message: 'Complaint submitted successfully',
  });
});

export const listMyComplaintsHandler = asyncHandler(async (req, res) => {
  const result = await listMyComplaints(req.user._id, req.query);

  res.status(200).json({
    success: true,
    data: { complaints: result.items },
    meta: result.meta,
  });
});

export const listComplaintsHandler = asyncHandler(async (req, res) => {
  const result = await listComplaints(req.query);

  res.status(200).json({
    success: true,
    data: { complaints: result.items },
    meta: result.meta,
  });
});

export const getComplaintByTrackingIdHandler = asyncHandler(async (req, res) => {
  const complaint = await getComplaintByTrackingId(req.params.trackingId);

  res.status(200).json({
    success: true,
    data: { complaint },
  });
});

export const getComplaintByIdHandler = asyncHandler(async (req, res) => {
  const complaint = await getComplaintById(req.params.id);

  res.status(200).json({
    success: true,
    data: { complaint },
  });
});

export const getNearbyComplaintsHandler = asyncHandler(async (req, res) => {
  const complaints = await getNearbyComplaints(req.query);

  res.status(200).json({
    success: true,
    data: { complaints },
  });
});
