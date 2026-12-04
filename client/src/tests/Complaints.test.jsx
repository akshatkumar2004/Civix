import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import App from '../App.jsx';
import { ReportIssue } from '../pages/ReportIssue.jsx';
import { TrackComplaint } from '../pages/TrackComplaint.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { MyComplaints } from '../pages/MyComplaints.jsx';
import * as authApi from '../api/authApi.js';
import * as healthApi from '../api/healthApi.js';
import * as complaintsApi from '../api/complaintsApi.js';

const citizenUser = {
  _id: 'u-citizen',
  name: 'Ravi Kumar',
  email: 'ravi@example.com',
  role: 'citizen',
};

const sampleComplaint = {
  _id: 'c1',
  trackingId: 'CIV-2026-ABCD12',
  title: 'Broken streetlight on Main Road',
  description: 'The streetlight near the bus stop has been out for weeks.',
  category: 'streetlights',
  status: 'community_review',
  manualAddress: '12 Main Road, near City Park',
  images: [],
  createdAt: '2026-01-15T10:00:00.000Z',
  updatedAt: '2026-01-15T10:00:00.000Z',
  statusHistory: [
    {
      fromStatus: null,
      toStatus: 'submitted',
      actorRole: 'citizen',
      changedAt: '2026-01-15T10:00:00.000Z',
    },
    {
      fromStatus: 'submitted',
      toStatus: 'community_review',
      actorRole: 'citizen',
      changedAt: '2026-01-15T10:00:00.000Z',
    },
  ],
};

function mockUnauthenticated() {
  vi.spyOn(authApi, 'getCurrentUser').mockRejectedValue(new Error('Unauthorized'));
}

function mockAuthenticatedCitizen() {
  vi.spyOn(authApi, 'getCurrentUser').mockResolvedValue({
    success: true,
    data: { user: citizenUser },
  });
}

