import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.jsx';
import * as authApi from '../api/authApi.js';
import * as healthApi from '../api/healthApi.js';

describe('Phase 1 — Frontend Authentication & RBAC Routing', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.history.pushState({}, '', '/');
    vi.spyOn(healthApi, 'fetchHealthStatus').mockResolvedValue({
      success: true,
      data: {
        status: 'ok',
        db: 'connected',
        thresholds: {
          minConfirmVotes: 5,
          minSupportVotes: 10,
          minResolutionConfirmVotes: 3,
          minUnresolvedFlags: 2,
        },
      },
    });
  });

  it('redirects unauthenticated users from protected /profile route to /login', async () => {
    vi.spyOn(authApi, 'getCurrentUser').mockRejectedValue(new Error('Unauthorized'));
    window.history.pushState({}, '', '/profile');

    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Sign in to Civix/i })
      ).toBeInTheDocument();
    });
  });

  it('allows citizen registration, displays profile, and logs out', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'getCurrentUser').mockRejectedValue(new Error('Unauthorized'));
    const registerSpy = vi.spyOn(authApi, 'registerUser').mockResolvedValue({
      success: true,
      data: {
        user: {
          _id: 'u1',
          name: 'Priya Nair',
          email: 'priya@example.com',
          role: 'citizen',
        },
      },
    });
    const logoutSpy = vi.spyOn(authApi, 'logoutUser').mockResolvedValue({
      success: true,
    });

    window.history.pushState({}, '', '/register');
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Create your Civix account/i })
      ).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Full Name/i), 'Priya Nair');
    await user.type(screen.getByLabelText(/Email Address/i), 'priya@example.com');
    await user.type(screen.getByLabelText(/^Password$/i), 'SecurePass123!');
    await user.type(screen.getByLabelText(/Confirm Password/i), 'SecurePass123!');
    await user.click(screen.getByRole('button', { name: /Create Citizen Account/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Priya Nair' })
      ).toBeInTheDocument();
    });

    expect(registerSpy).toHaveBeenCalledWith({
      name: 'Priya Nair',
      email: 'priya@example.com',
      password: 'SecurePass123!',
    });
    expect(screen.getByText('priya@example.com')).toBeInTheDocument();

    const signOutButtons = screen.getAllByRole('button', { name: /Sign Out/i });
    await user.click(signOutButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Sign in to Civix/i })
      ).toBeInTheDocument();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('validates password mismatch on registration without calling API', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'getCurrentUser').mockRejectedValue(new Error('Unauthorized'));
    const registerSpy = vi.spyOn(authApi, 'registerUser');

    window.history.pushState({}, '', '/register');
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Create your Civix account/i })
      ).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Full Name/i), 'Priya Nair');
    await user.type(screen.getByLabelText(/Email Address/i), 'priya@example.com');
    await user.type(screen.getByLabelText(/^Password$/i), 'SecurePass123!');
    await user.type(screen.getByLabelText(/Confirm Password/i), 'DifferentPass!');
    await user.click(screen.getByRole('button', { name: /Create Citizen Account/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Passwords do not match/i);
    expect(registerSpy).not.toHaveBeenCalled();
  });

  it('blocks citizens from /admin and grants access to authenticated admins', async () => {
    vi.spyOn(authApi, 'getCurrentUser').mockResolvedValueOnce({
      success: true,
      data: {
        user: {
          _id: 'u2',
          name: 'Citizen One',
          email: 'citizen@example.com',
          role: 'citizen',
        },
      },
    });

    window.history.pushState({}, '', '/admin');
    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Administrator privileges required/i })
      ).toBeInTheDocument();
    });

    unmount();

    vi.spyOn(authApi, 'getCurrentUser').mockResolvedValueOnce({
      success: true,
      data: {
        user: {
          _id: 'a1',
          name: 'Admin User',
          email: 'admin@civix.local',
          role: 'admin',
        },
      },
    });
    vi.spyOn(authApi, 'fetchAdminOverview').mockResolvedValueOnce({
      success: true,
      data: {
        admin: { email: 'admin@civix.local', role: 'admin' },
        capabilities: ['Review community-verified complaints'],
      },
    });

    window.history.pushState({}, '', '/admin');
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Admin RBAC Verified \(admin@civix.local\)/i)
      ).toBeInTheDocument();
    });
  });

  it('displays server error on failed login and navigates admin on valid login', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'getCurrentUser').mockRejectedValue(new Error('Unauthorized'));
    const loginSpy = vi
      .spyOn(authApi, 'loginUser')
      .mockRejectedValueOnce({
        response: { data: { message: 'Invalid email or password' } },
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          user: {
            _id: 'a1',
            name: 'Admin User',
            email: 'admin@civix.local',
            role: 'admin',
          },
        },
      });
    vi.spyOn(authApi, 'fetchAdminOverview').mockResolvedValue({
      success: true,
      data: {
        admin: { email: 'admin@civix.local', role: 'admin' },
        capabilities: ['Review community-verified complaints'],
      },
    });

    window.history.pushState({}, '', '/login');
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Sign in to Civix/i })
      ).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Email Address/i), 'admin@civix.local');
    await user.type(screen.getByLabelText(/Password/i), 'WrongPass');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Invalid email or password/i);
    });

    await user.clear(screen.getByLabelText(/Password/i));
    await user.type(screen.getByLabelText(/Password/i), 'CorrectPass123!');
    await user.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Admin RBAC Verified \(admin@civix.local\)/i)
      ).toBeInTheDocument();
    });
    expect(loginSpy).toHaveBeenCalledTimes(2);
  });
});

