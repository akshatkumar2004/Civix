import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminReviewPanel } from '../components/AdminReviewPanel.jsx';
import { ComplaintDetails } from '../pages/ComplaintDetails.jsx';
import { AuthContext } from '../context/AuthContext.jsx';
import * as adminApi from '../api/adminApi.js';
import * as complaintsApi from '../api/complaintsApi.js';

vi.mock('../api/adminApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listCommunityReviewQueue: vi.fn(),
    reviewComplaint: vi.fn(),
    addEscalationUpdate: vi.fn(),
    updateComplaintStatus: vi.fn(),
  };
});

vi.mock('../api/complaintsApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getComplaintById: vi.fn(),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

const authValue = {
  user: { _id: 'a1', name: 'Admin', role: 'admin' },
  isAuthenticated: true,
  isAdmin: true,
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
};

function reviewItem(overrides = {}) {
  return {
    _id: 'c1',
    trackingId: 'CIV-2026-000001',
    title: 'Water leak on Main St',
    description: 'Pipe leaking near the corner',
    category: 'water',
    manualAddress: '12 Main St, Springfield',
    status: 'admin_review',
    confirmCount: 5,
    supportCount: 10,
    images: [{ url: 'https://res.cloudinary.com/x.png' }],
    createdAt: '2026-01-01T00:00:00.000Z',
    statusHistory: [
      { fromStatus: null, toStatus: 'submitted', actorRole: 'citizen', changedAt: '2026-01-01T00:00:00.000Z' },
      { fromStatus: 'submitted', toStatus: 'community_review', actorRole: 'citizen', changedAt: '2026-01-01T00:00:01.000Z' },
      { fromStatus: 'community_review', toStatus: 'admin_review', actorRole: 'system', changedAt: '2026-01-01T00:00:02.000Z' },
    ],
    escalationHistory: [],
    currentEscalation: null,
    ...overrides,
  };
}

function renderWithAuth(ui) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={authValue}>{ui}</AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('AdminReviewPanel', () => {
  it('loads and renders the review queue with filters', async () => {
    adminApi.listCommunityReviewQueue.mockResolvedValue({
      data: { complaints: [reviewItem()] },
      meta: { page: 1, limit: 50, total: 1 },
    });

    renderWithAuth(<AdminReviewPanel />);

    await waitFor(() => expect(screen.getByText('Water leak on Main St')).toBeTruthy());
    expect(screen.getByText('CIV-2026-000001')).toBeTruthy();
    expect(screen.getByText(/5 confirmations/)).toBeTruthy();
    expect(screen.getByText(/10 supports/)).toBeTruthy();
    expect(screen.getByRole('combobox')).toBeTruthy();
    expect(screen.getByPlaceholderText(/Address, title, description/)).toBeTruthy();
  });

  it('shows the empty state when nothing is pending', async () => {
    adminApi.listCommunityReviewQueue.mockResolvedValue({
      data: { complaints: [] },
      meta: { total: 0 },
    });

    renderWithAuth(<AdminReviewPanel />);

    await waitFor(() =>
      expect(screen.getByText(/No complaints currently awaiting review/i)).toBeTruthy()
    );
  });

  it('shows an error when loading the queue fails', async () => {
    adminApi.listCommunityReviewQueue.mockRejectedValue({
      response: { data: { message: 'Server error' } },
    });

    renderWithAuth(<AdminReviewPanel />);

    await waitFor(() => expect(screen.getByText('Server error')).toBeTruthy());
  });

  it('opens the review panel and approves with authority details', async () => {
    adminApi.listCommunityReviewQueue.mockResolvedValue({
      data: { complaints: [reviewItem()] },
      meta: { total: 1 },
    });
    adminApi.reviewComplaint.mockResolvedValue({
      data: { complaint: reviewItem({ status: 'escalated', currentEscalation: { authorityName: 'City Water Board', department: 'Maintenance' } }) },
      message: 'Complaint approved and escalated',
    });

    renderWithAuth(<AdminReviewPanel />);

    await waitFor(() => expect(screen.getByText('Water leak on Main St')).toBeTruthy());
    await userEvent.click(screen.getByText('Water leak on Main St'));

    expect(screen.getByText(/Review — CIV-2026-000001/)).toBeTruthy();

    await userEvent.type(screen.getByPlaceholderText(/Responsible authority \*/), 'City Water Board');
    await userEvent.type(screen.getByPlaceholderText(/Department \*/), 'Maintenance');
    await userEvent.click(screen.getByRole('button', { name: /Approve & Escalate/i }));

    await waitFor(() =>
      expect(adminApi.reviewComplaint).toHaveBeenCalledWith('c1', {
        decision: 'approve',
        authorityName: 'City Water Board',
        department: 'Maintenance',
        contact: '',
        officialReferenceNumber: '',
        xPostUrl: '',
        notes: '',
      })
    );
  });

  it('requires authority and department before approving', async () => {
    adminApi.listCommunityReviewQueue.mockResolvedValue({
      data: { complaints: [reviewItem()] },
      meta: { total: 1 },
    });

    renderWithAuth(<AdminReviewPanel />);

    await waitFor(() => expect(screen.getByText('Water leak on Main St')).toBeTruthy());
    await userEvent.click(screen.getByText('Water leak on Main St'));

    await userEvent.click(screen.getByRole('button', { name: /Approve & Escalate/i }));

    await waitFor(() =>
      expect(screen.getByText(/Responsible authority and department are required/i)).toBeTruthy()
    );
    expect(adminApi.reviewComplaint).not.toHaveBeenCalled();
  });

  it('opens the confirmation dialog before rejecting', async () => {
    adminApi.listCommunityReviewQueue.mockResolvedValue({
      data: { complaints: [reviewItem()] },
      meta: { total: 1 },
    });
    adminApi.reviewComplaint.mockResolvedValue({
      data: { complaint: reviewItem({ status: 'rejected', rejectionReason: 'Duplicate report' }) },
      message: 'Complaint rejected',
    });

    renderWithAuth(<AdminReviewPanel />);

    await waitFor(() => expect(screen.getByText('Water leak on Main St')).toBeTruthy());
    await userEvent.click(screen.getByText('Water leak on Main St'));

    await userEvent.click(screen.getByRole('button', { name: /Reject Complaint/i }));
    expect(screen.getByRole('button', { name: /Confirm Rejection/i })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /Confirm Rejection/i }));
    await waitFor(() =>
      expect(screen.getByText(/A rejection reason is required/i)).toBeTruthy()
    );
    expect(adminApi.reviewComplaint).not.toHaveBeenCalled();
  });
});

