import { useCallback, useEffect, useState } from 'react';
import { castVote, getMyVotes, listCommunityFeed } from '../api/complaintsApi.js';
import { getApiErrorMessage } from '../api/apiClient.js';
import { useAuth } from '../hooks/useAuth.js';
import { CommunityIssueCard } from '../components/CommunityIssueCard.jsx';
import { CategoryFilter } from '../components/CategoryFilter.jsx';
import { LocationFilter } from '../components/LocationFilter.jsx';

const PAGE_SIZE = 12;

export function CommunityIssues() {
  const { isAuthenticated } = useAuth();
  const [filters, setFilters] = useState({ category: '', search: '' });
  const [nearby, setNearby] = useState({ active: false, lat: null, lng: null });
  const [detecting, setDetecting] = useState(false);
  const [state, setState] = useState({
    loading: true,
    error: '',
    complaints: [],
    page: 1,
    total: 0,
  });
  const [userVotes, setUserVotes] = useState({});
  const [voting, setVoting] = useState({});

  const loadFeed = useCallback(
    async (nextPage = 1) => {
      setState((prev) => ({ ...prev, loading: true, error: '' }));
      try {
        const params = {
          page: nextPage,
          limit: PAGE_SIZE,
          sort: 'recent',
        };
        if (filters.category) params.category = filters.category;
        if (filters.search?.trim()) params.search = filters.search.trim();
        if (nearby.active && nearby.lat != null && nearby.lng != null) {
          params.lat = nearby.lat;
          params.lng = nearby.lng;
        }

        const res = await listCommunityFeed(params);
        setState({
          loading: false,
          error: '',
          complaints: res?.data?.complaints || [],
          page: nextPage,
          total: res?.meta?.total || 0,
        });

        if (isAuthenticated) {
          const votes = {};
          await Promise.all(
            (res?.data?.complaints || []).map(async (c) => {
              try {
                const v = await getMyVotes(c._id);
                votes[c._id] = v?.data?.votes || {};
              } catch {
                votes[c._id] = {};
              }
            })
          );
          setUserVotes(votes);
        }
      } catch (err) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: getApiErrorMessage(err, 'Failed to load community issues'),
        }));
      }
    },
    [filters, nearby, isAuthenticated]
  );

  useEffect(() => {
    loadFeed(1);
  }, [loadFeed]);

  function handleVote(complaintId, type) {
    setVoting((prev) => ({ ...prev, [`${complaintId}:${type}`]: true }));
    castVote(complaintId, type)
      .then(() => loadFeed(state.page))
      .catch((err) => {
        // Refresh so the UI reflects the real server state even on error.
        loadFeed(state.page);
        setState((prev) => ({
          ...prev,
          error: getApiErrorMessage(err, 'Vote failed'),
        }));
      })
      .finally(() => {
        setVoting((prev) => ({ ...prev, [`${complaintId}:${type}`]: false }));
      });
  }

  function handleNearby() {
    setDetecting(true);
    setNearby((prev) => ({ ...prev, active: true }));
    // Re-fetch after the LocationFilter updates lat/lng via onChange.
    setDetecting(false);
  }

  const hasNext = state.page * PAGE_SIZE < state.total;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <span className="inline-flex rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-emerald-300">
        Community Feed
      </span>
      <h1 className="mt-3 text-2xl font-bold text-slate-900">
        Open Community Issues
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-slate-600">
        Review and support civic issues your neighbours have reported. Independent{' '}
        <strong>Confirm</strong> and <strong>Support</strong> actions help
        verified complaints reach admin review.
      </p>

      <div className="mt-6 space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <CategoryFilter
            value={filters.category}
            onChange={(category) => setFilters((p) => ({ ...p, category }))}
          />
          <div className="mt-4">
            <LocationFilter
              value={filters}
              onChange={(next) => {
                setFilters({ category: filters.category, search: next.search });
                setNearby({
                  active: next.lat != null,
                  lat: next.lat ?? null,
                  lng: next.lng ?? null,
                });
              }}
              onNearby={() => setNearby((prev) => ({ ...prev, active: true }))}
              detecting={detecting}
            />
          </div>
        </div>

        {state.error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {state.error}
          </div>
        )}

        {state.loading && state.complaints.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Loading community issues...
          </div>
        ) : state.complaints.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-3xl">🗳️</p>
            <p className="mt-2 text-sm font-semibold text-slate-700">
              No open voting issues
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Nothing currently in community review matching these filters.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {state.complaints.map((c) => (
              <CommunityIssueCard
                key={c._id}
                complaint={c}
                userVotes={userVotes[c._id]}
                onVote={(type) => handleVote(c._id, type)}
                voting={voting[`${c._id}:confirm`] ? 'confirm' : voting[`${c._id}:support`] ? 'support' : ''}
                disabled={!isAuthenticated}
              />
            ))}
          </div>
        )}

        {state.complaints.length > 0 && (
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => loadFeed(state.page - 1)}
              disabled={state.page <= 1 || state.loading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              ← Previous
            </button>
            <span className="text-xs text-slate-500">
              Page {state.page} of {Math.max(1, Math.ceil(state.total / PAGE_SIZE))}
            </span>
            <button
              type="button"
              onClick={() => loadFeed(state.page + 1)}
              disabled={!hasNext || state.loading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
