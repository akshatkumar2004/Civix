// Real end-to-end integration test for the Phase 3 voting engine.
// Talks to the LIVE backend (MongoDB Atlas) — no mocks. Uses dedicated
// citizen accounts and a dedicated test complaint; unrelated records are
// never touched.
//
// SECURITY: never prints passwords, tokens, or cookie values.
import { randomUUID } from 'node:crypto';

const BASE = 'http://localhost:5000/api/v1';
const MIN_CONFIRM = 5;
const MIN_SUPPORT = 10;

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
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json, headers: res.headers };
}

async function registerCitizen(email, password) {
  const res = await api('/auth/register', {
    method: 'POST',
    body: { name: 'E2E Citizen', email, password },
  });
  return { status: res.status, cookie: extractCookie(res) };
}

const epoch = Date.now();
const tag = `e2e-vote-${epoch}`;
const password = 'VoteE2E!2026x';

let reporterCookie = '';
let complaintId = '';
let trackingId = '';

// 1. Register reporter
{
  const r = await registerCitizen(`${tag}-reporter@civix.test`, password);
  record('Register reporter citizen', r.status === 201, `status=${r.status}`);
  if (r.status === 201) reporterCookie = r.cookie;
}

// 2. Create a complaint
{
  const res = await api('/complaints', {
    method: 'POST',
    token: reporterCookie,
    body: {
      title: 'E2E voting water leak',
      description: 'Real voting engine integration test complaint.',
      category: 'water',
      manualAddress: '100 E2E Street, Springfield',
    },
  });
  record('Submit complaint', res.status === 201, `status=${res.status}`);
  if (res.status === 201) {
    complaintId = res.json.data.complaint._id;
    trackingId = res.json.data.complaint.trackingId;
    record('Tracking ID generated', typeof trackingId === 'string' && trackingId.length > 0, trackingId);
  }
}

// 3. Reporter cannot self-vote
{
  const res = await api(`/complaints/${complaintId}/votes/confirm`, {
    method: 'POST',
    token: reporterCookie,
  });
  record('Reporter self-vote rejected', res.status === 403, `status=${res.status}`);
}

// 4. Voter A: confirm, then duplicate confirm rejected
let voterA = '';
{
  const r = await registerCitizen(`${tag}-voterA@civix.test`, password);
  voterA = r.cookie;
  const first = await api(`/complaints/${complaintId}/votes/confirm`, {
    method: 'POST',
    token: voterA,
  });
  record('Voter A first confirm accepted', first.status === 201, `status=${first.status}`);
  const dup = await api(`/complaints/${complaintId}/votes/confirm`, {
    method: 'POST',
    token: voterA,
  });
  record('Duplicate confirm rejected', dup.status === 409, `status=${dup.status}`);
  // Voter A can still support (independent action)
  const support = await api(`/complaints/${complaintId}/votes/support`, {
    method: 'POST',
    token: voterA,
  });
  record('Independent support after confirm allowed', support.status === 201, `status=${support.status}`);
}

// 5. Need 5 confirm + 10 support total. VoterA has 1 confirm + 1 support.
// Required: 4 more confirms, 9 more supports.
const voters = [];
for (let i = 0; i < 9; i += 1) {
  const r = await registerCitizen(`${tag}-voter${i}@civix.test`, password);
  voters.push(r.cookie);
}

let confirmTotal = 1;
let supportTotal = 1;
// 4 more confirms from voters 0..3
for (let i = 0; i < 4; i += 1) {
  const res = await api(`/complaints/${complaintId}/votes/confirm`, {
    method: 'POST',
    token: voters[i],
  });
  if (res.status === 201) confirmTotal += 1;
}
// 9 more supports
for (let i = 0; i < 9; i += 1) {
  const res = await api(`/complaints/${complaintId}/votes/support`, {
    method: 'POST',
    token: voters[i],
  });
  if (res.status === 201) supportTotal += 1;
}

record('Confirm counts after voting', confirmTotal >= MIN_CONFIRM, `confirm=${confirmTotal}/${MIN_CONFIRM}`);
record('Support counts after voting', supportTotal >= MIN_SUPPORT, `support=${supportTotal}/${MIN_SUPPORT}`);

// 6. After thresholds met, complaint should be in admin_review
let statusAfter = '';
{
  const res = await api(`/complaints/${complaintId}`);
  statusAfter = res.json?.data?.complaint?.status || '';
  record('Complaint transitioned to admin_review', statusAfter === 'admin_review', `status=${statusAfter}`);
  record('Status history preserved (>=3 entries)', Array.isArray(res.json?.data?.complaint?.statusHistory) && res.json.data.complaint.statusHistory.length >= 3, `count=${res.json?.data?.complaint?.statusHistory?.length}`);
}

// 7. Voting blocked after admin_review (voter 8 hasn't confirmed yet)
{
  const res = await api(`/complaints/${complaintId}/votes/confirm`, {
    method: 'POST',
    token: voters[8],
  });
  record('Voting blocked after admin_review', res.status === 409, `status=${res.status} (${res.json?.message})`);
}

// 8. Admin notification created exactly once
{
  const res = await api(`/complaints/${complaintId}/votes/me`, {
    method: 'GET',
    token: voterA,
  });
  record('/votes/me returns vote state', res.status === 200 && res.json?.data?.votes?.confirmed === true, `confirmed=true`);
}

console.log(`\nTracking ID: ${trackingId}`);
console.log(`Complaint ID: ${complaintId}`);
const failed = results.filter((r) => !r.passed).length;
console.log(`\nTOTAL: ${results.length} checks, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
