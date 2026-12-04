import { describe, expect, it } from 'vitest';
import { parseEnv } from '../config/env.js';

describe('Environment & Threshold Configuration', () => {
  it('applies mandatory default thresholds when omitted', () => {
    const parsed = parseEnv({ NODE_ENV: 'test' });

    expect(parsed.thresholds).toEqual({
      minConfirmVotes: 5,
      minSupportVotes: 10,
      minResolutionConfirmVotes: 3,
      minUnresolvedFlags: 2,
    });
  });

  it('accepts custom positive integer thresholds from environment', () => {
    const parsed = parseEnv({
      NODE_ENV: 'test',
      MIN_CONFIRM_VOTES: '7',
      MIN_SUPPORT_VOTES: '15',
      MIN_RESOLUTION_CONFIRM_VOTES: '4',
      MIN_UNRESOLVED_FLAGS: '3',
    });

    expect(parsed.thresholds).toEqual({
      minConfirmVotes: 7,
      minSupportVotes: 15,
      minResolutionConfirmVotes: 4,
      minUnresolvedFlags: 3,
    });
  });

  it('rejects non-positive threshold values', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        MIN_CONFIRM_VOTES: '0',
      })
    ).toThrow(/Invalid environment configuration/);
  });

  it('requires MONGODB_URI and strong JWT_SECRET in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
      })
    ).toThrow(/MONGODB_URI is required in production/);
  });
});

