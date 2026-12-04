import { useState } from 'react';
import { Link } from 'react-router-dom';
import { getComplaintByTrackingId } from '../api/complaintsApi.js';
import { StatusBadge, CategoryBadge } from '../components/StatusBadge.jsx';
import { formatDate } from '../utils/complaintUtils.js';

const IDLE = 'idle';
const SEARCHING = 'searching';
const FOUND = 'found';
const NOT_FOUND = 'not_found';
const ERROR = 'error';

export function TrackComplaint() {
  const [trackingId, setTrackingId] = useState('');
  const [state, setState] = useState(IDLE);
  const [complaint, setComplaint] = useState(null);
  const [message, setMessage] = useState('');

  async function handleSearch(event) {
    event.preventDefault();
    const trimmed = trackingId.trim();
    if (!trimmed) {
      setState(ERROR);
      setMessage('Please enter a tracking ID.');
      return;
    }

    setState(SEARCHING);
    setMessage('');
    try {
      const response = await getComplaintByTrackingId(trimmed);
      if (!response?.data?.complaint) {
        setState(NOT_FOUND);
        setMessage('No complaint was found with that tracking ID.');
        return;
      }
      setComplaint(response.data.complaint);
      setState(FOUND);
    } catch (err) {
      if (err?.response?.status === 404) {
        setState(NOT_FOUND);
        setMessage('No complaint was found with that tracking ID.');
      } else {
        setState(ERROR);
        setMessage(
          err?.response?.data?.message || err?.message || 'Search failed. Please try again.'
        );
      }
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Public Tracking
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Track a Complaint
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter the tracking ID you received when you filed your complaint.
        </p>
      </div>

      <form onSubmit={handleSearch} className="mt-8">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={trackingId}
            onChange={(event) => setTrackingId(event.target.value)}
            placeholder="e.g. CIV-2026-001A2B"
            aria-label="Tracking ID"
            className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          />
          <button
            type="submit"
            disabled={state === SEARCHING}
            className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {state === SEARCHING ? 'Searching...' : 'Track'}
          </button>
        </div>
      </form>

      {state === SEARCHING && (
        <div className="mt-8 text-center text-sm text-slate-500">Searching...</div>
      )}

      {(state === NOT_FOUND || state === ERROR) && (
        <div
          role="alert"
          className="mt-8 rounded-xl border border-rose-200 bg-rose-50 px-5 py-5 text-center"
        >
          <div className="text-3xl">{state === NOT_FOUND ? '🔎' : '⚠️'}</div>
          <p className="mt-2 text-sm font-medium text-rose-800">{message}</p>
          <p className="mt-1 text-xs text-rose-600">
            Double-check the ID (case-insensitive) and try again.
          </p>
        </div>
      )}

      {state === FOUND && complaint && (
        <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-900 px-6 py-5 text-white">
            <div>
              <p className="font-mono text-sm font-semibold text-emerald-300">
                {complaint.trackingId}
              </p>
              <h2 className="mt-1 text-xl font-bold">{complaint.title}</h2>
            </div>
            <div className="flex items-center gap-2">
              <CategoryBadge category={complaint.category} />
              <StatusBadge status={complaint.status} />
            </div>
          </div>
          <div className="px-6 py-5">
            <p className="line-clamp-3 text-sm text-slate-600">
              {complaint.description}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Current status
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {complaint.status.replace(/_/g, ' ')}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Reported
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {formatDate(complaint.createdAt)}
                </p>
              </div>
            </div>
            <Link
              to={`/complaints/${complaint._id}`}
              className="mt-5 inline-block rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              View full details
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
