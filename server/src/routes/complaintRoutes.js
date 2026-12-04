import { Router } from 'express';
import {
  createComplaintHandler,
  getComplaintByIdHandler,
  getComplaintByTrackingIdHandler,
  getNearbyComplaintsHandler,
  listMyComplaintsHandler,
  listComplaintsHandler,
} from '../controllers/complaintController.js';
import { protect, requireRole } from '../middleware/authMiddleware.js';
import { uploadComplaintImages } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  complaintIdParamsSchema,
  createComplaintSchema,
  listComplaintsSchema,
  nearbyComplaintsSchema,
  trackingIdParamsSchema,
} from '../validators/complaintValidators.js';
import { communityFeedSchema } from '../validators/voteValidators.js';
import {
  confirmVoteHandler,
  getMyVotesHandler,
  listCommunityFeedHandler,
  supportVoteHandler,
} from '../controllers/voteController.js';
import {
  confirmResolutionHandler,
  flagUnresolvedHandler,
  getMyResolutionStateHandler,
  getResolutionCountsHandler,
} from '../controllers/resolutionController.js';
import { uploadEvidenceImages } from '../middleware/upload.js';
import {
  resolutionCycleParamsSchema,
  resolutionFlagSchema,
} from '../validators/resolutionValidators.js';

const router = Router();

router.post(
  '/',
  protect,
  uploadComplaintImages,
  validate({ body: createComplaintSchema }),
  createComplaintHandler
);

router.get('/', validate({ query: listComplaintsSchema }), listComplaintsHandler);

router.get(
  '/my',
  protect,
  validate({ query: listComplaintsSchema }),
  listMyComplaintsHandler
);

router.get(
  '/community',
  validate({ query: communityFeedSchema }),
  listCommunityFeedHandler
);

router.post(
  '/:id/votes/confirm',
  protect,
  requireRole('citizen'),
  validate({ params: complaintIdParamsSchema }),
  confirmVoteHandler
);

router.post(
  '/:id/votes/support',
  protect,
  requireRole('citizen'),
  validate({ params: complaintIdParamsSchema }),
  supportVoteHandler
);

router.get(
  '/:id/votes/me',
  protect,
  validate({ params: complaintIdParamsSchema }),
  getMyVotesHandler
);

router.post(
  '/:id/resolution/confirm',
  protect,
  requireRole('citizen'),
  validate({ params: resolutionCycleParamsSchema }),
  confirmResolutionHandler
);

router.post(
  '/:id/resolution/flag',
  protect,
  requireRole('citizen'),
  uploadEvidenceImages,
  validate({ params: resolutionCycleParamsSchema, body: resolutionFlagSchema }),
  flagUnresolvedHandler
);

router.get(
  '/:id/resolution/counts',
  protect,
  validate({ params: resolutionCycleParamsSchema }),
  getResolutionCountsHandler
);

router.get(
  '/:id/resolution/me',
  protect,
  validate({ params: resolutionCycleParamsSchema }),
  getMyResolutionStateHandler
);

router.get(
  '/nearby',
  validate({ query: nearbyComplaintsSchema }),
  getNearbyComplaintsHandler
);

router.get(
  '/track/:trackingId',
  validate({ params: trackingIdParamsSchema }),
  getComplaintByTrackingIdHandler
);

router.get(
  '/:id',
  validate({ params: complaintIdParamsSchema }),
  getComplaintByIdHandler
);

export default router;
