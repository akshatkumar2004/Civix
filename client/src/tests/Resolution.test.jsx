import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ResolutionVerificationPanel } from '../components/ResolutionVerificationPanel.jsx';
import { AdminResolutionPanel } from '../components/AdminResolutionPanel.jsx';
import { AuthContext } from '../context/AuthContext.jsx';
import * as complaintsApi from '../api/complaintsApi.js';
import * as adminApi from '../api/adminApi.js';

vi.mock('../api/complaintsApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getResolutionCounts: vi.fn(),
    getMyResolutionState: vi.fn(),
    confirmResolution: vi.fn(),
    flagUnresolved: vi.fn(),
    listComplaints: vi.fn(),
  };
});

vi.mock('../api/adminApi.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    submitResolution: vi.fn(),
    decideResolution: vi.fn(),
    listResolutionRecords: vi.fn(),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  // Reset the listComplaints implementation so one test's mockImplementation
  // does not leak into the next (clearAllMocks only clears call history).
  complaintsApi.listComplaints.mockReset();
});

function awaitingComplaint(overrides = {}) {
  return {
    _id: 'c1',
    trackingId: 'CIV-2026-000009',
    title: 'Streetlight out',
    description: 'Light at the corner is broken',
    category: 'streetlights',
    manualAddress: '5 Oak Ave, Springfield',
    status: 'awaiting_resolution_verification',
    verificationCycle: 1,
    currentResolutionReport: {
      summary: 'Replaced the lamp',
      notes: 'Completed during maintenance',
      workCompletedAt: '2026-02-01T00:00:00.000Z',
      submittedAt: '2026-02-02T00:00:00.000Z',
      evidenceImages: [{ url: 'https://res.cloudinary.com/evidence1.png' }],
    },
    resolutionSummary: { confirmedResolvedCount: 0, flaggedUnresolvedCount: 0 },
    resolutionHistory: [],
    ...overrides,
  };
}

function renderWithAuth(ui, user) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider
        value={{
          user,
          isAuthenticated: !!user,
          isAdmin: user?.role === 'admin',
          login: vi.fn(),
          logout: vi.fn(),
          register: vi.fn(),
        }}
      >
        {ui}
      </AuthContext.Provider>
    </MemoryRouter>
  );
}

const citizen = { _id: 'u1', name: 'Citizen', role: 'citizen' };
const admin = { _id: 'a1', name: 'Admin', role: 'admin' };

function mockCounts({ confirmed = 0, flagged = 0 } = {}) {
  complaintsApi.getResolutionCounts.mockResolvedValue({
    data: { counts: { confirmedResolvedCount: confirmed, flaggedUnresolvedCount: flagged } },
  });
  complaintsApi.getMyResolutionState.mockResolvedValue({
    data: { state: { responded: false, decision: null } },
  });
}