describe('ComplaintDetails escalation display', () => {
  it('renders authority, reference and X post when escalated', async () => {
    complaintsApi.getComplaintById.mockResolvedValue({
      data: {
        complaint: reviewItem({
          status: 'escalated',
          currentEscalation: {
            authorityName: 'City Water Board',
            department: 'Maintenance',
            officialReferenceNumber: 'WREF-2026-001',
            xPostUrl: 'https://x.com/citywater/status/123',
          },
          escalationHistory: [
            {
              authorityName: 'City Water Board',
              department: 'Maintenance',
              officialReferenceNumber: 'WREF-2026-001',
              escalatedAt: '2026-01-02T00:00:00.000Z',
            },
          ],
        }),
      },
    });

    render(
      <MemoryRouter initialEntries={['/complaints/c1']}>
        <AuthContext.Provider value={authValue}>
          <ComplaintDetails />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('City Water Board')).toBeTruthy());
    const authorityBox = screen.getByText('Responsible Authority').closest('div');
    expect(within(authorityBox).getByText(/WREF-2026-001/)).toBeTruthy();
    const historySection = screen.getByText('Escalation History').closest('div');
    expect(within(historySection).getByText(/WREF-2026-001/)).toBeTruthy();
    expect(screen.getByText('View public X post')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Escalation History')).toBeTruthy());
  });

  it('shows an error when the complaint fails to load', async () => {
    complaintsApi.getComplaintById.mockRejectedValue({
      response: { data: { message: 'Complaint not found' } },
    });

    render(
      <MemoryRouter initialEntries={['/complaints/c9']}>
        <AuthContext.Provider value={authValue}>
          <ComplaintDetails />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: /Complaint not found/ })
      ).toBeTruthy()
    );
  });
});
