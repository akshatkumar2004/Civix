import { apiClient } from './apiClient.js';

/**
 * Create a complaint. Sends `multipart/form-data` with the exact field names
 * the backend expects: `title`, `description`, `category`, `manualAddress`,
 * optional `lat`/`lng`, and up to 3 files under the `images` field.
 */
export async function createComplaint({ fields, files, onUploadProgress } = {}) {
  const formData = new FormData();
  formData.append('title', fields.title);
  formData.append('description', fields.description);
  formData.append('category', fields.category);
  formData.append('manualAddress', fields.manualAddress);

  if (fields.lat !== undefined && fields.lng !== undefined) {
    formData.append('lat', String(fields.lat));
    formData.append('lng', String(fields.lng));
  }

  for (const file of files) {
    formData.append('images', file);
  }

  const response = await apiClient.post('/complaints', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    // Uploads of up to 3 x 5MB need more time than the default 10s.
    timeout: 60000,
    onUploadProgress,
  });
  return response.data;
}

export async function listComplaints(params = {}) {
  const response = await apiClient.get('/complaints', { params });
  return response.data;
}

/**
 * Fetch the authenticated citizen's own complaints. Ownership is determined
 * exclusively on the server from the session user via `GET /complaints/my`;
 * no client-supplied reporter id is ever sent.
 */
export async function listMyComplaints(params = {}) {
  const response = await apiClient.get('/complaints/my', { params });
  return response.data;
}

export async function getComplaintByTrackingId(trackingId) {
  const response = await apiClient.get(
    `/complaints/track/${encodeURIComponent(trackingId)}`
  );
  return response.data;
}

export async function getComplaintById(id) {
  const response = await apiClient.get(`/complaints/${id}`);
  return response.data;
}

export async function listCommunityFeed(params = {}) {
  const response = await apiClient.get('/complaints/community', { params });
  return response.data;
}

/** Cast a vote (confirm|support). Voter identity comes from the session cookie. */
export async function castVote(id, type) {
  const response = await apiClient.post(`/complaints/${id}/votes/${type}`);
  return response.data;
}

/** Get the authenticated user's vote state for a complaint. */
export async function getMyVotes(id) {
  const response = await apiClient.get(`/complaints/${id}/votes/me`);
  return response.data;
}

/** Citizen confirms the reported resolution (awaiting verification). */
export async function confirmResolution(id) {
  const response = await apiClient.post(`/complaints/${id}/resolution/confirm`);
  return response.data;
}

/** Citizen flags the issue as unresolved, with optional note and evidence photo. */
export async function flagUnresolved(id, { note = '', files = [] } = {}) {
  const formData = new FormData();
  if (note.trim()) {
    formData.append('note', note.trim());
  }
  for (const file of files) {
    formData.append('images', file);
  }
  const response = await apiClient.post(`/complaints/${id}/resolution/flag`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return response.data;
}

export async function getResolutionCounts(id) {
  const response = await apiClient.get(`/complaints/${id}/resolution/counts`);
  return response.data;
}

export async function getMyResolutionState(id) {
  const response = await apiClient.get(`/complaints/${id}/resolution/me`);
  return response.data;
}
