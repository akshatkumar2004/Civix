import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export function ProfilePage() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-slate-900 px-6 py-6 text-white sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Authenticated Profile
              </p>
              <h1 className="mt-1 text-2xl font-bold">{user?.name}</h1>
              <p className="mt-0.5 text-sm text-slate-300">{user?.email}</p>
            </div>
            <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">
              {user?.role}
            </span>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <dl className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Account Role
              </dt>
              <dd className="mt-1 text-sm font-semibold capitalize text-slate-900">
                {user?.role}
              </dd>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Session Security
              </dt>
              <dd className="mt-1 text-sm font-semibold text-emerald-700">
                Active (HttpOnly JWT Cookie)
              </dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6">
            <div className="flex flex-wrap gap-3">
              <Link
                to="/"
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Back to Overview
              </Link>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
                >
                  Open Admin Workspace
                </Link>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

