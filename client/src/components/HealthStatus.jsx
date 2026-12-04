import { useEffect, useState } from 'react';
import { fetchHealthStatus } from '../api/healthApi.js';

export function HealthStatus() {
  const [state, setState] = useState({
    loading: true,
    error: null,
    payload: null,
  });

  useEffect(() => {
    let active = true;

    async function loadHealth() {
      try {
        const result = await fetchHealthStatus();
        if (active) {
          setState({ loading: false, error: null, payload: result });
        }
      } catch (err) {
        if (active) {
          setState({
            loading: false,
            error: err?.message || 'Unable to reach backend API',
            payload: null,
          });
        }
      }
    }

    loadHealth();
    return () => {
      active = false;
    };
  }, []);

  if (state.loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm font-medium text-slate-600">
          Checking backend API status...
        </p>
      </div>
    );
  }

  if (state.error) {
    return (
      <div
        role="status"
        className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900 shadow-sm"
      >
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          <span className="text-sm font-semibold">Backend API Offline</span>
        </div>
        <p className="mt-1 text-xs text-amber-800">{state.error}</p>
      </div>
    );
  }

  const health = state.payload?.data;

  return (
    <div
      role="status"
      className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          <span className="text-sm font-semibold">Backend API Online</span>
        </div>
        <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
          DB: {health?.db || 'unknown'}
        </span>
      </div>

      {health?.thresholds && (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg bg-white/80 p-2">
            <dt className="text-slate-500">Min Confirm</dt>
            <dd className="font-semibold text-slate-900">
              {health.thresholds.minConfirmVotes}
            </dd>
          </div>
          <div className="rounded-lg bg-white/80 p-2">
            <dt className="text-slate-500">Min Support</dt>
            <dd className="font-semibold text-slate-900">
              {health.thresholds.minSupportVotes}
            </dd>
          </div>
          <div className="rounded-lg bg-white/80 p-2">
            <dt className="text-slate-500">Resolution Confirm</dt>
            <dd className="font-semibold text-slate-900">
              {health.thresholds.minResolutionConfirmVotes}
            </dd>
          </div>
          <div className="rounded-lg bg-white/80 p-2">
            <dt className="text-slate-500">Unresolved Flags</dt>
            <dd className="font-semibold text-slate-900">
              {health.thresholds.minUnresolvedFlags}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}

