import { useCallback, useEffect, useState } from 'react';
import {
  decideResolution,
  listResolutionRecords,
  submitResolution,
} from '../api/adminApi.js';
import { listComplaints } from '../api/complaintsApi.js';
import { getApiErrorMessage } from '../api/apiClient.js';
import { CategoryBadge, StatusBadge } from './StatusBadge.jsx';
import { ResolutionProgress } from './ResolutionProgress.jsx';
import { formatDate, formatDateTime } from '../utils/complaintUtils.js';

const REPORTABLE_STATUSES = ['escalated', 'in_progress'];

export function AdminResolutionPanel() {
  const [reportable, setReportable] = useState({ loading: true, error: '', items: [] });
  const [queue, setQueue] = useState({ loading: true, error: '', items: [] });
  const [selected, setSelected] = useState(null);
  const [records, setRecords] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const [reportForm, setReportForm] = useState({
    summary: '',
    workCompletedAt: '',
    notes: '',
  });
  const [reportFiles, setReportFiles] = useState([]);
  const [reportError, setReportError] = useState('');

  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenError, setReopenError] = useState('');

  const loadAll = useCallback(async () => {
    setReportable((p) => ({ ...p, loading: true, error: '' }));
    setQueue((p) => ({ ...p, loading: true, error: '' }));
    try {
      const [reportableRes, queueRes] = await Promise.all([
        listComplaints({ status: 'escalated', limit: 50 }),
        listComplaints({ status: 'awaiting_resolution_verification', limit: 50 }),
      ]);
      const escalated = reportableRes?.data?.complaints || [];
      const inProgressRes = await listComplaints({ status: 'in_progress', limit: 50 });
      const inProgress = inProgressRes?.data?.complaints || [];
      const reportableItems = [...escalated, ...inProgress];
      setReportable({ loading: false, error: '', items: reportableItems });
      setQueue({ loading: false, error: '', items: queueRes?.data?.complaints || [] });
    } catch (err) {
      setReportable({ loading: false, error: getApiErrorMessage(err), items: [] });
      setQueue({ loading: false, error: getApiErrorMessage(err), items: [] });
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadRecords = useCallback(async (complaintId) => {
    try {
      const body = await listResolutionRecords(complaintId);
      setRecords(body?.data?.records || []);
    } catch {
      setRecords([]);
    }
  }, []);

  function selectComplaint(c) {
    setSelected(c);
    setError('');
    setRecords([]);
    setReopenOpen(false);
    setReopenReason('');
    setReopenError('');
    setReportError('');
    if (c.status === 'awaiting_resolution_verification') {
      loadRecords(c._id);
    }
  }

  function handleReportChange(event) {
    const { name, value } = event.target;
    setReportForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmitResolution() {
    if (!reportForm.summary.trim()) {
      setReportError('A resolution summary is required.');
      return;
    }
    setBusy('report');
    setReportError('');
    try {
      const res = await submitResolution(selected._id, {
        fields: {
          summary: reportForm.summary.trim(),
          workCompletedAt: reportForm.workCompletedAt,
          notes: reportForm.notes.trim(),
        },
        files: reportFiles,
      });
      setSelected(res?.data?.complaint || null);
      setReportForm({ summary: '', workCompletedAt: '', notes: '' });
      setReportFiles([]);
      await loadAll();
    } catch (err) {
      setReportError(getApiErrorMessage(err, 'Failed to submit resolution'));
    } finally {
      setBusy('');
    }
  }

  async function handleResolve() {
    setBusy('resolve');
    setError('');
    try {
      const res = await decideResolution(selected._id, { decision: 'resolved' });
      setSelected(res?.data?.complaint || null);
      await loadAll();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to mark resolved'));
    } finally {
      setBusy('');
    }
  }

  async function handleReopen() {
    if (!reopenReason.trim()) {
      setReopenError('A reason is required to reopen a complaint.');
      return;
    }
    setBusy('reopen');
    setReopenError('');
    try {
      const res = await decideResolution(selected._id, {
        decision: 'reopened',
        reason: reopenReason.trim(),
      });
      setSelected(res?.data?.complaint || null);
      setReopenOpen(false);
      setReopenReason('');
      await loadAll();
    } catch (err) {
      setReopenError(getApiErrorMessage(err, 'Failed to reopen complaint'));
    } finally {
      setBusy('');
    }
  }

  const report = selected?.currentResolutionReport;
  const counts = selected?.resolutionSummary || {};

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Resolution Review</h2>
            <p className="mt-1 text-sm text-slate-600">
              Complaints reported resolved that await your final decision.
            </p>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
            {queue.items.length} awaiting final decision
          </span>
        </div>

        {queue.error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {queue.error}
          </div>
        )}

        {queue.loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading resolution queue...</p>
        ) : queue.items.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            No complaints awaiting final resolution.
          </div>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {queue.items.map((c) => (
              <li key={c._id}>
                <button
                  type="button"
                  onClick={() => selectComplaint(c)}
                  className={`w-full rounded-xl border p-4 text-left transition ${selected?._id === c._id
                    ? 'border-emerald-400 bg-emerald-50/60 ring-1 ring-emerald-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">{c.trackingId}</span>
                    <CategoryBadge category={c.category} />
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-800">{c.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.resolutionSummary?.confirmedResolvedCount || 0} confirmations ·{' '}
                    {c.resolutionSummary?.flaggedUnresolvedCount || 0} flags · cycle{' '}
                    {c.verificationCycle}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Report Resolved</h2>
            <p className="mt-1 text-sm text-slate-600">
              Escalated or in-progress complaints you can mark as reported resolved.
            </p>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
            {reportable.items.length} eligible
          </span>
        </div>

        {reportable.error && (
          <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {reportable.error}
          </div>
        )}

        {reportable.loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading reportable complaints...</p>
        ) : reportable.items.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
            No escalated or in-progress complaints to report resolved.
          </div>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {reportable.items.map((c) => (
              <li key={c._id}>
                <button
                  type="button"
                  onClick={() => selectComplaint(c)}
                  className={`w-full rounded-xl border p-4 text-left transition ${selected?._id === c._id
                    ? 'border-emerald-400 bg-emerald-50/60 ring-1 ring-emerald-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">{c.trackingId}</span>
                    <CategoryBadge category={c.category} />
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-800">{c.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {c.resolutionSummary?.confirmedResolvedCount || 0} confirmations ·{' '}
                    {c.resolutionSummary?.flaggedUnresolvedCount || 0} flags
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && selected.status === 'awaiting_resolution_verification' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Final Decision — {selected.trackingId}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{selected.title}</p>
            </div>
            <StatusBadge status={selected.status} />
          </div>

          {report && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-sm text-emerald-900">{report.summary}</p>
              {report.notes && <p className="mt-1.5 text-xs text-emerald-800">{report.notes}</p>}
              {report.evidenceImages?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {report.evidenceImages.map((img) => (
                    <a key={img.url} href={img.url} target="_blank" rel="noreferrer"
                      className="overflow-hidden rounded-lg border border-emerald-200">
                      <img src={img.url} alt="Evidence" className="h-24 w-24 object-cover" loading="lazy" />
                    </a>
                  ))}
                </div>
              )}
              <p className="mt-2 text-xs text-emerald-700">
                Reported resolved {formatDate(report.submittedAt)}
              </p>
            </div>
          )}

          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Votes</h3>
                <div className="mt-3">
                  <ResolutionProgress counts={counts} />
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Citizen responses ({records.length})
                </h3>
                {records.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">No responses recorded yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {records.map((r, i) => (
                      <li key={i} className="rounded-lg bg-white p-3 text-sm">
                        <span className="font-semibold text-slate-700">
                          {r.decision === 'confirm_resolved' ? 'Confirmed resolved' : 'Flagged unresolved'}
                        </span>
                        <span className="ml-2 text-xs text-slate-400">cycle {r.verificationCycle}</span>
                        {r.note && <p className="mt-1 text-xs text-slate-600">{r.note}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {selected.resolutionHistory?.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Previous cycles</h3>
                  <ul className="mt-3 space-y-2">
                    {selected.resolutionHistory.map((h, i) => (
                      <li key={i} className="rounded-lg bg-white p-3 text-xs text-slate-600">
                        Cycle {h.cycle}: {h.confirmedResolvedCount} confirmations ·{' '}
                        {h.flaggedUnresolvedCount} flags · outcome {h.outcome} ·{' '}
                        {formatDateTime(h.decidedAt)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
              <button
                type="button"
                onClick={handleResolve}
                disabled={busy === 'resolve'}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
              >
                {busy === 'resolve' ? 'Submitting...' : 'Mark Resolved'}
              </button>
              <button
                type="button"
                onClick={() => { setReopenOpen(true); setReopenError(''); }}
                disabled={busy === 'reopen'}
                className="w-full rounded-lg border border-rose-300 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
              >
                Reopen Complaint
              </button>
              <p className="text-xs text-slate-400">
                Reopening increments the verification cycle and archives the current summary.
              </p>
            </div>
          </div>
        </section>
      )}

      {selected && REPORTABLE_STATUSES.includes(selected.status) && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Report Resolved</h2>
              <p className="mt-1 text-sm text-slate-600">{selected.trackingId} — {selected.title}</p>
            </div>
            <StatusBadge status={selected.status} />
          </div>

          <div className="mt-4 space-y-3">
            <textarea
              name="summary"
              value={reportForm.summary}
              onChange={handleReportChange}
              placeholder="Resolution summary (required)"
              rows={3}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                name="workCompletedAt"
                type="date"
                value={reportForm.workCompletedAt}
                onChange={handleReportChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => setReportFiles(Array.from(e.target.files || []))}
                className="block w-full text-xs text-slate-500"
              />
            </div>
            <textarea
              name="notes"
              value={reportForm.notes}
              onChange={handleReportChange}
              placeholder="Admin remarks (optional)"
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {reportError && <p className="text-xs text-red-600">{reportError}</p>}
            <button
              type="button"
              onClick={handleSubmitResolution}
              disabled={busy === 'report'}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {busy === 'report' ? 'Submitting...' : 'Mark as Reported Resolved'}
            </button>
          </div>
        </section>
      )}

      {reopenOpen && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Reopen complaint</h3>
            <p className="mt-1 text-sm text-slate-600">
              {selected.trackingId} — {selected.title}
            </p>
            <textarea
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Reason for reopening (required)"
              rows={4}
              autoFocus
              className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {reopenError && <p className="mt-2 text-xs text-red-600">{reopenError}</p>}
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setReopenOpen(false)} disabled={busy === 'reopen'}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={handleReopen} disabled={busy === 'reopen'}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60">
                {busy === 'reopen' ? 'Reopening...' : 'Confirm Reopen'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setSelected(null)}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
          Clear selection
        </button>
        <button type="button" onClick={loadAll}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
          Refresh
        </button>
      </div>
    </div>
  );
}
