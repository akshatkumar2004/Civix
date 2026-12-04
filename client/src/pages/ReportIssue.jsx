import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createComplaint } from '../api/complaintsApi.js';
import {
  COMPLAINT_CATEGORIES,
  MAX_COMPLAINT_IMAGES,
  categoryLabel,
  validateImageFile,
} from '../utils/complaintUtils.js';

const EMPTY_FORM = {
  title: '',
  description: '',
  category: '',
  manualAddress: '',
};

export function ReportIssue() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [images, setImages] = useState([]); // [{ file, url }]
  const [imageError, setImageError] = useState('');
  const [geo, setGeo] = useState({ lat: null, lng: null, locating: false });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [submitted, setSubmitted] = useState(null);
  const [submitError, setSubmitError] = useState('');

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  }

  function handleFiles(selected) {
    setImageError('');
    const remaining = MAX_COMPLAINT_IMAGES - images.length;
    if (remaining <= 0) {
      setImageError(`You can upload at most ${MAX_COMPLAINT_IMAGES} photos.`);
      return;
    }

    const next = [...images];
    let firstError = '';
    for (const file of Array.from(selected).slice(0, remaining)) {
      const validationError = validateImageFile(file);
      if (validationError) {
        firstError = firstError || validationError;
        continue;
      }
      const url =
        typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';
      next.push({ file, url });
    }

    if (firstError) setImageError(firstError);
    setImages(next);
  }

  function removeImage(index) {
    setImages((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next;
    });
    setImageError('');
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      setErrors((prev) => ({
        ...prev,
        location: 'Geolocation is not supported by this browser.',
      }));
      return;
    }
    setGeo((prev) => ({ ...prev, locating: true }));
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeo({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          locating: false,
        });
        setErrors((prev) => ({ ...prev, location: '' }));
      },
      () => {
        setGeo((prev) => ({ ...prev, locating: false }));
        setErrors((prev) => ({
          ...prev,
          location: 'Could not detect your location. Please allow access or skip.',
        }));
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  }

  function validate() {
    const next = {};
    if (form.title.trim().length < 5) {
      next.title = 'Title must be at least 5 characters.';
    }
    if (form.description.trim().length < 10) {
      next.description = 'Description must be at least 10 characters.';
    }
    if (!form.category) {
      next.category = 'Please select a category.';
    }
    if (form.manualAddress.trim().length < 5) {
      next.manualAddress = 'Please enter a street address or landmark (min 5 characters).';
    }
    return next;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError('');
    setProgress(0);
    try {
      const fields = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        manualAddress: form.manualAddress.trim(),
      };
      if (geo.lat !== null && geo.lng !== null) {
        fields.lat = geo.lat;
        fields.lng = geo.lng;
      }
      const response = await createComplaint({
        fields,
        files: images.map((img) => img.file),
        onUploadProgress: (event) => {
          if (event.total) {
            setProgress(Math.round((event.loaded / event.total) * 100));
          }
        },
      });
      setSubmitted(response?.data?.complaint || response?.data);
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.errors
          ?.map((item) => item.message)
          .join(' ') ||
        error?.message ||
        'Failed to submit your complaint. Please try again.';
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-white text-center shadow-sm">
          <div className="bg-emerald-600 px-6 py-8 text-white">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/20 text-3xl">
              ✓
            </div>
            <h1 className="mt-4 text-2xl font-bold">Complaint Submitted</h1>
            <p className="mt-1 text-sm text-emerald-100">
              Your report is now in community review.
            </p>
          </div>
          <div className="p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Your tracking ID
            </p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              {submitted.trackingId}
            </p>
            <p className="mt-4 text-sm text-slate-600">
              Save this ID to check the status of your complaint at any time.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to={`/complaints/${submitted._id}`}
                className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                View Details
              </Link>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(null);
                  setForm(EMPTY_FORM);
                  setImages([]);
                  setGeo({ lat: null, lng: null, locating: false });
                  setProgress(0);
                }}
                className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Report Another Issue
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          Citizen Reporting
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Report a Civic Issue
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Describe the problem, add up to 3 photos, and tell us where it is.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="p-6 sm:p-8">
            <div className="space-y-5">
              <label className="block">
                <span className="text-sm font-medium text-slate-700">Title</span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(event) => updateField('title', event.target.value)}
                  placeholder="e.g. Streetlight out on Ashok Nagar road"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
                {errors.title && (
                  <span role="alert" className="mt-1 block text-xs text-rose-600">
                    {errors.title}
                  </span>
                )}
              </label>

              <label className="block">
                <span className="text-sm font-medium text-slate-700">
                  Description
                </span>
                <textarea
                  value={form.description}
                  onChange={(event) =>
                    updateField('description', event.target.value)
                  }
                  rows={4}
                  placeholder="Describe the issue, impact, and any helpful details..."
                  className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
                {errors.description && (
                  <span role="alert" className="mt-1 block text-xs text-rose-600">
                    {errors.description}
                  </span>
                )}
              </label>

              <label className="block">
                <span className="text-sm font-medium text-slate-700">Category</span>
                <select
                  value={form.category}
                  onChange={(event) => updateField('category', event.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  <option value="">Select a category...</option>
                  {COMPLAINT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {categoryLabel(category)}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <span role="alert" className="mt-1 block text-xs text-rose-600">
                    {errors.category}
                  </span>
                )}
              </label>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Photographs (up to {MAX_COMPLAINT_IMAGES})
              </h2>
              <span className="text-xs text-slate-500">
                JPEG, PNG or WEBP · 5MB max each
              </span>
            </div>

            {images.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-3">
                {images.map((image, index) => (
                  <div
                    key={image.url}
                    className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                  >
                    <img
                      src={image.url || undefined}
                      alt={`Upload preview ${index + 1}`}
                      className="h-24 w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Remove image ${index + 1}`}
                      onClick={() => removeImage(index)}
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/70 text-white transition hover:bg-rose-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-50">
                <span>📷</span>
                {images.length > 0 ? 'Add more photos' : 'Choose photos'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={submitting}
                  onChange={(event) => {
                    handleFiles(event.target.files);
                    event.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
              {imageError && (
                <span role="alert" className="mt-1.5 block text-xs text-rose-600">
                  {imageError}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="p-6 sm:p-8">
            <h2 className="text-base font-semibold text-slate-900">Location</h2>

            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm">
                  <p className="font-medium text-slate-700">
                    Optional GPS coordinates
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {geo.lat !== null && geo.lng !== null
                      ? `${geo.lat.toFixed(5)}, ${geo.lng.toFixed(5)}`
                      : 'Detect your current location, or leave empty.'}
                  </p>
                </div>
                <div className="flex gap-2">
                  {geo.lat !== null && geo.lng !== null ? (
                    <button
                      type="button"
                      onClick={() => setGeo({ lat: null, lng: null, locating: false })}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={detectLocation}
                      disabled={geo.locating}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                    >
                      {geo.locating ? 'Detecting...' : 'Detect location'}
                    </button>
                  )}
                </div>
              </div>
              {errors.location && (
                <p role="alert" className="text-xs text-rose-600">
                  {errors.location}
                </p>
              )}

              <label className="block">
                <span className="text-sm font-medium text-slate-700">
                  Street / Landmark address <span className="text-rose-600">*</span>
                </span>
                <input
                  type="text"
                  value={form.manualAddress}
                  onChange={(event) =>
                    updateField('manualAddress', event.target.value)
                  }
                  placeholder="e.g. 12th Main Road, near City Park, Ward 4"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
                {errors.manualAddress && (
                  <span role="alert" className="mt-1 block text-xs text-rose-600">
                    {errors.manualAddress}
                  </span>
                )}
              </label>
            </div>
          </div>
        </div>

        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            {submitError}
          </div>
        )}

        <div className="flex flex-col items-stretch gap-3">
          {submitting && (
            <div className="w-full">
              <div className="flex justify-between text-xs font-medium text-slate-500">
                <span>Uploading...</span>
                <span>{progress}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Submit Complaint'}
          </button>
        </div>
      </form>
    </div>
  );
}
