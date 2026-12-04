import { asyncHandler } from '../utils/asyncHandler.js';
import { clearAuthCookie, setAuthCookie } from '../utils/authTokens.js';
import {
  getCurrentUser,
  loginUser,
  registerCitizen,
} from '../services/authService.js';

export const register = asyncHandler(async (req, res) => {
  const { user, token } = await registerCitizen(req.body);
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    data: { user },
    message: 'Registration successful',
  });
});

export const login = asyncHandler(async (req, res) => {
  const { user, token } = await loginUser(req.body);
  setAuthCookie(res, token);

  res.status(200).json({
    success: true,
    data: { user },
    message: 'Login successful',
  });
});

export const logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await getCurrentUser(req.user._id);

  res.status(200).json({
    success: true,
    data: { user },
  });
});

