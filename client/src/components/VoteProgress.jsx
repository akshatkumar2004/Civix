function Bar({ label, count, required, accent }) {
  const pct = required > 0 ? Math.min(100, Math.round((count / required) * 100)) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="text-slate-500">
          {count} / {required}
        </span>
      </div>
      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          role="progressbar"
          aria-label={`${label} progress`}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`h-full rounded-full transition-all ${accent}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function VoteProgress({ complaint, thresholds }) {
  const minConfirm = thresholds?.minConfirmVotes ?? 5;
  const minSupport = thresholds?.minSupportVotes ?? 10;
  const confirmCount = complaint.confirmCount ?? 0;
  const supportCount = complaint.supportCount ?? 0;

  return (
    <div className="space-y-3">
      <Bar
        label="Confirmations"
        count={confirmCount}
        required={minConfirm}
        accent="bg-sky-500"
      />
      <Bar
        label="Supports"
        count={supportCount}
        required={minSupport}
        accent="bg-emerald-500"
      />
    </div>
  );
}
