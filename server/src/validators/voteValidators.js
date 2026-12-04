import { z } from 'zod';
import { COMPLAINT_CATEGORIES } from '../models/Complaint.js';

const maybeNumber = (min, max) =>
  z.preprocess(
    (value) =>
      typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.coerce.number().min(min).max(max)
  );

export const communityFeedSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  category: z.enum(COMPLAINT_CATEGORIES).optional(),
  search: z.string().trim().max(200).optional(),
  lat: maybeNumber(-90, 90).optional(),
  lng: maybeNumber(-180, 180).optional(),
  radiusMeters: z.coerce.number().min(1).max(25000).optional(),
  sort: z.enum(['recent', 'popularity']).default('recent'),
});
