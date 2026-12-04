import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from '../App.jsx';
import * as healthApi from '../api/healthApi.js';
import * as authApi from '../api/authApi.js';

describe('Civix Application Shell', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getCurrentUser').mockRejectedValue(
      new Error('Not authenticated')
    );
  });

  it('renders the landing page and displays online backend status', async () => {
    vi.spyOn(healthApi, 'fetchHealthStatus').mockResolvedValue({
      success: true,
      data: {
        status: 'ok',
        db: 'disconnected',
        thresholds: {
          minConfirmVotes: 5,
          minSupportVotes: 10,
          minResolutionConfirmVotes: 3,
          minUnresolvedFlags: 2,
        },
      },
    });

    render(<App />);

    expect(
      screen.getByRole('heading', {
        name: /Accountable local infrastructure, verified by your community/i,
      })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Backend API Online/i)).toBeInTheDocument();
    });

    expect(screen.getByText('DB: disconnected')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
  });

  it('shows offline status cleanly when the health check fails', async () => {
    vi.spyOn(healthApi, 'fetchHealthStatus').mockRejectedValue(
      new Error('Network Error')
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Backend API Offline/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Network Error')).toBeInTheDocument();
  });
});
