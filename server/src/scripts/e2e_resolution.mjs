// Phase 5 real E2E: Resolution Verification & Reopening.
// Talks to the LIVE backend (MongoDB Atlas + Cloudinary) — no mocks.
// Uses dedicated @civix.test accounts and dedicated TEST complaints only.
//
// Rate-limit strategy: a SINGLE shared voter pool is created once and reused
// across all workflows (the DB's per-complaint vote indexes permit this),
// which cuts registrations from ~40 to ~13. All heavy-auth calls are spaced
// >=600ms, and a 429 triggers adaptive backoff (2s) with a bounded retry.
// A 429 that persists is reported explicitly, never silently ignored.
import 'dotenv/config';

const BASE = 'http://localhost:5000/api/v1';
const MIN_CONFIRM = 5;
const MIN_SUPPORT = 10;
const MIN_RESOLUTION_CONFIRM = 3;
const MIN_UNRESOLVED_FLAGS = 2;

const results = [];
function record(name, passed, detail = '') {
  results.push({ name, passed, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function throttle() {
  await sleep(600);
}

async function api(path, { method = 'GET', token, body, form, retries = 3 } = {}) {
  await throttle();
  const headers = {};
  if (token) headers.Cookie = token;
  let payload;
  if (form) {
    payload = form;
  } else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  if (res.status === 429 && retries > 0) {
    console.log(`  [429] ${method} ${path} — backing off 2s (retries left ${retries - 1})`);
    await sleep(2000);
    return api(path, { method, token, body, form, retries: retries - 1 });
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch { /* non-JSON */ }
  return { status: res.status, json, headers: res.headers };
}

function extractCookie(res) {
  const setCookie = res.headers.getSetCookie?.() || [];
  const raw = setCookie[0] || res.headers.get('set-cookie') || '';
  const match = raw.match(/civix_token=[^;]+/);
  return match ? match[0] : '';
}

const password = 'ResE2E!2026x';
const epoch = Date.now();
const tag = `e2e-res-${epoch}`;

async function registerCitizen(email, password) {
  const res = await api('/auth/register', {
    method: 'POST',
    body: { name: 'E2E Citizen', email, password },
  });
  if (res.status === 429) {
    console.log(`  ERROR: register ${email} rate-limited persistently (429)`);
  }
  return { status: res.status, cookie: extractCookie(res) };
}

function pngBuffer() {
  const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  return Buffer.from(b64, 'base64');
}

// ---- Shared voter pool (created once, reused across all workflows) ----
const pool = [];
async function buildPool() {
  for (let i = 0; i < 10; i += 1) {
    const r = await registerCitizen(`${tag}-pool${i}@civix.test`, password);
    if (r.status === 201 && r.cookie) pool.push(r.cookie);
    else record(`Pool voter ${i} registered`, false, `status=${r.status}`);
  }
}

async function reachAdminReview(reporterCookie, title) {
  const res = await api('/complaints', {
    method: 'POST',
    token: reporterCookie,
    body: {
      title,
      description: 'Real Phase 5 E2E resolution test complaint.',
      category: 'water',
      manualAddress: '400 E2E Ave, Springfield',
    },
  });
  if (res.status !== 201) {
    record(`Submit complaint (${title})`, false, `status=${res.status}`);
    return null;
  }
  const c = res.json.data.complaint;
  record('Complaint created with tracking ID', typeof c.trackingId === 'string' && c.trackingId.length > 0, c.trackingId);

  for (let i = 0; i < 5; i += 1) {
    const vr = await api(`/complaints/${c._id}/votes/confirm`, { method: 'POST', token: pool[i] });
    if (vr.status !== 201) record(`confirm #${i + 1}`, false, `status=${vr.status} ${vr.json?.message}`);
  }
  for (let i = 0; i < 10; i += 1) {
    const vs = await api(`/complaints/${c._id}/votes/support`, { method: 'POST', token: pool[i] });
    if (vs.status !== 201) record(`support #${i + 1}`, false, `status=${vs.status} ${vs.json?.message}`);
  }
  const after = await api(`/complaints/${c._id}`);
  const status = after.json?.data?.complaint?.status || '';
  record(`Complaint reached admin_review (${title})`, status === 'admin_review', `status=${status}`);
  return { id: c._id, trackingId: c.trackingId };
}

async function adminApprove(adminCookie, complaintId) {
  const res = await api(`/admin/complaints/${complaintId}/review`, {
    method: 'POST',
    token: adminCookie,
    body: {
      decision: 'approve',
      authorityName: 'Springfield Water Authority',
      department: 'Operations',
      officialReferenceNumber: 'TEST-REF-5100',
      notes: 'TEST approval for E2E resolution verification',
    },
  });
  record('Admin approves complaint (escalated)', res.status === 200 && res.json?.data?.complaint?.status === 'escalated', `status=${res.json?.data?.complaint?.status || res.status}`);
  return res.json?.data?.complaint;
}

async function submitResolutionReport(adminCookie, complaintId) {
  const form = new FormData();
  form.append('summary', 'TEST resolution: leak fixed by crew on-site.');
  form.append('notes', 'TEST evidence upload');
  form.append('images', new Blob([pngBuffer()], { type: 'image/png' }), 'evidence.png');
  const res = await api(`/admin/complaints/${complaintId}/resolution`, {
    method: 'POST',
    token: adminCookie,
    form,
  });
  record('Admin submits resolution report with evidence', res.status === 200 && res.json?.data?.complaint?.status === 'awaiting_resolution_verification', `status=${res.json?.data?.complaint?.status || res.status}`);
  return res.json?.data?.complaint;
}

// ---- Main ----
let adminCookie = '';
{
  const r = await api('/auth/login', {
    method: 'POST',
    body: { email: process.env.ADMIN_SEED_EMAIL, password: process.env.ADMIN_SEED_PASSWORD },
  });
  adminCookie = extractCookie(r);
  record('Admin login (seeded account)', r.status === 200 && adminCookie.length > 0, `status=${r.status}`);
}

await buildPool();
record('Shared voter pool created (10 citizens)', pool.length === 10, `count=${pool.length}`);

// ================= WORKFLOW A: RESOLUTION SUCCESS =================
{
  const rt = `${tag}-a`;
  const rep = await registerCitizen(`${rt}-reporter@civix.test`, password);
  record('A: reporter citizen registered', rep.status === 201, `status=${rep.status}`);

  const c = await reachAdminReview(rep.cookie, `${rt} leak`);
  if (c) {
    const escalated = await adminApprove(adminCookie, c.id);
    if (escalated?.status === 'escalated') {
      const awaiting = await submitResolutionReport(adminCookie, c.id);
      if (awaiting?.status === 'awaiting_resolution_verification') {
        const confirmers = [pool[0], pool[1], pool[2]];
        for (let i = 0; i < 3; i += 1) {
          const res = await api(`/complaints/${c.id}/resolution/confirm`, { method: 'POST', token: confirmers[i] });
          if (res.status !== 201) record(`A: citizen ${i} confirms resolved`, false, `status=${res.status} ${res.json?.message}`);
        }
        const dup = await api(`/complaints/${c.id}/resolution/confirm`, { method: 'POST', token: confirmers[0] });
        record('A: duplicate confirmation rejected (same citizen, same cycle)', dup.status === 409, `status=${dup.status}`);

        const counts = await api(`/complaints/${c.id}/resolution/counts`, { token: confirmers[0] });
        const activeCounts = counts.json?.data?.counts;
        record('A: resolution counts = 3 confirmations', activeCounts?.confirmedResolvedCount === MIN_RESOLUTION_CONFIRM, `confirm=${activeCounts?.confirmedResolvedCount}`);

        const notifs = await api('/admin/notifications?limit=50', { token: adminCookie });
        const readyN = (notifs.json?.data?.notifications || []).filter(
          (n) => n.type === 'resolution_ready' && n.complaint === c.id
        );
        record('A: resolution_ready notification created exactly once', readyN.length === 1, `count=${readyN.length}`);

        const decision = await api(`/admin/complaints/${c.id}/resolution/decision`, {
          method: 'POST',
          token: adminCookie,
          body: { decision: 'resolved', reason: 'Confirmed fixed by citizens' },
        });
        const dc = decision.json?.data?.complaint;
        record('A: admin marks resolved', decision.status === 200 && dc?.status === 'resolved', `status=${dc?.status || decision.status}`);
        record('A: resolutionHistory has outcome=resolved', Array.isArray(dc?.resolutionHistory) && dc.resolutionHistory.some((h) => h.outcome === 'resolved'));
        record('A: statusHistory has -> resolved', Array.isArray(dc?.statusHistory) && dc.statusHistory.some((h) => h.toStatus === 'resolved'));
      }
    }
  }
}

// ================= WORKFLOW B: UNRESOLVED + REOPEN =================
{
  const rt = `${tag}-b`;
  const rep = await registerCitizen(`${rt}-reporter@civix.test`, password);
  record('B: reporter citizen registered', rep.status === 201, `status=${rep.status}`);

  const c = await reachAdminReview(rep.cookie, `${rt} drain`);
  if (c) {
    const escalated = await adminApprove(adminCookie, c.id);
    if (escalated?.status === 'escalated') {
      const awaiting = await submitResolutionReport(adminCookie, c.id);
      if (awaiting?.status === 'awaiting_resolution_verification') {
        const flaggers = [pool[3], pool[4]];
        for (let i = 0; i < 2; i += 1) {
          const res = await api(`/complaints/${c.id}/resolution/flag`, {
            method: 'POST',
            token: flaggers[i],
            body: { note: 'Still leaking after repair' },
          });
          if (res.status !== 201) record(`B: citizen ${i} flags unresolved`, false, `status=${res.status} ${res.json?.message}`);
        }

        const counts = await api(`/complaints/${c.id}/resolution/counts`, { token: flaggers[0] });
        const activeCounts = counts.json?.data?.counts;
        record('B: resolution counts = 2 unresolved flags', activeCounts?.flaggedUnresolvedCount === MIN_UNRESOLVED_FLAGS, `flag=${activeCounts?.flaggedUnresolvedCount}`);

        const notifs = await api('/admin/notifications?limit=50', { token: adminCookie });
        const disputeN = (notifs.json?.data?.notifications || []).filter(
          (n) => n.type === 'resolution_disputed' && n.complaint === c.id
        );
        record('B: resolution_disputed notification created exactly once', disputeN.length === 1, `count=${disputeN.length}`);

        const decision = await api(`/admin/complaints/${c.id}/resolution/decision`, {
          method: 'POST',
          token: adminCookie,
          body: { decision: 'reopened', reason: 'Citizens report still unresolved' },
        });
        const dc = decision.json?.data?.complaint;
        record('B: admin reopens with reason', decision.status === 200 && dc?.status === 'reopened', `status=${dc?.status || decision.status}`);
        record('B: verificationCycle incremented', typeof dc?.verificationCycle === 'number' && dc.verificationCycle >= 2, `cycle=${dc?.verificationCycle}`);
        record('B: previous cycle archived in resolutionHistory', Array.isArray(dc?.resolutionHistory) && dc.resolutionHistory.some((h) => h.cycle === 1 && h.outcome === 'reopened'));
        record('B: statusHistory has -> reopened', Array.isArray(dc?.statusHistory) && dc.statusHistory.some((h) => h.toStatus === 'reopened'));

        // Admin re-marks the reopened complaint as awaiting for a new cycle
        const reReport = await submitResolutionReport(adminCookie, c.id);
        if (reReport?.status === 'awaiting_resolution_verification') {
          record('B: reopened complaint re-marked awaiting (cycle 2)', true, `cycle=${reReport.verificationCycle}`);
          const newCycle = await api(`/complaints/${c.id}/resolution/confirm`, { method: 'POST', token: flaggers[0] });
          record('B: citizen can respond in new cycle (cycle increments)', newCycle.status === 201, `status=${newCycle.status}`);
        } else {
          record('B: reopened complaint re-marked awaiting (cycle 2)', false, `status=${reReport?.status || 'none'}`);
        }
      }
    }
  }
}

// ================= WORKFLOW C: SECURITY =================
{
  const rt = `${tag}-c`;
  const rep = await registerCitizen(`${rt}-reporter@civix.test`, password);
  const c = await reachAdminReview(rep.cookie, `${rt} pothole`);
  if (c) {
    const citizenDecision = await api(`/admin/complaints/${c.id}/resolution/decision`, {
      method: 'POST',
      token: rep.cookie,
      body: { decision: 'resolved' },
    });
    record('C: citizen cannot make admin decision', citizenDecision.status === 403, `status=${citizenDecision.status}`);
    const citizenReport = await api(`/admin/complaints/${c.id}/resolution`, {
      method: 'POST',
      token: rep.cookie,
      body: { summary: 'not allowed' },
    });
    record('C: citizen cannot submit resolution report', citizenReport.status === 403, `status=${citizenReport.status}`);

    const escalated = await adminApprove(adminCookie, c.id);
    if (escalated?.status === 'escalated') {
      const awaiting = await submitResolutionReport(adminCookie, c.id);
      if (awaiting?.status === 'awaiting_resolution_verification') {
        const secondReport = await api(`/admin/complaints/${c.id}/resolution`, {
          method: 'POST',
          token: adminCookie,
          body: { summary: 'Trying to resubmit while awaiting' },
        });
        record('C: invalid source status rejected (awaiting->resolution)', secondReport.status === 409, `status=${secondReport.status}`);
      }
    }
  }
}

const failed = results.filter((r) => !r.passed).length;
console.log(`\nTracking tag: ${tag}`);
console.log(`TOTAL: ${results.length} checks, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
