// Real Phase 4 E2E against the LIVE backend (MongoDB Atlas) — no mocks.
// Covers: approval flow, rejection flow, and Phase 4 security rules.
// Uses dedicated test citizens and dedicated test complaints only; unrelated
// records are never touched. Never prints credentials.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';

const BASE = 'http://localhost:5000/api/v1';
const MIN_CONFIRM = 5;
const MIN_SUPPORT = 10;
const ADMIN_EMAIL = process.env.ADMIN_SEED_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_SEED_PASSWORD;

const results = [];
function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
function extractCookie(res) {
  const setCookie = res.headers.getSetCookie?.() || [];
  const raw = setCookie[0] || res.headers.get('set-cookie') || '';
  const match = raw.match(/civix_token=[^;]+/);
  return match ? match[0] : '';
}
async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Cookie = token;
  let payload;
  if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json, headers: res.headers };
}
async function registerCitizen(email, password) {
  const res = await api('/auth/register', { method: 'POST', body: { name: 'E2E Citizen', email, password } });
  return { status: res.status, cookie: extractCookie(res) };
}
async function login(email, password) {
  const res = await api('/auth/login', { method: 'POST', body: { email, password } });
  return { status: res.status, cookie: extractCookie(res) };
}

async function setVotes(complaintId, tag, password) {
  // Use 10 dedicated voters: 5 confirm + 10 support (voters 0-4 confirm; all 10 support)
  const voters = [];
  for (let i = 0; i < 10; i += 1) {
    const r = await registerCitizen(`${tag}-voter${i}@civix.test`, password);
    voters.push(r.cookie);
  }
  for (let i = 0; i < 5; i += 1) {
    await api(`/complaints/${complaintId}/votes/confirm`, { method: 'POST', token: voters[i] });
  }
  for (let i = 0; i < 10; i += 1) {
    await api(`/complaints/${complaintId}/votes/support`, { method: 'POST', token: voters[i] });
  }
}

const epoch = Date.now();
const tag = `e2e-p4-${epoch}`;
const password = 'Phase4E2E!2026x';
const reporterEmail = `${tag}-reporter@civix.test`;

let adminCookie = '';
let reporterCookie = '';

// ---- Admin login ----
{
  const r = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  record('Admin login (seeded account)', r.status === 200 && r.cookie.length > 0, `status=${r.status}`);
  adminCookie = r.cookie;
}
// ---- Reporter citizen ----
{
  const r = await registerCitizen(reporterEmail, password);
  record('Register reporter citizen', r.status === 201, `status=${r.status}`);
  reporterCookie = r.cookie;
}

