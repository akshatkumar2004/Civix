import { useState } from 'react';
import { getApiErrorMessage } from '../api/apiClient.js';

export function LocationFilter({ value, onChange, onNearby, detecting }) {
  const [error, setError] = useState('');

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser');
      return;
    }
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          ...value,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        onNearby?.();
      },
      () => setError('Could not read your location'),
      { timeout: 10000 }
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <input
        type="text"
        value={value.search || ''}
        onChange={(e) => onChange({ ...value, search: e.target.value })}
        placeholder="Search locality or address..."
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 sm:w-auto sm:flex-1"
      />
      <button
        type="button"
        onClick={handleUseMyLocation}
        disabled={detecting}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-600 px-3.5 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
      >
        {detecting ? 'Detecting...' : '📍 Use my location'}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
