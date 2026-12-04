import { useEffect, useState } from 'react';
import { fetchAdminOverview } from '../api/authApi.js';
import { getApiErrorMessage } from '../api/apiClient.js';
import { AdminNotifications } from '../components/AdminNotifications.jsx';
import { AdminReviewPanel } from '../components/AdminReviewPanel.jsx';
import { AdminResolutionPanel } from '../components/AdminResolutionPanel.jsx';

export function AdminPage() {
  const [state, setState] = useState({
    loading: true,
    error: '',
    overview: null,
  });

  useEffect(() => {
    let active = true;

    async function loadOverview() {
      try {
        const res = await fetchAdminOverview();
        if (active) {
          setState({ loading: false, error: '', overview: res?.data || null });
        }
      } catch (err) {
        if (active) {
          setState({
            loading: false,
            error: getApiErrorMessage(err, 'Failed to verify admin access'),
            overview: null,
          });
        }
      }
    }

    loadOverview();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="inline-flex rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-emerald-300">
          Admin Workspace
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Civix Administration &amp; Review Console
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Role-protected administrative area for complaint review, authority
          escalation, and final resolution decisions.
        </p>

        {state.loading && (
          <p className="mt-6 text-sm text-slate-600">
            Verifying admin session with backend...
          </p>
        )}

        {state.error && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {state.error}
          </div>
        )}

        {state.overview && (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
            <p className="text-sm font-semibold text-emerald-900">
              Admin RBAC Verified ({state.overview.admin?.email})
            </p>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-emerald-950">
              {state.overview.capabilities?.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mt-8">
        <AdminReviewPanel />
      </div>

      <div className="mt-8">
        <AdminResolutionPanel />
      </div>

      <div className="mt-8">
        <AdminNotifications />
      </div>
    </div>
  );
}

