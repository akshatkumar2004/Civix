import { Router } from 'express';
import { protect, requireRole } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';
import {
  adminQueueQuerySchema,
  adminStatusUpdateSchema,
  complaintReviewSchema,
  escalationUpdateSchema,
  notificationIdParamsSchema,
  notificationsQuerySchema,
} from '../validators/adminValidators.js';
import {
  adminStatusUpdateHandler,
  escalationUpdateHandler,
  listCommunityReviewQueueHandler,
  listNotificationsHandler,
  markNotificationReadHandler,
  reviewComplaintHandler,
} from '../controllers/adminController.js';
import { complaintIdParamsSchema } from '../validators/complaintValidators.js';
import { uploadEvidenceImages } from '../middleware/upload.js';
import {
  resolutionDecisionSchema,
  resolutionReportSchema,
} from '../validators/resolutionValidators.js';
import {
  decideResolutionHandler,
  listResolutionRecordsHandler,
  submitResolutionHandler,
} from '../controllers/resolutionController.js';

const router = Router();

router.use(protect, requireRole('admin'));

router.get('/overview', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      admin: req.user,
      capabilities: [
        'Review community-verified complaints',
        'Escalate approved complaints with authority & X references',
        'Make final resolution and reopen decisions',
      ],
    },
    message: 'Admin access verified',
  });
});

router.get(
  '/notifications',
  validate({ query: notificationsQuerySchema }),
  listNotificationsHandler
);

router.patch(
  '/notifications/:notificationId/read',
  validate({ params: notificationIdParamsSchema }),
  markNotificationReadHandler
);

router.get(
  '/community-review',
  validate({ query: adminQueueQuerySchema }),
  listCommunityReviewQueueHandler
);

router.post(
  '/complaints/:id/review',
  validate({ params: complaintIdParamsSchema, body: complaintReviewSchema }),
  reviewComplaintHandler
);

router.patch(
  '/complaints/:id/escalation',
  validate({ params: complaintIdParamsSchema, body: escalationUpdateSchema }),
  escalationUpdateHandler
);

router.patch(
  '/complaints/:id/status',
  validate({ params: complaintIdParamsSchema, body: adminStatusUpdateSchema }),
  adminStatusUpdateHandler
);

router.post(
  '/complaints/:id/resolution',
  uploadEvidenceImages,
  validate({ params: complaintIdParamsSchema, body: resolutionReportSchema }),
  submitResolutionHandler
);

router.get(
  '/complaints/:id/resolution/records',
  validate({ params: complaintIdParamsSchema }),
  listResolutionRecordsHandler
);

router.post(
  '/complaints/:id/resolution/decision',
  validate({ params: complaintIdParamsSchema, body: resolutionDecisionSchema }),
  decideResolutionHandler
);

export default router;

