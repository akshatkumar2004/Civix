import { z } from 'zod';

export const resolutionReportSchema = z.object({
  summary: z.string().trim().min(5).max(2000),
  workCompletedAt: z.string().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const resolutionFlagSchema = z.object({
  note: z.string().trim().max(1000).optional(),
});

export const resolutionDecisionSchema = z.object({
  decision: z.enum(['resolved', 'reopened']),
  reason: z.string().trim().max(500).optional(),
});

export const resolutionCycleParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid resource identifier'),
});
