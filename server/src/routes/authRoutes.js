import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getMe, login, logout, register } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validate.js';
import { loginBodySchema, registerBodySchema } from '../validators/authValidators.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  skip: () => process.env.NODE_ENV === 'test',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

router.post('/register', authLimiter, validate({ body: registerBodySchema }), register);
router.post('/login', authLimiter, validate({ body: loginBodySchema }), login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

export default router;