// ===================== TEST 1: APPROVAL FLOW =====================
let approvalComplaintId = '';
let approvalTrackingId = '';
{
  const res = await api('/complaints', {
    method: 'POST',
    token: reporterCookie,
    body: { title: 'E2E P4 water leak (approval)', description: 'Real Phase 4 approval flow.', category: 'water', manualAddress: '101 E2E Street, Springfield' },
  });
  record('Submit approval-flow complaint', res.status === 201, `status=${res.status}`);
  if (res.status === 201) {
    approvalComplaintId = res.json.data.complaint._id;
    approvalTrackingId = res.json.data.complaint.trackingId;
    record('Approval tracking ID generated', typeof approvalTrackingId === 'string' && approvalTrackingId.length > 0, approvalTrackingId);
  }
}
await setVotes(approvalComplaintId, `${tag}-appr`, password);
let approvalStatus = '';
{
  const res = await api(`/complaints/${approvalComplaintId}`);
  approvalStatus = res.json?.data?.complaint?.status || '';
  record('Approval complaint entered admin_review', approvalStatus === 'admin_review', `status=${approvalStatus}`);
}
// Admin queue shows it
{
  const res = await api('/admin/community-review', { token: adminCookie });
  const inQueue = (res.json?.data?.complaints || []).some((c) => c._id === approvalComplaintId);
  record('Complaint appears in admin review queue', res.status === 200 && inQueue, `status=${res.status}`);
}
// Citizen cannot approve
{
  const res = await api(`/admin/community-review`, { token: reporterCookie });
  record('Citizen blocked from admin queue', res.status === 403, `status=${res.status}`);
}
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/review`, {
    method: 'POST', token: reporterCookie,
    body: { decision: 'approve', authorityName: 'X', department: 'Y' },
  });
  record('Citizen cannot approve', res.status === 403, `status=${res.status}`);
}
// Invalid X URL rejected
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/review`, {
    method: 'POST', token: adminCookie,
    body: { decision: 'approve', authorityName: 'Water Authority', department: 'Operations', xPostUrl: 'http://x.com/not-https' },
  });
  record('Invalid (non-HTTPS) X URL rejected', res.status === 400, `status=${res.status}`);
}
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/review`, {
    method: 'POST', token: adminCookie,
    body: { decision: 'approve', authorityName: 'Water Authority', department: 'Operations', xPostUrl: 'https://evil.com/foo' },
  });
  record('Disallowed X URL hostname rejected', res.status === 400, `status=${res.status}`);
}
// Approve with valid TEST-only X URL (not claimed published)
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/review`, {
    method: 'POST', token: adminCookie,
    body: {
      decision: 'approve',
      authorityName: 'Springfield Water Authority',
      department: 'Operations',
      contact: 'ops@water.example',
      officialReferenceNumber: 'TEST-REF-9001',
      xPostUrl: 'https://twitter.com/civix_test/status/123',
      notes: 'TEST approval — X post is a test URL, not actually published',
    },
  });
  record('Admin approves complaint', res.status === 200, `status=${res.status}`);
  const c = res.json?.data?.complaint;
  if (c) {
    record('Status transitioned to escalated', c.status === 'escalated', `status=${c.status}`);
    record('Escalation history appended', Array.isArray(c.escalationHistory) && c.escalationHistory.length === 1, `count=${c.escalationHistory?.length}`);
    const entry = c.escalationHistory?.[0] || {};
    record('Authority + department recorded', entry.authorityName === 'Springfield Water Authority' && entry.department === 'Operations', `${entry.authorityName} / ${entry.department}`);
    record('TEST reference recorded', entry.officialReferenceNumber === 'TEST-REF-9001', entry.officialReferenceNumber);
    record('Status history has admin_review->escalated', Array.isArray(c.statusHistory) && c.statusHistory.some((h) => h.fromStatus === 'admin_review' && h.toStatus === 'escalated'));
  }
}
// Duplicate escalation action prevented (review again on non-admin_review)
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/review`, {
    method: 'POST', token: adminCookie,
    body: { decision: 'approve', authorityName: 'Water Authority', department: 'Operations' },
  });
  record('Duplicate review action prevented (not admin_review)', res.status === 409, `status=${res.status} (${res.json?.message})`);
}
// Escalation update + in_progress
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/escalation`, {
    method: 'PATCH', token: adminCookie,
    body: { officialReferenceNumber: 'TEST-REF-9002', notes: 'Department acknowledged complaint (TEST)' },
  });
  record('Escalation update appended', res.status === 200 && Array.isArray(res.json?.data?.complaint?.escalationHistory) && res.json.data.complaint.escalationHistory.length === 2, `count=${res.json?.data?.complaint?.escalationHistory?.length}`);
}
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/status`, {
    method: 'PATCH', token: adminCookie,
    body: { toStatus: 'in_progress' },
  });
  record('Status updated to in_progress', res.status === 200 && res.json?.data?.complaint?.status === 'in_progress', `status=${res.json?.data?.complaint?.status}`);
}
// Invalid transition rejected (in_progress -> escalated is not allowed)
{
  const res = await api(`/admin/complaints/${approvalComplaintId}/status`, {
    method: 'PATCH', token: adminCookie,
    body: { toStatus: 'escalated' },
  });
  const after = await api(`/complaints/${approvalComplaintId}`);
  const stillInProgress = after.json?.data?.complaint?.status === 'in_progress';
  record('Invalid status transition rejected (state preserved)', res.status >= 400 && stillInProgress, `status=${res.status}, still=${after.json?.data?.complaint?.status}`);
}
// Citizen sees escalation details
{
  const res = await api(`/complaints/${approvalComplaintId}`);
  const c = res.json?.data?.complaint;
  record('Citizen sees escalation details', res.status === 200 && c?.currentEscalation?.authorityName === 'Springfield Water Authority' && c?.status === 'in_progress', `status=${c?.status}`);
}

// ===================== TEST 2: REJECTION FLOW =====================
let rejectionComplaintId = '';
{
  const res = await api('/complaints', {
    method: 'POST', token: reporterCookie,
    body: { title: 'E2E P4 garbage (rejection)', description: 'Real Phase 4 rejection flow.', category: 'garbage', manualAddress: '102 E2E Street, Springfield' },
  });
  record('Submit rejection-flow complaint', res.status === 201, `status=${res.status}`);
  if (res.status === 201) rejectionComplaintId = res.json.data.complaint._id;
}
await setVotes(rejectionComplaintId, `${tag}-rej`, password);
{
  const res = await api(`/complaints/${rejectionComplaintId}`);
  record('Rejection complaint entered admin_review', res.json?.data?.complaint?.status === 'admin_review', `status=${res.json?.data?.complaint?.status}`);
}
// Reject without reason -> refused
{
  const res = await api(`/admin/complaints/${rejectionComplaintId}/review`, {
    method: 'POST', token: adminCookie,
    body: { decision: 'reject' },
  });
  record('Rejection without reason refused', res.status === 400, `status=${res.status} (${res.json?.message})`);
}
// Reject with reason
{
  const res = await api(`/admin/complaints/${rejectionComplaintId}/review`, {
    method: 'POST', token: adminCookie,
    body: { decision: 'reject', rejectionReason: 'Duplicate report of an existing ticket (TEST)' },
  });
  const c = res.json?.data?.complaint;
  record('Admin rejects complaint with reason', res.status === 200 && c?.status === 'rejected', `status=${c?.status}`);
  record('Rejection reason recorded', c?.rejectionReason === 'Duplicate report of an existing ticket (TEST)', c?.rejectionReason);
  record('Rejection status history appended', Array.isArray(c?.statusHistory) && c.statusHistory.some((h) => h.fromStatus === 'admin_review' && h.toStatus === 'rejected'));
}
{
  const res = await api(`/complaints/${rejectionComplaintId}`);
  record('Citizen sees rejection reason', res.json?.data?.complaint?.rejectionReason === 'Duplicate report of an existing ticket (TEST)');
}

console.log(`\nApproval tracking ID: ${approvalTrackingId}`);
console.log(`Rejection complaint ID: ${rejectionComplaintId}`);
const failed = results.filter((r) => !r.passed).length;
console.log(`\nTOTAL: ${results.length} checks, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
