import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getComplaintById } from '../api/complaintsApi.js';
import { StatusBadge, CategoryBadge } from '../components/StatusBadge.jsx';
import { StatusTimeline } from '../components/StatusTimeline.jsx';
import { ResolutionVerificationPanel } from '../components/ResolutionVerificationPanel.jsx';
import { formatDate, formatDateTime } from '../utils/complaintUtils.js';

export function ComplaintDetails() {
  const { id } = useParams();
  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getComplaintById(id);
      setComplaint(response?.data?.complaint || null);
      if (!response?.data?.complaint) {
        setError('Complaint not found.');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load complaint.');
      setComplaint(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
        <p className="mt-4 text-center text-sm text-slate-500">Loading...</p>
      </div>
    );
  }

  if (error || !complaint) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="text-4xl">🔎</div>
        <h1 className="mt-3 text-xl font-bold text-slate-900">
          Complaint not found
        </h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/track"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Track by ID
          </Link>
          <Link
            to="/"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Back to Overview
          </Link>
        </div>
      </div>
    );
  }

  const images = complaint.images || [];
  const hasGps =
    complaint.location?.coordinates?.length === 2;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="#"
          onClick={(event) => {
            event.preventDefault();
            window.history.back();
          }}
          className="text-sm font-medium text-slate-500 transition hover:text-slate-800"
        >
          ← Back
        </Link>
        <div className="flex items-center gap-2">
          <CategoryBadge category={complaint.category} />
          <StatusBadge status={complaint.status} />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-900 px-6 py-6 text-white sm:px-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
            Complaint · {complaint.trackingId}
          </p>
          <h1 className="mt-1.5 text-2xl font-bold">{complaint.title}</h1>
          <p className="mt-2 text-sm text-slate-300">
            Reported {formatDate(complaint.createdAt)}
          </p>
        </div>

        <div className="p-6 sm:p-8">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Description
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {complaint.description}
              </p>

              {images.length > 0 && (
                <>
                  <h2 className="mt-8 text-sm font-semibold uppercase tracking-wide text-slate-500">
                    Photographs ({images.length})
                  </h2>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {images.map((image, index) => (
                      <a
                        key={image.url}
                        href={image.url}
                        target="_blank"
                        rel="noreferrer"
                        className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 transition hover:opacity-90"
                      >
                        <img
                          src={image.url}
                          alt={`Complaint photo ${index + 1}`}
                          className="h-36 w-full object-cover"
                          loading="lazy"
                        />
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-4">
              {complaint.currentEscalation && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                    Responsible Authority
                  </h3>
                  <p className="mt-1.5 text-sm font-semibold text-emerald-900">
                    {complaint.currentEscalation.authorityName}
                  </p>
                  {complaint.currentEscalation.department && (
                    <p className="text-sm text-emerald-800">
                      {complaint.currentEscalation.department}
                    </p>
                  )}
                  {complaint.currentEscalation.officialReferenceNumber && (
                    <p className="mt-2 font-mono text-xs text-emerald-800">
                      Ref: {complaint.currentEscalation.officialReferenceNumber}
                    </p>
                  )}
                  {complaint.currentEscalation.xPostUrl && (
                    <a
                      href={complaint.currentEscalation.xPostUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 underline hover:text-emerald-800"
                    >
                      View public X post
                    </a>
                  )}
                  {complaint.currentEscalation.notes && (
                    <p className="mt-2 text-xs text-emerald-800">
                      {complaint.currentEscalation.notes}
                    </p>
                  )}
                </div>
              )}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Location
                </h3>
                <p className="mt-1.5 text-sm text-slate-800">
                  {complaint.manualAddress}
                </p>
                {hasGps && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${complaint.location.coordinates[1]}&mlon=${complaint.location.coordinates[0]}#map=16/${complaint.location.coordinates[1]}/${complaint.location.coordinates[0]}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
                  >
                    📍 View on OpenStreetMap
                  </a>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Tracking ID
                </h3>
                <p className="mt-1.5 font-mono text-sm font-semibold text-slate-900">
                  {complaint.trackingId}
                </p>
              </div>
            </div>
          </div>

          <ResolutionVerificationPanel complaint={complaint} />

          <div className="mt-10 border-t border-slate-200 pt-8">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Status Timeline
            </h2>
            <div className="mt-5">
              <StatusTimeline entries={complaint.statusHistory} />
            </div>
            {complaint.escalationHistory?.length > 0 && (
              <div className="mt-8">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Escalation History
                </h2>
                <ul className="mt-4 space-y-3">
                  {complaint.escalationHistory.map((entry, index) => (
                    <li
                      key={index}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-800">
                          {entry.authorityName}
                          {entry.department ? ` — ${entry.department}` : ''}
                        </p>
                        <span className="text-xs text-slate-400">
                          {formatDateTime(entry.escalatedAt)}
                        </span>
                      </div>
                      {entry.officialReferenceNumber && (
                        <p className="mt-1 font-mono text-xs text-slate-600">
                          Ref: {entry.officialReferenceNumber}
                        </p>
                      )}
                      {entry.xPostUrl && (
                        <a
                          href={entry.xPostUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs font-medium text-emerald-700 underline"
                        >
                          View X post
                        </a>
                      )}
                      {entry.notes && (
                        <p className="mt-1 text-xs text-slate-600">{entry.notes}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {complaint.rejectionReason && (
              <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
                  Rejection reason
                </p>
                <p className="mt-1 text-sm text-rose-800">
                  {complaint.rejectionReason}
                </p>
              </div>
            )}
            <p className="mt-4 text-xs text-slate-400">
              Last updated{' '}
              {formatDateTime(complaint.updatedAt || complaint.createdAt)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
