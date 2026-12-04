import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('Health & Error Middleware', () => {
  it('GET /api/v1/health returns 200 with service status and thresholds', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('Civix API is healthy');
    expect(res.body.data).toMatchObject({
      status: 'ok',
      service: 'civix-api',
      db: 'disconnected',
      thresholds: {
        minConfirmVotes: 5,
        minSupportVotes: 10,
        minResolutionConfirmVotes: 3,
        minUnresolvedFlags: 2,
      },
    });
    expect(typeof res.body.data.timestamp).toBe('string');
  });

  it('returns 404 JSON envelope for unknown routes', async () => {
    const res = await request(app).get('/api/v1/nonexistent-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('Route not found');
  });
});

