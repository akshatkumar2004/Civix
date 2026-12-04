import { Link } from 'react-router-dom';

export function UnauthorizedPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
          403 — Access Restricted
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Administrator privileges required
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Your account does not have permission to view this administrative
          route.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Return Home
          </Link>
          <Link
            to="/profile"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            View Profile
          </Link>
        </div>
      </div>
    </div>
  );
}

