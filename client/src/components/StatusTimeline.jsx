import { statusLabel } from '../utils/complaintUtils.js';
import { formatDateTime } from '../utils/complaintUtils.js';

export function StatusTimeline({ entries }) {
  if (!entries || entries.length === 0) {
    return (
      <p className="text-sm text-slate-500">No status history available yet.</p>
    );
  }

  return (
    <ol className="relative ml-3 space-y-5 border-l border-slate-200 pl-6">
      {entries.map((entry, index) => (
        <li key={`${entry.changedAt?.toString?.() ?? index}-${index}`} className="relative">
          <span className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 ring-1 ring-emerald-200" />
          <div className="text-sm">
            <p className="font-semibold text-slate-900">
              {statusLabel(entry.toStatus)}
              {entry.fromStatus ? (
                <span className="font-normal text-slate-400">
                  {' '}
                  from {statusLabel(entry.fromStatus)}
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {formatDateTime(entry.changedAt)}
              {entry.actorRole ? ` · ${entry.actorRole}` : ''}
            </p>
            {entry.reason ? (
              <p className="mt-1 text-xs italic text-slate-500">{entry.reason}</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
