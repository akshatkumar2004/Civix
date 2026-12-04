import {
  categoryLabel,
  statusBadgeStyle,
  statusLabel,
} from '../utils/complaintUtils.js';

export function StatusBadge({ status, className = '' }) {
  const base =
    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1';
  return (
    <span className={`${base} ${statusBadgeStyle(status)} ${className}`}>
      {statusLabel(status)}
    </span>
  );
}

export function CategoryBadge({ category, className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700 ${className}`}
    >
      {categoryLabel(category)}
    </span>
  );
}