describe('ResolutionVerificationPanel (citizen)', () => {
  it('renders the resolution summary, evidence and progress', async () => {
    mockCounts({ confirmed: 2, flagged: 1 });
    renderWithAuth(<ResolutionVerificationPanel complaint={awaitingComplaint()} />, citizen);

    await waitFor(() => expect(screen.getByText('Replaced the lamp')).toBeTruthy());
    expect(screen.getByText('Resolution Verification')).toBeTruthy();
    expect(screen.getByText('2 / 3')).toBeTruthy(); // confirmations progress
    expect(screen.getByText('1 / 2')).toBeTruthy(); // flags progress
    expect(screen.getByAltText('Resolution evidence')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Confirm Resolved/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Flag Unresolved/i })).toBeTruthy();
  });

  it('does not render for complaints not awaiting verification', async () => {
    renderWithAuth(<ResolutionVerificationPanel complaint={awaitingComplaint({ status: 'escalated' })} />, citizen);
    expect(screen.queryByText('Resolution Verification')).toBeNull();
  });

  it('confirms resolution and refreshes counts', async () => {
    mockCounts({ confirmed: 2, flagged: 0 });
    complaintsApi.confirmResolution.mockResolvedValue({ data: { complaint: {} } });
    renderWithAuth(<ResolutionVerificationPanel complaint={awaitingComplaint()} />, citizen);

    await waitFor(() => expect(screen.getByRole('button', { name: /Confirm Resolved/i })).toBeTruthy());
    await userEvent.click(screen.getByRole('button', { name: /Confirm Resolved/i }));

    await waitFor(() => expect(complaintsApi.confirmResolution).toHaveBeenCalledWith('c1'));
  });

  it('flags unresolved with a note and evidence photo', async () => {
    mockCounts({ confirmed: 1, flagged: 1 });
    complaintsApi.flagUnresolved.mockResolvedValue({ data: { complaint: {} } });
    const { container } = renderWithAuth(
      <ResolutionVerificationPanel complaint={awaitingComplaint()} />,
      citizen
    );

    await waitFor(() => expect(screen.getByText('Flag as unresolved')).toBeTruthy());
    await userEvent.type(
      screen.getByPlaceholderText(/Optional explanation/),
      'Light still flickers'
    );
    const file = new File(['x'], 'evidence.png', { type: 'image/png' });
    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();
    await userEvent.upload(fileInput, file);
    await userEvent.click(screen.getByRole('button', { name: /Flag Unresolved/i }));

    await waitFor(() =>
      expect(complaintsApi.flagUnresolved).toHaveBeenCalledTimes(1)
    );
    const [id, payload] = complaintsApi.flagUnresolved.mock.calls[0];
    expect(id).toBe('c1');
    expect(payload.note).toBe('Light still flickers');
    expect(payload.files).toHaveLength(1);
  });

  it('shows the already-responded state and suppresses repeat voting', async () => {
    complaintsApi.getResolutionCounts.mockResolvedValue({
      data: { counts: { confirmedResolvedCount: 3, flaggedUnresolvedCount: 0 } },
    });
    complaintsApi.getMyResolutionState.mockResolvedValue({
      data: { state: { responded: true, decision: 'confirm_resolved' } },
    });
    renderWithAuth(<ResolutionVerificationPanel complaint={awaitingComplaint()} />, citizen);

    await waitFor(() => expect(screen.getByText(/You responded in this cycle/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Confirm Resolved/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Flag Unresolved/i })).toBeNull();
  });

  it('shows an API error message', async () => {
    complaintsApi.getResolutionCounts.mockRejectedValue({
      response: { data: { message: 'Failed to load verification' } },
    });
    renderWithAuth(<ResolutionVerificationPanel complaint={awaitingComplaint()} />, citizen);

    await waitFor(() => expect(screen.getByText('Failed to load verification')).toBeTruthy());
  });

  it('tells anonymous visitors to log in', async () => {
    mockCounts();
    renderWithAuth(<ResolutionVerificationPanel complaint={awaitingComplaint()} />, null);
    await waitFor(() =>
      expect(screen.getByText(/Log in as a citizen/)).toBeTruthy()
    );
  });
});

