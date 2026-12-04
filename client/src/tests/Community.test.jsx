import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CommunityIssues } from '../pages/CommunityIssues.jsx';
import { CommunityIssueCard } from '../components/CommunityIssueCard.jsx';
import { VoteProgress } from '../components/VoteProgress.jsx';
import { AdminNotifications } from '../components/AdminNotifications.jsx';
import { AuthContext } from '../context/AuthContext.jsx';
import * as complaintsApi from '../api/complaintsApi.js';
import * as adminApi from '../api/adminApi.js';

vi.mock('../api/complaintsApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listCommunityFeed: vi.fn(),
    castVote: vi.fn(),
    getMyVotes: vi.fn(),
  };
});

vi.mock('../api/adminApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listAdminNotifications: vi.fn(),
    listCommunityReviewQueue: vi.fn(),
    markAdminNotificationRead: vi.fn(),
  };
});

const authValue = {
  user: { _id: 'u1', name: 'Citizen A', role: 'citizen' },
  isAuthenticated: true,
  isAdmin: false,
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
};

function feedItem(overrides = {}) {
  return {
    _id: 'c1',
    trackingId: 'CIV-2026-000001',
    title: 'Water leak on Main St',
    description: 'Pipe leaking near the corner',
    category: 'water',
    manualAddress: '12 Main St, Springfield',
    status: 'community_review',
    confirmCount: 2,
    supportCount: 4,
    images: [{ url: 'https://res.cloudinary.com/x.png' }],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('VoteProgress', () => {
  it('renders counts and progress bars', () => {
    render(
      <VoteProgress
        complaint={feedItem()}
        thresholds={{ minConfirmVotes: 5, minSupportVotes: 10 }}
      />
    );
    expect(screen.getByText('2 / 5')).toBeTruthy();
    expect(screen.getByText('4 / 10')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: /confirmations/i })).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: /supports/i })).toBeTruthy();
  });
});

describe('CommunityIssueCard', () => {
  it('renders photo, title, category, locality, tracking ID and buttons', () => {
    render(
      <MemoryRouter>
        <CommunityIssueCard
          complaint={feedItem()}
          userVotes={{ confirmed: false, supported: false }}
          thresholds={{ minConfirmVotes: 5, minSupportVotes: 10 }}
          onVote={vi.fn()}
          voting=""
          disabled={false}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('Water leak on Main St')).toBeTruthy();
    expect(screen.getByText('CIV-2026-000001')).toBeTruthy();
    expect(screen.getByText('Water')).toBeTruthy();
    expect(screen.getByText(/12 Main St/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /confirm issue/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /support issue/i })).toBeTruthy();
    expect(screen.getByAltText('')).toBeTruthy();
  });

  it('shows already-voted state and disables that action', () => {
    render(
      <MemoryRouter>
        <CommunityIssueCard
          complaint={feedItem()}
          userVotes={{ confirmed: true, supported: false }}
          thresholds={{ minConfirmVotes: 5, minSupportVotes: 10 }}
          onVote={vi.fn()}
          voting=""
          disabled={false}
        />
      </MemoryRouter>
    );
    const confirmBtn = screen.getByRole('button', { name: /confirmed/i });
    expect(confirmBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: /support issue/i })).not.toBeDisabled();
  });
});

describe('CommunityIssues', () => {
  it('loads and renders the feed', async () => {
    complaintsApi.listCommunityFeed.mockResolvedValue({
      data: { complaints: [feedItem()] },
      meta: { page: 1, limit: 12, total: 1 },
    });
    complaintsApi.getMyVotes.mockResolvedValue({ data: { votes: { confirmed: false, supported: false } } });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={authValue}>
          <CommunityIssues />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Water leak on Main St')).toBeTruthy());
  });

  it('renders the empty state when no complaints', async () => {
    complaintsApi.listCommunityFeed.mockResolvedValue({
      data: { complaints: [] },
      meta: { page: 1, limit: 12, total: 0 },
    });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={authValue}>
          <CommunityIssues />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText(/no open voting issues/i)).toBeTruthy());
  });

  it('shows an error when the feed API fails', async () => {
    complaintsApi.listCommunityFeed.mockRejectedValue({
      response: { data: { message: 'Server error' } },
    });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={authValue}>
          <CommunityIssues />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Server error')).toBeTruthy());
  });
});

describe('AdminNotifications', () => {
  const notification = {
    _id: 'n1',
    trackingId: 'CIV-2026-000001',
    type: 'thresholds_reached',
    title: 'Community thresholds reached',
    message: '"Water leak" reached thresholds.',
    isRead: false,
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('renders notifications and the review queue', async () => {
    adminApi.listAdminNotifications.mockResolvedValue({
      data: { notifications: [notification], unreadCount: 1 },
      meta: {},
    });
    adminApi.listCommunityReviewQueue.mockResolvedValue({
      data: { complaints: [feedItem({ status: 'admin_review' })] },
      meta: {},
    });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={authValue}>
          <AdminNotifications />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Community thresholds reached')).toBeTruthy());
    await waitFor(() => expect(screen.getByText('Water leak on Main St')).toBeTruthy());
  });

  it('marks a notification read', async () => {
    adminApi.listAdminNotifications.mockResolvedValue({
      data: { notifications: [notification], unreadCount: 1 },
      meta: {},
    });
    adminApi.listCommunityReviewQueue.mockResolvedValue({ data: { complaints: [] }, meta: {} });
    adminApi.markAdminNotificationRead.mockResolvedValue({ success: true });

    render(
      <MemoryRouter>
        <AuthContext.Provider value={authValue}>
          <AdminNotifications />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /mark read/i })).toBeTruthy());
    await userEvent.click(screen.getByRole('button', { name: /mark read/i }));
    expect(adminApi.markAdminNotificationRead).toHaveBeenCalledWith('n1');
  });
});
