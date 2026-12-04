import crypto from 'node:crypto';

/**
 * Generate a human-readable, unique-shaped tracking ID `CIV-YYYY-XXXXXX`.
 * @param {number} [year]
 * @returns {string}
 */
export function generateTrackingId(year = new Date().getFullYear()) {
  const suffix = crypto.randomInt(0, 1_000_000)
    .toString()
    .padStart(6, '0');
  return `CIV-${year}-${suffix}`;
}
