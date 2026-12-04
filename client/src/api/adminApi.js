import { apiClient } from './apiClient.js';

export async function listAdminNotifications(params = {}) {
  const response = await apiClient.get('/admin/notifications', { params });
  return response.data;
}

export async function markAdminNotificationRead(id) {
  const response = await apiClient.patch(`/admin/notifications/${id}/read`);
  return response.data;
}

export async function listCommunityReviewQueue(params = {}) {
  const response = await apiClient.get('/admin/community-review', { params });
  return response.data;
}

export async function reviewComplaint(id, payload) {
  const response = await apiClient.post(`/admin/complaints/${id}/review`, payload);
  return response.data;
}

export async function addEscalationUpdate(id, payload) {
  const response = await apiClient.patch(
    `/admin/complaints/${id}/escalation`,
    payload
  );
  return response.data;
}

export async function updateComplaintStatus(id, payload) {
  const response = await apiClient.patch(`/admin/complaints/${id}/status`, payload);
  return response.data;
}

/** Admin marks an escalated/in-progress complaint as reported resolved. */
export async function submitResolution(id, { fields, files = [] } = {}) {
  const formData = new FormData();
  formData.append('summary', fields.summary);
  if (fields.workCompletedAt) {
    formData.append('workCompletedAt', fields.workCompletedAt);
  }
  if (fields.notes) {
    formData.append('notes', fields.notes);
  }
  for (const file of files) {
    formData.append('images', file);
  }
  const response = await apiClient.post(`/admin/complaints/${id}/resolution`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return response.data;
}

/** Admin final decision: resolved or reopened (with mandatory reason). */
export async function decideResolution(id, payload) {
  const response = await apiClient.post(
    `/admin/complaints/${id}/resolution/decision`,
    payload
  );
  return response.data;
}

/** Admin reads citizen resolution verification records for a complaint. */
export async function listResolutionRecords(id) {
  const response = await apiClient.get(`/admin/complaints/${id}/resolution/records`);
  return response.data;
}
