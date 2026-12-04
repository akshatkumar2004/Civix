export const MAX_COMPLAINT_IMAGES = 3;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

export const COMPLAINT_CATEGORIES = [
  'water',
  'electricity',
  'roads',
  'garbage',
  'drainage',
  'streetlights',
  'other',
];

export const CATEGORY_LABELS = {
  water: 'Water',
  electricity: 'Electricity',
  roads: 'Roads',
  garbage: 'Garbage',
  drainage: 'Drainage',
  streetlights: 'Streetlights',
  other: 'Other',
};

export const STATUS_LABELS = {
  submitted: 'Submitted',
  community_review: 'Community Review',
  admin_review: 'Admin Review',
  escalated: 'Escalated',
  in_progress: 'In Progress',
  awaiting_resolution_verification: 'Awaiting Resolution Verification',
  resolved: 'Resolved',
  rejected: 'Rejected',
  reopened: 'Reopened',
};

export const STATUS_BADGE_STYLES = {
  submitted: 'bg-slate-100 text-slate-700 ring-slate-200',
  community_review: 'bg-sky-50 text-sky-700 ring-sky-200',
  admin_review: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  escalated: 'bg-amber-50 text-amber-700 ring-amber-200',
  in_progress: 'bg-blue-50 text-blue-700 ring-blue-200',
  awaiting_resolution_verification: 'bg-purple-50 text-purple-700 ring-purple-200',
  resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  reopened: 'bg-orange-50 text-orange-700 ring-orange-200',
};

export function categoryLabel(category) {
  return CATEGORY_LABELS[category] || category || 'Other';
}

export function statusLabel(status) {
  return STATUS_LABELS[status] || status || 'Unknown';
}

export function statusBadgeStyle(status) {
  return STATUS_BADGE_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200';
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Validate a single image file against the backend rules. Returns an error
 * string, or `null` if the file is acceptable.
 */
export function validateImageFile(file) {
  const mime = (file?.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.includes(mime)) {
    return 'Only JPEG, PNG, or WEBP images are allowed';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Each image must be 5MB or smaller';
  }
  return null;
}
