import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  listAdminNotifications,
  listCommunityReviewQueue,
  markAdminNotificationRead,
} from '../api/adminApi.js';
import { getApiErrorMessage } from '../api/apiClient.js';
import { StatusBadge } from './StatusBadge.jsx';
import { formatDateTime } from '../utils/complaintUtils.js';

export function AdminNotifications() {
  const [notifs, setNotifs] = useState({
    loading: true,
    error: '',
    items: [],
    unreadCount: 0,
  });
  const [queue, setQueue] = useState({ loading: true, error: '', items: [] });
  const [marking, setMarking] = useState('');

  const loadAll = useCallback(async () => {
    setNotifs((p) => ({ ...p, loading: true, error: '' }));
    setQueue((p) => ({ ...p, loading: true, error: '' }));
    try {
      const [n, q] = await Promise.all([
        listAdminNotifications({ limit: 50 }),
        listCommunityReviewQueue({ limit: 50 }),
      ]);
      setNotifs({
        loading: false,
        error: '',
        items: n?.data?.notifications || [],
        unreadCount: n?.data?.unreadCount || 0,
      });
      setQueue({
        loading: false,
        error: '',
        items: q?.data?.complaints || [],
      });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Failed to load admin notifications');
      setNotifs((p) => ({ ...p, loading: false, error: msg }));
      setQueue((p) => ({ ...p, loading: false, error: msg }));
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleMarkRead(id) {
    setMarking(id);
    try {
      await markAdminNotificationRead(id);
      await loadAll();
    } finally {
      setMarking('');
    }
  }

  return (
    <div className="space-y-6">
      {/* Community review queue */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Community Review Queue</h2>
        <p className="mt-1 text-sm text-slate-600">
          Complaints that reached both community thresholds and now await your
          review decision.
        </p>

        {queue.error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {queue.error}
          </div>
        )}

        {queue.loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading queue...</p>
        ) : queue.items.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            No complaints currently awaiting review.
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {queue.items.map((c) => (
              <li
                key={c._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      {c.trackingId}
                    </span>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-800">
                    {c.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    {c.confirmCount} confirmations · {c.supportCount} supports
                  </p>
                </div>
                <Link
                  to={`/complaints/${c._id}`}
                  className="shrink-0 rounded-lg border border-emerald-600 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
                >
                  Review
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Notifications</h2>
          {notifs.unreadCount > 0 && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              {notifs.unreadCount} unread
            </span>
          )}
        </div>

        {notifs.error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {notifs.error}
          </div>
        )}

        {notifs.loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading notifications...</p>
        ) : notifs.items.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            No notifications yet.
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {notifs.items.map((n) => (
              <li
                key={n._id}
                className={`rounded-xl border p-4 ${
                  n.isRead ? 'border-slate-200 bg-white' : 'border-emerald-200 bg-emerald-50/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500">
                        {n.trackingId}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                        {n.type.replace(/_/g, ' ')}
                      </span>
                      {!n.isRead && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          New
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-800">{n.title}</p>
                    <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                    <p className="mt-1 text-xs text-slate-400">{formatDateTime(n.createdAt)}</p>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n._id)}
                      disabled={marking === n._id}
                      className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      {marking === n._id ? 'Marking...' : 'Mark read'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
