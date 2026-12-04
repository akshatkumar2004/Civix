import { Link } from 'react-router-dom';
import { CategoryBadge, StatusBadge } from './StatusBadge.jsx';
import { VoteButtons } from './VoteButtons.jsx';
import { VoteProgress } from './VoteProgress.jsx';

export function CommunityIssueCard({ complaint, userVotes, thresholds, onVote, voting, disabled }) {
  const firstImage = complaint?.images?.[0]?.url;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <Link to={`/complaints/${complaint._id}`} className="group block">
        {firstImage ? (
          <div className="h-44 w-full overflow-hidden bg-slate-100">
            <img
              src={firstImage}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        ) : (
          <div className="flex h-44 w-full items-center justify-center bg-slate-100 text-4xl text-slate-300">
            📍
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wide text-slate-500">
            {complaint.trackingId}
          </span>
          <CategoryBadge category={complaint.category} />
          <StatusBadge status={complaint.status} />
        </div>

        <Link to={`/complaints/${complaint._id}`} className="mt-2 block">
          <h3 className="text-base font-semibold text-slate-900 group-hover:text-emerald-700">
            {complaint.title}
          </h3>
        </Link>

        <p className="mt-1 line-clamp-3 text-sm text-slate-600">
          {complaint.description}
        </p>

        <p className="mt-3 text-xs text-slate-500">
          📍 {complaint.manualAddress}
        </p>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <VoteProgress complaint={complaint} thresholds={thresholds} />
        </div>

        <div className="mt-4 pt-1">
          <VoteButtons
            userVotes={userVotes}
            onVote={onVote}
            voting={voting}
            disabled={disabled}
          />
        </div>
      </div>
    </div>
  );
}
