import { getDbStatus } from '../config/db.js';
import { env } from '../config/env.js';

export function getHealth(req, res) {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'civix-api',
      environment: env.NODE_ENV,
      db: getDbStatus(),
      thresholds: env.thresholds,
      timestamp: new Date().toISOString(),
    },
    message: 'Civix API is healthy',
  });
}

