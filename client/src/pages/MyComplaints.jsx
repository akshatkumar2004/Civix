import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listMyComplaints } from '../api/complaintsApi.js';
import { ComplaintCard } from '../components/ComplaintCard.jsx';
import { useAuth } from '../hooks/useAuth.js';

const PAGE_SIZE = 8;

export function MyComplaints() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const response = await listMyComplaints({
        page,
        limit: PAGE_SIZE,
        sort: 'recent',
      });
      const items = response?.data?.complaints || [];
      const total = response?.meta?.total ?? items.length;
      setComplaints(items);
      setTotalPages(Math.max(1, Math.ceil(total / PAGE_SIZE)));
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || 'Failed to load your complaints.'
      );
      setComplaints([]);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [user, page]);

  useEffect(() => {
    if (user) load();
  }, [load, user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="text-sm font-medium text-slate-600">
          Verifying session...
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Citizen Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">My Complaints</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track the status of everything you have reported.
          </p>
        </div>
        <Link
          to="/report"
          className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          + Report Issue
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-slate-100"
            />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-700"
        >
          {error}
        </div>
      ) : complaints.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
          <div className="text-4xl">🗂️</div>
          <h2 className="mt-3 text-lg font-semibold text-slate-900">
            No complaints yet
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            You have not reported any civic issues yet.
          </p>
          <Link
            to="/report"
            className="mt-5 inline-block rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Report your first issue
          </Link>
        </div>
      ) : (
        <>
          <div className="grid gap-4">
            {complaints.map((complaint) => (
              <ComplaintCard key={complaint._id} complaint={complaint} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                disabled={page <= 1}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                ← Previous
              </button>
              <span className="text-sm text-slate-500">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPage((prev) => Math.min(totalPages, prev + 1))
                }
                disabled={page >= totalPages}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
