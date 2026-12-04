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

export function ResolutionProgress({ counts }) {
  const confirmed = counts?.confirmedResolvedCount ?? 0;
  const flagged = counts?.flaggedUnresolvedCount ?? 0;
  const minConfirm = 3;
  const minFlags = 2;

  return (
    <div className="space-y-3">
      <Bar
        label="Confirmations"
        count={confirmed}
        required={minConfirm}
        accent="bg-emerald-500"
      />
      <Bar
        label="Unresolved flags"
        count={flagged}
        required={minFlags}
        accent="bg-rose-500"
      />
    </div>
  );
}
