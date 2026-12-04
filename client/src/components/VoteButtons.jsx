export function VoteButtons({ userVotes, onVote, voting, disabled }) {
  const confirmed = Boolean(userVotes?.confirmed);
  const supported = Boolean(userVotes?.supported);

  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        onClick={() => onVote('confirm')}
        disabled={disabled || confirmed || voting === 'confirm'}
        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed ${
          confirmed
            ? 'bg-sky-100 text-sky-700 ring-1 ring-sky-200'
            : 'bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-60'
        }`}
      >
        {confirmed ? '✓ Confirmed' : voting === 'confirm' ? 'Confirming...' : 'Confirm Issue'}
      </button>
      <button
        type="button"
        onClick={() => onVote('support')}
        disabled={disabled || supported || voting === 'support'}
        className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed ${
          supported
            ? 'bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200'
            : 'bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-60'
        }`}
      >
        {supported ? '✓ Supported' : voting === 'support' ? 'Supporting...' : 'Support Issue'}
      </button>
    </div>
  );
}
