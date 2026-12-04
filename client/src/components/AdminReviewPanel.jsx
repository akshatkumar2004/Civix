import { useCallback, useEffect, useState } from 'react';
import {
  addEscalationUpdate,
  listCommunityReviewQueue,
  reviewComplaint,
  updateComplaintStatus,
} from '../api/adminApi.js';
import { getApiErrorMessage } from '../api/apiClient.js';
import { COMPLAINT_CATEGORIES } from '../utils/complaintUtils.js';
import { CategoryBadge, StatusBadge } from './StatusBadge.jsx';
import { StatusTimeline } from './StatusTimeline.jsx';
import { formatDate, formatDateTime } from '../utils/complaintUtils.js';

const EMPTY_FORM = {
  authorityName: '',
  department: '',
  contact: '',
  officialReferenceNumber: '',
  xPostUrl: '',
  notes: '',
};

export function AdminReviewPanel() {
  const [queue, setQueue] = useState({ loading: true, error: '', items: [] });
  const [filters, setFilters] = useState({ category: '', search: '' });
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [escUpdate, setEscUpdate] = useState('');
  const [escError, setEscError] = useState('');
  const [escalationNote, setEscalationNote] = useState('');

  const loadQueue = useCallback(async () => {
    setQueue((p) => ({ ...p, loading: true, error: '' }));
    try {
      const params = { limit: 50 };
      if (filters.category) params.category = filters.category;
      if (filters.search.trim()) params.search = filters.search.trim();
      const res = await listCommunityReviewQueue(params);
      const items = res?.data?.complaints || [];
      setQueue({ loading: false, error: '', items });
      setSelected((current) => {
        if (!current) return null;
        const stillThere = items.find((c) => c._id === current._id);
        return stillThere || null;
      });
    } catch (err) {
      setQueue({
        loading: false,
        error: getApiErrorMessage(err, 'Failed to load the review queue'),
        items: [],
      });
    }
  }, [filters.category, filters.search]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  function selectComplaint(complaint) {
    setSelected(complaint);
    setForm(EMPTY_FORM);
    setFormError('');
    setRejectOpen(false);
    setRejectReason('');
    setRejectError('');
    setEscUpdate('');
    setEscError('');
  }

  function handleFormChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleApprove() {
    if (!form.authorityName.trim() || !form.department.trim()) {
      setFormError('Responsible authority and department are required to approve.');
      return;
    }
    setBusy('approve');
    setFormError('');
    try {
      const res = await reviewComplaint(selected._id, {
        decision: 'approve',
        authorityName: form.authorityName.trim(),
        department: form.department.trim(),
        contact: form.contact.trim(),
        officialReferenceNumber: form.officialReferenceNumber.trim(),
        xPostUrl: form.xPostUrl.trim(),
        notes: form.notes.trim(),
      });
      setSelected(res?.data?.complaint || null);
      setForm(EMPTY_FORM);
      await loadQueue();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Failed to approve complaint'));
    } finally {
      setBusy('');
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) {
      setRejectError('A rejection reason is required.');
      return;
    }
    setBusy('reject');
    setRejectError('');
    try {
      const res = await reviewComplaint(selected._id, {
        decision: 'reject',
        rejectionReason: rejectReason.trim(),
      });
      setSelected(res?.data?.complaint || null);
      setRejectOpen(false);
      setRejectReason('');
      await loadQueue();
    } catch (err) {
      setRejectError(getApiErrorMessage(err, 'Failed to reject complaint'));
    } finally {
      setBusy('');
    }
  }

  async function handleEscalationUpdate() {
    if (!escUpdate.trim()) {
      setEscError('Add a note describing the update.');
      return;
    }
    setBusy('escalation');
    setEscError('');
    try {
      const res = await addEscalationUpdate(selected._id, {
        notes: escUpdate.trim(),
        officialReferenceNumber:
          form.officialReferenceNumber.trim() || selected?.currentEscalation?.officialReferenceNumber || '',
        xPostUrl: form.xPostUrl.trim() || selected?.currentEscalation?.xPostUrl || '',
      });
      setSelected(res?.data?.complaint || null);
      setEscUpdate('');
      await loadQueue();
    } catch (err) {
      setEscError(getApiErrorMessage(err, 'Failed to update escalation'));
    } finally {
      setBusy('');
    }
  }

  async function handleMarkInProgress() {
    setBusy('in_progress');
    setEscError('');
    try {
      const res = await updateComplaintStatus(selected._id, {
        toStatus: 'in_progress',
        note: escalationNote.trim() || 'Marked as in progress',
      });
      setSelected(res?.data?.complaint || null);
      setEscalationNote('');
      await loadQueue();
    } catch (err) {
      setEscError(getApiErrorMessage(err, 'Failed to update status'));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Community Review Queue</h2>
            <p className="mt-1 text-sm text-slate-600">
              Complaints that reached both thresholds and await your review.
            </p>
          </div>
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
            {queue.items.length} pending
          </span>
        </div>

        {/* Filters */}
        <div className="mt-4 flex flex-wrap gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
            Category
            <select
              value={filters.category}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, category: event.target.value }))
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
            >
              <option value="">All categories</option>
              {COMPLAINT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
            Locality / search
            <input
              type="text"
              value={filters.search}
              onChange={(event) =>
                setFilters((prev) => ({ ...prev, search: event.target.value }))
              }
              placeholder="Address, title, description..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
          </label>
          <button
            type="button"
            onClick={loadQueue}
            className="self-end rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Apply filters
          </button>
        </div>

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
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {queue.items.map((c) => (
              <li key={c._id}>
                <button
                  type="button"
                  onClick={() => selectComplaint(c)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    selected?._id === c._id
                      ? 'border-indigo-400 bg-indigo-50/60 ring-1 ring-indigo-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      {c.trackingId}
                    </span>
                    <CategoryBadge category={c.category} />
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-slate-800">{c.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    📍 {c.manualAddress}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {c.confirmCount} confirmations · {c.supportCount} supports ·{' '}
                    {formatDate(c.createdAt)}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Review — {selected.trackingId}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{selected.title}</p>
            </div>
            <StatusBadge status={selected.status} />
          </div>

          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            {/* Left: details */}
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Description</h3>
                <p className="mt-1.5 text-sm text-slate-700">{selected.description}</p>
              </div>
              {selected.images?.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Photographs ({selected.images.length})
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selected.images.map((image, i) => (
                      <a
                        key={image.url}
                        href={image.url}
                        target="_blank"
                        rel="noreferrer"
                        className="overflow-hidden rounded-lg border border-slate-200"
                      >
                        <img
                          src={image.url}
                          alt={`Photo ${i + 1}`}
                          className="h-24 w-24 object-cover"
                          loading="lazy"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Location &amp; votes
                </h3>
                <p className="mt-1.5 text-sm text-slate-800">{selected.manualAddress}</p>
                <p className="mt-2 text-sm text-slate-600">
                  {selected.confirmCount} confirmations · {selected.supportCount} supports
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Reported {formatDateTime(selected.createdAt)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status history</h3>
                <div className="mt-3">
                  <StatusTimeline entries={selected.statusHistory} compact />
                </div>
              </div>
            </div>

            {/* Right: actions */}
            <div className="space-y-5">
              {selected.status === 'admin_review' && (
                <>
                  <div className="rounded-xl border border-slate-200 p-4">
                    <h3 className="text-sm font-semibold text-slate-800">Approve &amp; escalate</h3>
                    <div className="mt-3 space-y-2.5">
                      <input name="authorityName" value={form.authorityName} onChange={handleFormChange}
                        placeholder="Responsible authority *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      <input name="department" value={form.department} onChange={handleFormChange}
                        placeholder="Department *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      <input name="contact" value={form.contact} onChange={handleFormChange}
                        placeholder="Contact (optional)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      <input name="officialReferenceNumber" value={form.officialReferenceNumber} onChange={handleFormChange}
                        placeholder="Official complaint reference (optional)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      <input name="xPostUrl" value={form.xPostUrl} onChange={handleFormChange}
                        placeholder="https://x.com/... (optional)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                      <textarea name="notes" value={form.notes} onChange={handleFormChange}
                        placeholder="Admin remarks (optional)" rows={2} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    {formError && <p className="mt-2 text-xs text-red-600">{formError}</p>}
                    <button type="button" onClick={handleApprove} disabled={busy === 'approve'}
                      className="mt-3 w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60">
                      {busy === 'approve' ? 'Approving...' : 'Approve & Escalate'}
                    </button>
                  </div>

                  <div className="rounded-xl border border-rose-200 p-4">
                    <h3 className="text-sm font-semibold text-rose-800">Reject complaint</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Rejection is permanent and requires a reason.
                    </p>
                    <button type="button" onClick={() => { setRejectOpen(true); setRejectError(''); }}
                      disabled={busy === 'reject'}
                      className="mt-3 w-full rounded-lg border border-rose-300 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60">
                      Reject Complaint
                    </button>
                  </div>
                </>
              )}

              {selected.status === 'escalated' && (
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-800">Escalation updates</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Append updates (reference received, X published, authority contact).
                  </p>
                  <textarea value={escUpdate} onChange={(e) => setEscUpdate(e.target.value)}
                    placeholder="Update note (e.g. Authority acknowledged complaint)"
                    rows={2} className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <input name="officialReferenceNumber" value={form.officialReferenceNumber} onChange={handleFormChange}
                      placeholder="Official reference" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    <input name="xPostUrl" value={form.xPostUrl} onChange={handleFormChange}
                      placeholder="https://x.com/..." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  {escError && <p className="mt-2 text-xs text-red-600">{escError}</p>}
                  <button type="button" onClick={handleEscalationUpdate} disabled={busy === 'escalation'}
                    className="mt-3 w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60">
                    {busy === 'escalation' ? 'Saving...' : 'Append Update'}
                  </button>
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <label className="text-xs font-medium text-slate-600">Mark in progress</label>
                    <input value={escalationNote} onChange={(e) => setEscalationNote(e.target.value)}
                      placeholder="Optional note" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                    <button type="button" onClick={handleMarkInProgress} disabled={busy === 'in_progress'}
                      className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60">
                      {busy === 'in_progress' ? 'Updating...' : 'Mark as In Progress'}
                    </button>
                  </div>
                </div>
              )}

              {selected.escalationHistory?.length > 0 && (
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="text-sm font-semibold text-slate-800">Escalation history</h3>
                  <ul className="mt-3 space-y-3">
                    {selected.escalationHistory.map((entry, index) => (
                      <li key={index} className="rounded-lg bg-slate-50 p-3">
                        <p className="text-xs font-semibold text-slate-700">
                          {entry.authorityName}
                          {entry.department ? ` — ${entry.department}` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatDateTime(entry.escalatedAt)}
                        </p>
                        {entry.officialReferenceNumber && (
                          <p className="mt-1 font-mono text-xs text-slate-600">
                            Ref: {entry.officialReferenceNumber}
                          </p>
                        )}
                        {entry.xPostUrl && (
                          <p className="mt-1 text-xs">
                            <a href={entry.xPostUrl} target="_blank" rel="noreferrer"
                              className="text-emerald-700 underline">
                              View X post
                            </a>
                          </p>
                        )}
                        {entry.notes && (
                          <p className="mt-1 text-xs text-slate-600">{entry.notes}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {rejectOpen && selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Reject complaint</h3>
            <p className="mt-1 text-sm text-slate-600">
              {selected.trackingId} — {selected.title}
            </p>
            <textarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="Rejection reason (required)"
              rows={4}
              autoFocus
              className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {rejectError && <p className="mt-2 text-xs text-red-600">{rejectError}</p>}
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setRejectOpen(false)} disabled={busy === 'reject'}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={handleReject} disabled={busy === 'reject'}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60">
                {busy === 'reject' ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