describe('Phase 6 — Citizen Complaint Frontend', () => {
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

  describe('Unauthorized access restrictions', () => {
    it('redirects unauthenticated users away from /report', async () => {
      mockUnauthenticated();
      window.history.pushState({}, '', '/report');
      render(<App />);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /Sign in to Civix/i })).toBeInTheDocument();
      });
    });

    it('redirects unauthenticated users away from /my-complaints', async () => {
      mockUnauthenticated();
      window.history.pushState({}, '', '/my-complaints');
      render(<App />);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /Sign in to Civix/i })).toBeInTheDocument();
      });
    });
  });

  describe('ReportIssue form', () => {
    it('blocks submission and shows validation errors without calling the API', async () => {
      const user = userEvent.setup();
      const createSpy = vi.spyOn(complaintsApi, 'createComplaint');
      render(
        <MemoryRouter>
          <ReportIssue />
        </MemoryRouter>
      );

      await user.click(screen.getByRole('button', { name: /Submit Complaint/i }));

      expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
      expect(screen.getByText(/Title must be at least 5 characters/i)).toBeInTheDocument();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('uploads images, validates previews and rejects invalid files', async () => {
      const user = userEvent.setup();
      const createSpy = vi.spyOn(complaintsApi, 'createComplaint').mockResolvedValue({
        success: true,
        data: { complaint: sampleComplaint },
      });

      const { container } = render(
        <MemoryRouter>
          <ReportIssue />
        </MemoryRouter>
      );

      await user.type(screen.getByPlaceholderText(/Streetlight out/i), 'Broken streetlight');
      await user.type(
        screen.getByPlaceholderText(/Describe the issue/i),
        'The streetlight near the bus stop has been out for weeks and feels unsafe.'
      );
      await user.selectOptions(screen.getByRole('combobox'), 'other');
      await user.type(
        screen.getByPlaceholderText(/12th Main Road/i),
        '12 Main Road, near City Park'
      );

      const fileInput = container.querySelector('input[type="file"]');
      const validPng = { name: 'photo.png', type: 'image/png', size: 1024 * 50 };
      const invalidTxt = { name: 'notes.txt', type: 'text/plain', size: 100 };

      fireEvent.change(fileInput, { target: { files: [validPng, invalidTxt] } });

      // Invalid file is rejected with an error; valid PNG gets a preview.
      expect(screen.getByText(/Only JPEG, PNG, or WEBP images are allowed/i)).toBeInTheDocument();
      expect(screen.getByAltText('Upload preview 1')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Submit Complaint/i }));

      await waitFor(() => {
        expect(screen.getByText('CIV-2026-ABCD12')).toBeInTheDocument();
      });

      expect(createSpy).toHaveBeenCalledTimes(1);
      const callArgs = createSpy.mock.calls[0][0];
      expect(callArgs.fields.title).toBe('Broken streetlight');
      expect(callArgs.fields.category).toBe('other');
      expect(callArgs.fields.manualAddress).toBe('12 Main Road, near City Park');
      expect(callArgs.files).toHaveLength(1); // only the valid image was sent
    });

    it('shows a success screen with the tracking ID', async () => {
      const user = userEvent.setup();
      vi.spyOn(complaintsApi, 'createComplaint').mockResolvedValue({
        success: true,
        data: { complaint: sampleComplaint },
      });
      render(
        <MemoryRouter>
          <ReportIssue />
        </MemoryRouter>
      );

      await user.type(screen.getByPlaceholderText(/Streetlight out/i), 'Pothole on 5th Ave');
      await user.type(
        screen.getByPlaceholderText(/Describe the issue/i),
        'There is a deep pothole causing vehicles to swerve into oncoming traffic while it rains heavily.'
      );
      await user.selectOptions(screen.getByRole('combobox'), 'roads');
      await user.type(
        screen.getByPlaceholderText(/12th Main Road/i),
        '5th Avenue, Sector 22'
      );
      await user.click(screen.getByRole('button', { name: /Submit Complaint/i }));

      await waitFor(() => {
        expect(screen.getByText('CIV-2026-ABCD12')).toBeInTheDocument();
      });
      expect(screen.getByText(/Complaint Submitted/i)).toBeInTheDocument();
      expect(screen.getByText(/Your tracking ID/i)).toBeInTheDocument();
    });
  });

  describe('MyComplaints list', () => {
    it('renders the citizen’s complaints with tracking ID, category and status', async () => {
      mockAuthenticatedCitizen();
      const mySpy = vi
        .spyOn(complaintsApi, 'listMyComplaints')
        .mockResolvedValue({
          success: true,
          data: { complaints: [sampleComplaint] },
          meta: { page: 1, limit: 8, total: 1 },
        });
      const publicSpy = vi
        .spyOn(complaintsApi, 'listComplaints')
        .mockResolvedValue({ success: true, data: { complaints: [] }, meta: { total: 0 } });

      render(
        <AuthProvider>
          <MemoryRouter>
            <MyComplaints />
          </MemoryRouter>
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('CIV-2026-ABCD12')).toBeInTheDocument();
      });
      expect(screen.getByText('Broken streetlight on Main Road')).toBeInTheDocument();
      expect(screen.getAllByText(/Community Review/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Streetlights/i).length).toBeGreaterThan(0);

      // Ownership must come from the authenticated /my endpoint — the public
      // list must never be queried with a client-supplied reporter id.
      expect(mySpy).toHaveBeenCalledTimes(1);
      expect(mySpy.mock.calls[0][0]).not.toHaveProperty('reporter');
      expect(publicSpy).not.toHaveBeenCalled();
    });

    it('displays an empty state when the citizen has no complaints', async () => {
      mockAuthenticatedCitizen();
      const mySpy = vi
        .spyOn(complaintsApi, 'listMyComplaints')
        .mockResolvedValue({
          success: true,
          data: { complaints: [] },
          meta: { page: 1, limit: 8, total: 0 },
        });
      vi.spyOn(complaintsApi, 'listComplaints').mockResolvedValue({
        success: true,
        data: { complaints: [] },
        meta: { page: 1, limit: 8, total: 0 },
      });

      render(
        <AuthProvider>
          <MemoryRouter>
            <MyComplaints />
          </MemoryRouter>
        </AuthProvider>
      );

      await waitFor(() => {
        expect(screen.getByText(/No complaints yet/i)).toBeInTheDocument();
      });
      expect(screen.getByText(/Report your first issue/i)).toBeInTheDocument();
    });
  });

  describe('TrackComplaint', () => {
    it('shows complaint details on a successful search', async () => {
      const user = userEvent.setup();
      vi.spyOn(complaintsApi, 'getComplaintByTrackingId').mockResolvedValue({
        success: true,
        data: { complaint: sampleComplaint },
      });
      render(
        <MemoryRouter>
          <TrackComplaint />
        </MemoryRouter>
      );

      await user.type(screen.getByLabelText(/Tracking ID/i), 'CIV-2026-ABCD12');
      await user.click(screen.getByRole('button', { name: /^Track$/i }));

      await waitFor(() => {
        expect(screen.getByText('CIV-2026-ABCD12')).toBeInTheDocument();
      });
      expect(screen.getByText(/View full details/i)).toBeInTheDocument();
    });

    it('shows a not-found state for an unknown tracking ID', async () => {
      const user = userEvent.setup();
      vi.spyOn(complaintsApi, 'getComplaintByTrackingId').mockRejectedValue({
        response: { status: 404, data: { message: 'Complaint not found' } },
      });
      render(
        <MemoryRouter>
          <TrackComplaint />
        </MemoryRouter>
      );

      await user.type(screen.getByLabelText(/Tracking ID/i), 'CIV-0000-NOPE');
      await user.click(screen.getByRole('button', { name: /^Track$/i }));

      await waitFor(() => {
        expect(
          screen.getByText(/No complaint was found with that tracking ID/i)
        ).toBeInTheDocument();
      });
    });
  });

  describe('ComplaintDetails', () => {
    it('renders full complaint info, photos and status timeline', async () => {
      mockAuthenticatedCitizen();
      const full = {
        ...sampleComplaint,
        images: [{ url: 'https://res.cloudinary.com/x/photo.jpg', publicId: 'p1' }],
        location: { type: 'Point', coordinates: [77.1, 28.6] },
      };
      vi.spyOn(complaintsApi, 'getComplaintById').mockResolvedValue({
        success: true,
        data: { complaint: full },
      });

      window.history.pushState({}, '', '/complaints/c1');
      render(<App />);

      await waitFor(() => {
        expect(screen.getByText('Broken streetlight on Main Road')).toBeInTheDocument();
      });
      expect(screen.getByText('CIV-2026-ABCD12')).toBeInTheDocument();
      expect(screen.getByText('12 Main Road, near City Park')).toBeInTheDocument();
      expect(screen.getAllByText(/Community Review/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Status Timeline/i)).toBeInTheDocument();
      expect(screen.getByAltText('Complaint photo 1')).toBeInTheDocument();
      expect(screen.getByText(/View on OpenStreetMap/i)).toBeInTheDocument();
    });

    it('shows an error state for a missing complaint', async () => {
      mockAuthenticatedCitizen();
      vi.spyOn(complaintsApi, 'getComplaintById').mockResolvedValue({
        success: true,
        data: { complaint: null },
      });
      window.history.pushState({}, '', '/complaints/nope');
      render(<App />);

      await waitFor(() => {
        expect(screen.getAllByText(/Complaint not found/i).length).toBeGreaterThan(0);
      });
    });
  });
});
