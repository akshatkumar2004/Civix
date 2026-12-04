import { z } from 'zod';
import { COMPLAINT_CATEGORIES } from '../models/Complaint.js';

const objectId = z.string().regex(
  /^[0-9a-fA-F]{24}$/,
  'Invalid resource identifier'
);

/**
 * Validate an HTTPS URL on an approved X/Twitter hostname.
 */
const xUrl = z
  .string()
  .trim()
  .refine((value) => {
    let url;
    try {
      url = new URL(value);
    } catch {
      return false;
    }
    if (url.protocol !== 'https:') {
      return false;
    }
    const host = url.hostname.toLowerCase();
    return (
      host === 'x.com' ||
      host === 'twitter.com' ||
      host.endsWith('.x.com') ||
      host.endsWith('.twitter.com')
    );
  }, { message: 'Must be an HTTPS link on x.com or twitter.com' })
  .optional();

export const notificationsQuerySchema = z.object({
  isRead: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminQueueQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  category: z.enum(COMPLAINT_CATEGORIES).optional(),
  search: z.string().trim().max(200).optional(),
  submittedFrom: z.coerce.date().optional(),
  submittedTo: z.coerce.date().optional(),
});

export const complaintReviewSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    // Approve fields
    authorityName: z.string().trim().min(2).max(120).optional(),
    department: z.string().trim().min(2).max(120).optional(),
    contact: z.string().trim().max(200).optional(),
    officialReferenceNumber: z.string().trim().max(120).optional(),
    xPostUrl: xUrl,
    notes: z.string().trim().max(1000).optional(),
    // Reject field
    rejectionReason: z.string().trim().min(10).max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'approve') {
      if (!data.authorityName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['authorityName'],
          message: 'Responsible authority name is required to approve',
        });
      }
      if (!data.department) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['department'],
          message: 'Department name is required to approve',
        });
      }
    } else if (data.decision === 'reject') {
      if (!data.rejectionReason) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rejectionReason'],
          message: 'A rejection reason is required',
        });
      }
    }
  });

export const escalationUpdateSchema = z.object({
  authorityName: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(120).optional(),
  contact: z.string().trim().max(200).optional(),
  officialReferenceNumber: z.string().trim().max(120).optional(),
  xPostUrl: xUrl,
  notes: z.string().trim().max(1000).optional(),
});

export const adminStatusUpdateSchema = z.object({
  toStatus: z.enum(['in_progress']),
  note: z.string().trim().max(500).optional(),
});

export const notificationIdParamsSchema = z.object({
  notificationId: objectId,
});
