import { useCallback, useEffect, useState } from 'react';
import {
  confirmResolution,
  flagUnresolved,
  getMyResolutionState,
  getResolutionCounts,
} from '../api/complaintsApi.js';
import { getApiErrorMessage } from '../api/apiClient.js';
import { useAuth } from '../hooks/useAuth.js';
import { ResolutionProgress } from './ResolutionProgress.jsx';
import { formatDate } from '../utils/complaintUtils.js';

const DEFAULT_COUNTS = { confirmedResolvedCount: 0, flaggedUnresolvedCount: 0 };

export function ResolutionVerificationPanel({ complaint }) {
  const { user, isAuthenticated } = useAuth();
  const isCitizen = isAuthenticated && user?.role === 'citizen';
  const awaiting = complaint?.status === 'awaiting_resolution_verification';
  const report = complaint?.currentResolutionReport;

  const [counts, setCounts] = useState(DEFAULT_COUNTS);
  const [myState, setMyState] = useState({ responded: false, decision: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [files, setFiles] = useState([]);

  const load = useCallback(async () => {
    if (!awaiting) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [countsRes, meRes] = await Promise.all([
        getResolutionCounts(complaint._id),
        isCitizen ? getMyResolutionState(complaint._id) : Promise.resolve(null),
      ]);
      setCounts(countsRes?.data?.counts || DEFAULT_COUNTS);
      if (meRes) {
        setMyState(meRes?.data?.state || { responded: false, decision: null });
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load resolution verification.'));
    } finally {
      setLoading(false);
    }
  }, [awaiting, complaint?._id, isCitizen]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleConfirm() {
    setBusy('confirm');
    setError('');
    try {
      await confirmResolution(complaint._id);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to confirm resolution.'));
    } finally {
      setBusy('');
    }
  }

  async function handleFlag() {
    setBusy('flag');
    setError('');
    try {
      await flagUnresolved(complaint._id, { note, files });
      setNote('');
      setFiles([]);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to flag unresolved issue.'));
    } finally {
      setBusy('');
    }
  }

  if (!awaiting) {
    return null;
  }

  const responded = myState.responded;

  return (
    <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Resolution Verification</h2>
          <p className="mt-1 text-sm text-slate-600">
            The authority reported this issue resolved. Citizens can confirm or
            flag the resolution before the final decision.
          </p>
        </div>
        {report && (
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
            Reported resolved {report.workCompletedAt ? formatDate(report.workCompletedAt) : ''}
          </span>
        )}
      </div>

      {report && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm text-emerald-900">{report.summary}</p>
          {report.notes && (
            <p className="mt-1.5 text-xs text-emerald-800">{report.notes}</p>
          )}
          {report.evidenceImages?.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {report.evidenceImages.map((img) => (
                <a
                  key={img.url}
                  href={img.url}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-lg border border-emerald-200"
                >
                  <img src={img.url} alt="Resolution evidence" className="h-24 w-24 object-cover" loading="lazy" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Loading verification...</p>
      ) : (
        <>
          <div className="mt-5">
            <ResolutionProgress counts={counts} />
          </div>

          {error && (
            <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {isCitizen ? (
            responded ? (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                You responded in this cycle:{" "}
                <span className="font-semibold text-slate-800">
                  {myState.decision === 'confirm_resolved' ? 'Confirmed resolved' : 'Flagged unresolved'}
                </span>
                . Your response has been recorded.
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={busy === 'confirm'}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60 sm:w-auto"
                >
                  {busy === 'confirm' ? 'Submitting...' : '✓ Confirm Resolved'}
                </button>

                <div className="rounded-xl border border-rose-200 p-4">
                  <p className="text-sm font-semibold text-rose-800">Flag as unresolved</p>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional explanation of what is still broken"
                    rows={2}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => setFiles(Array.from(e.target.files || []))}
                    className="mt-2 block w-full text-xs text-slate-500"
                  />
                  {files.length > 0 && (
                    <p className="mt-1 text-xs text-slate-500">
                      {files.length} evidence photo{files.length > 1 ? 's' : ''} selected.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleFlag}
                    disabled={busy === 'flag'}
                    className="mt-3 w-full rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                  >
                    {busy === 'flag' ? 'Submitting...' : 'Flag Unresolved'}
                  </button>
                </div>
              </div>
            )
          ) : (
            <p className="mt-5 text-xs text-slate-400">
              Log in as a citizen to participate in resolution verification.
            </p>
          )}
        </>
      )}
    </div>
  );
}