describe('AdminResolutionPanel', () => {
  const adminItem = (overrides = {}) =>
    awaitingComplaint({
      _id: 'a1',
      trackingId: 'CIV-2026-000021',
      title: 'Broken drain',
      status: 'awaiting_resolution_verification',
      resolutionSummary: { confirmedResolvedCount: 3, flaggedUnresolvedCount: 0 },
      ...overrides,
    });

  it('renders the awaiting-decision queue', async () => {
    complaintsApi.listComplaints.mockImplementation(({ status }) =>
      Promise.resolve({
        data: { complaints: status === 'awaiting_resolution_verification' ? [adminItem()] : [] },
      })
    );
    renderWithAuth(<AdminResolutionPanel />, admin);

    await waitFor(() => expect(screen.getByText('Broken drain')).toBeTruthy());
    expect(screen.getByText('CIV-2026-000021')).toBeTruthy();
    expect(screen.getByText('3 confirmations · 0 flags · cycle 1')).toBeTruthy();
  });

  it('marks a complaint resolved', async () => {
    complaintsApi.listComplaints.mockImplementation(({ status }) =>
      Promise.resolve({ data: { complaints: status === 'awaiting_resolution_verification' ? [adminItem()] : [] } })
    );
    adminApi.listResolutionRecords.mockResolvedValue({ data: { records: [] } });
    adminApi.decideResolution.mockResolvedValue({
      data: { complaint: adminItem({ status: 'resolved' }) },
    });
    renderWithAuth(<AdminResolutionPanel />, admin);

    await waitFor(() => expect(screen.getByText('Broken drain')).toBeTruthy());
    await userEvent.click(screen.getByText('Broken drain'));
    await waitFor(() => expect(screen.getByText(/Final Decision/)).toBeTruthy());

    await userEvent.click(screen.getByRole('button', { name: /Mark Resolved/i }));
    await waitFor(() =>
      expect(adminApi.decideResolution).toHaveBeenCalledWith('a1', { decision: 'resolved' })
    );
  });

  it('reopens with a mandatory reason', async () => {
    complaintsApi.listComplaints.mockImplementation(({ status }) =>
      Promise.resolve({ data: { complaints: status === 'awaiting_resolution_verification' ? [adminItem()] : [] } })
    );
    adminApi.listResolutionRecords.mockResolvedValue({ data: { records: [] } });
    adminApi.decideResolution.mockResolvedValue({
      data: { complaint: adminItem({ status: 'reopened', verificationCycle: 2 }) },
    });
    renderWithAuth(<AdminResolutionPanel />, admin);

    await waitFor(() => expect(screen.getByText('Broken drain')).toBeTruthy());
    await userEvent.click(screen.getByText('Broken drain'));
    await waitFor(() => expect(screen.getByText(/Final Decision/)).toBeTruthy());

    await userEvent.click(screen.getByRole('button', { name: /Reopen Complaint/i }));
    await userEvent.click(screen.getByRole('button', { name: /Confirm Reopen/i }));
    await waitFor(() =>
      expect(screen.getByText(/A reason is required to reopen/)).toBeTruthy()
    );
    expect(adminApi.decideResolution).not.toHaveBeenCalled();

    await userEvent.type(screen.getByPlaceholderText(/Reason for reopening/), 'Still broken');
    await userEvent.click(screen.getByRole('button', { name: /Confirm Reopen/i }));
    await waitFor(() =>
      expect(adminApi.decideResolution).toHaveBeenCalledWith('a1', {
        decision: 'reopened',
        reason: 'Still broken',
      })
    );
  });

  it('shows previous verification cycles', async () => {
    complaintsApi.listComplaints.mockImplementation(({ status }) =>
      Promise.resolve({
        data: {
          complaints:
            status === 'awaiting_resolution_verification'
              ? [
                adminItem({
                  resolutionHistory: [
                    {
                      cycle: 1,
                      confirmedResolvedCount: 1,
                      flaggedUnresolvedCount: 2,
                      outcome: 'reopened',
                      decidedAt: '2026-02-01T00:00:00.000Z',
                    },
                  ],
                }),
              ]
              : [],
        },
      })
    );
    adminApi.listResolutionRecords.mockResolvedValue({ data: { records: [] } });
    renderWithAuth(<AdminResolutionPanel />, admin);

    await waitFor(() => expect(screen.getByText('Broken drain')).toBeTruthy());
    await userEvent.click(screen.getByText('Broken drain'));
    await waitFor(() => expect(screen.getByText('Previous cycles')).toBeTruthy());
    expect(screen.getByText(/Cycle 1: 1 confirmations · 2 flags · outcome reopened/)).toBeTruthy();
  });

  it('submits resolution evidence for escalated complaints', async () => {
    const escalated = adminItem({ status: 'escalated', currentResolutionReport: null, resolutionSummary: {} });
    complaintsApi.listComplaints.mockImplementation(({ status }) =>
      Promise.resolve({ data: { complaints: status === 'escalated' ? [escalated] : [] } })
    );
    adminApi.submitResolution.mockResolvedValue({
      data: { complaint: adminItem({ status: 'awaiting_resolution_verification' }) },
    });
    const { container } = renderWithAuth(<AdminResolutionPanel />, admin);

    await waitFor(() => expect(screen.getByText('Broken drain')).toBeTruthy());
    await userEvent.click(screen.getByText('Broken drain'));
    await waitFor(() => expect(screen.getByPlaceholderText(/Resolution summary/)).toBeTruthy());

    await userEvent.type(screen.getByPlaceholderText(/Resolution summary/), 'Repaired the drain');
    const file = new File(['x'], 'repair.png', { type: 'image/png' });
    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();
    await userEvent.upload(fileInput, file);
    await userEvent.click(screen.getByRole('button', { name: /Mark as Reported Resolved/i }));

    await waitFor(() => expect(adminApi.submitResolution).toHaveBeenCalledTimes(1));
    const [id, payload] = adminApi.submitResolution.mock.calls[0];
    expect(id).toBe('a1');
    expect(payload.fields.summary).toBe('Repaired the drain');
    expect(payload.files).toHaveLength(1);
  });
});
