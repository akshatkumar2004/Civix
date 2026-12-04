import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

export const AUTH_COOKIE_NAME = 'civix_token';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET || env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new AppError(
      'Server JWT configuration is missing or insecure',
      500
    );
  }
  return secret;
}

export function getAuthCookieOptions() {
  const nodeEnv = process.env.NODE_ENV || env.NODE_ENV;
  const isProduction = nodeEnv === 'production';

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function signAuthToken({ userId, role }) {
  const secret = getJwtSecret();
  const expiresIn = process.env.JWT_EXPIRES_IN || env.JWT_EXPIRES_IN || '7d';

  return jwt.sign({ sub: String(userId), role }, secret, {
    expiresIn,
  });
}

export function verifyAuthToken(token) {
  const secret = getJwtSecret();
  return jwt.verify(token, secret);
}

export function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
}

export function clearAuthCookie(res) {
  const { maxAge: _maxAge, ...cookieOptions } = getAuthCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions);
}

