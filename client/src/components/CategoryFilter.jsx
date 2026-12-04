import { COMPLAINT_CATEGORIES, categoryLabel } from '../utils/complaintUtils.js';

export function CategoryFilter({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => onChange('')}
        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
          value === ''
            ? 'bg-slate-900 text-white'
            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
        }`}
      >
        All
      </button>
      {COMPLAINT_CATEGORIES.map((cat) => (
        <button
          key={cat}
          type="button"
          onClick={() => onChange(cat)}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold capitalize transition ${
            value === cat
              ? 'bg-slate-900 text-white'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
          }`}
        >
          {categoryLabel(cat)}
        </button>
      ))}
    </div>
  );
}
