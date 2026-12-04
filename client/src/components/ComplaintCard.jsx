import { Link } from 'react-router-dom';
import { StatusBadge, CategoryBadge } from './StatusBadge.jsx';
import { formatDate } from '../utils/complaintUtils.js';

export function ComplaintCard({ complaint }) {
  const firstImage = complaint?.images?.[0]?.url;

  return (
    <Link
      to={`/complaints/${complaint._id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
    >
      <div className="flex items-start gap-4 p-5">
        {firstImage ? (
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
            <img
              src={firstImage}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl text-slate-400">
            📍
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tracking-wide text-slate-500">
              {complaint.trackingId}
            </span>
            <CategoryBadge category={complaint.category} />
            <StatusBadge status={complaint.status} />
          </div>
          <h3 className="mt-2 truncate text-base font-semibold text-slate-900 group-hover:text-emerald-700">
            {complaint.title}
          </h3>
          <p className="mt-1 line-clamp-2 text-sm text-slate-600">
            {complaint.description}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {formatDate(complaint.createdAt)}
          </p>
        </div>
      </div>
    </Link>
  );
}
