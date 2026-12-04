import { z } from 'zod';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
} from '../models/Complaint.js';

const objectId = z.string().regex(
  /^[0-9a-fA-F]{24}$/,
  'Invalid resource identifier'
);

const maybeNumber = (min, max) =>
  z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.coerce.number().min(min).max(max)
  );

export const createComplaintSchema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().min(10).max(2000),
    category: z.enum(COMPLAINT_CATEGORIES),
    manualAddress: z.string().trim().min(5).max(300),
    lat: maybeNumber(-90, 90).optional(),
    lng: maybeNumber(-180, 180).optional(),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.lat !== undefined;
    const hasLng = data.lng !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['location'],
        message: 'Both lat and lng must be provided together',
      });
    }
  });

export const listComplaintsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  status: z.enum(COMPLAINT_STATUSES).optional(),
  category: z.enum(COMPLAINT_CATEGORIES).optional(),
  search: z.string().trim().max(200).optional(),
  trackingId: z.string().trim().max(40).optional(),
  reporter: objectId.optional(),
  sort: z.enum(['recent', 'confirm', 'support']).default('recent'),
});

export const nearbyComplaintsSchema = z.object({
  lat: maybeNumber(-90, 90),
  lng: maybeNumber(-180, 180),
  radiusMeters: z.coerce.number().min(1).max(25000).default(1000),
});

export const complaintIdParamsSchema = z.object({
  id: objectId,
});

export const trackingIdParamsSchema = z.object({
  trackingId: z.string().trim().min(1).max(40),
});
