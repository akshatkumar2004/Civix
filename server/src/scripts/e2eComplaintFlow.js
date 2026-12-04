/**
 * Real end-to-end integration test (no mocks).
 *
 * Drives the actual running Civix API on http://localhost:5000 against the
 * real MongoDB Atlas database and real Cloudinary. Uses a dedicated citizen
 * account. Prints only presence/booleans — never secrets.
 *
 * Flow:
 *   1. Register + login a dedicated citizen account.
 *   2. Build a real PNG test image on disk.
 *   3. Submit a water-leakage complaint (multipart) with the image + manual
 *      address + optional GPS.
 *   4. Verify the response tracking ID.
 *   5. Verify MongoDB persistence directly (mongoose -> Atlas).
 *   6. Verify the Cloudinary image URL resolves (HTTP 200).
 *   7. GET /complaints/my -> owned by the session user (no client reporter id).
 *   8. GET /complaints/track/:trackingId and GET /complaints/:id -> status
 *      timeline shows submitted -> community_review.
 */

import fs from 'node:fs/promises';
import 'dotenv/config';

const API = 'http://localhost:5000/api/v1';

// 1x1 red PNG (valid image Cloudinary accepts).
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const results = [];
function log(step, ok, detail = '') {
  results.push({ step, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}  ${detail}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function main() {
  const stamp = Date.now();
  const email = `e2e.citizen.${stamp}@example.com`;
  const password = 'E2eStrong#2026!';
  const name = 'E2E Citizen';

  // ---- 1. Register + login (real, with cookie jar) ----
  let cookie = '';
  const jar = { cookie: '' };
  const api = async (path, options = {}) => {
    const headers = { ...options.headers };
    if (jar.cookie) headers.cookie = jar.cookie;
    const res = await fetch(`${API}${path}`, { ...options, headers, redirect: 'manual' });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) jar.cookie = setCookie.split(';')[0];
    let body = null;
    const text = await res.text();
    try { body = JSON.parse(text); } catch { body = text; }
    return { status: res.status, body };
  };

  try {
    const reg = await api('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    assert(reg.status === 201, `register returned ${reg.status}`);
    assert(reg.body.data.user.role === 'citizen', 'registered as citizen');
    assert(!('passwordHash' in reg.body.data.user), 'no passwordHash in response');
    log('Register dedicated citizen', true, email);

    const me = await api('/auth/me');
    assert(me.status === 200, 'session user readable');
    const myId = me.body.data.user._id;
    log('Authenticated via cookie (/auth/me)', true, myId);

    // ---- 2. Real test image ----
    const imgPath = `e2e-water-${stamp}.png`;
    await fs.writeFile(imgPath, Buffer.from(TINY_PNG_BASE64, 'base64'));
    const imgBuffer = await fs.readFile(imgPath);

    // ---- 3. Submit complaint (multipart with image) ----
    const form = new FormData();
    form.append('title', 'Water leakage from pipe at street corner');
    form.append('description', 'A municipal water pipe is leaking continuously and wasting water on the street corner every day.');
    form.append('category', 'water');
    form.append('manualAddress', '14, Park Street, Near City Mall, Metroville');
    form.append('lat', '28.6139');
    form.append('lng', '77.2090');
    form.append('images', new Blob([imgBuffer], { type: 'image/png' }), 'e2e-photo.png');

    const sub = await api('/complaints', {
      method: 'POST',
      body: form,
    });
    assert(sub.status === 201, `submit returned ${sub.status}`);
    const complaint = sub.body.data.complaint;
    const trackingId = complaint.trackingId;
    assert(/^CIV-\d{4}-\d{6}$/.test(trackingId), `trackingId format ${trackingId}`);
    assert(complaint.status === 'community_review', 'status community_review');
    assert(complaint.statusHistory.length === 2, 'dual statusHistory entries');
    assert(complaint.statusHistory[0].toStatus === 'submitted', 'history[0] submitted');
    assert(complaint.statusHistory[1].toStatus === 'community_review', 'history[1] community_review');
    assert(complaint.images.length === 1, 'one Cloudinary image attached');
    log('Submit water complaint (multipart+image)', true, trackingId);

    // ---- 5. Cloudinary image URL resolves ----
    const imgUrl = complaint.images[0].url;
    assert(/res\.cloudinary\.com/.test(imgUrl), 'cloudinary host');
    const imgRes = await fetch(imgUrl, { method: 'HEAD' });
    assert(imgRes.status === 200, `cloudinary image HTTP ${imgRes.status}`);
    log('Cloudinary image persisted & resolving', true, imgUrl);

    // ---- 4. MongoDB persistence (direct, through Atlas) ----
    const mongoose = (await import('mongoose')).default;
    if (!mongoose.connection.readyState) {
      await mongoose.connect(process.env.MONGODB_URI);
    }
    const doc = await mongoose.connection.collection('complaints').findOne({ trackingId });
    assert(!!doc, 'doc exists in MongoDB Atlas');
    assert(doc.status === 'community_review', 'db status community_review');
    assert(JSON.stringify(doc.reporter) === JSON.stringify(new mongoose.Types.ObjectId(myId)), 'db reporter = session user');
    log('MongoDB Atlas persistence verified', true, `_id=${doc._id}`);

    // ---- 7. GET /complaints/my (ownership from session) ----
    const mine = await api('/complaints/my');
    assert(mine.status === 200, 'my endpoint 200');
    const mineList = mine.body.data.complaints;
    assert(mineList.some((c) => c.trackingId === trackingId), 'my list contains it');
    assert(mineList.every((c) => c.reporter === myId), 'every item owned by session user');
    log('GET /complaints/my -> ownership from session', true, `total=${mine.body.meta.total}`);

    // ---- 8. Track by ID + details, status timeline ----
    const track = await api(`/complaints/track/${trackingId}`);
    assert(track.status === 200, 'track by id 200');
    assert(track.body.data.complaint.trackingId === trackingId, 'track returns same id');
    const tl = track.body.data.complaint.statusHistory.map((h) => h.toStatus);
    assert(JSON.stringify(tl) === JSON.stringify(['submitted', 'community_review']), 'timeline order');
    log('Track by tracking ID', true, `timeline=${tl.join(' -> ')}`);

    const det = await api(`/complaints/${complaint._id}`);
    assert(det.status === 200, 'details 200');
    assert(det.body.data.complaint.manualAddress.includes('Park Street'), 'manual address present');
    assert(det.body.data.complaint.location.coordinates.length === 2, 'GPS coordinates present');
    log('Complaint details (id)', true, `${det.body.data.complaint.title}`);

    // ---- Public responses never leak sensitive fields ----
    for (const c of [complaint, track.body.data.complaint, det.body.data.complaint]) {
      assert(!('passwordHash' in c), 'no passwordHash');
    }
    log('Public responses omit sensitive fields', true, '');

    // Cleanup local image file.
    await fs.unlink(imgPath).catch(() => {});
  } catch (err) {
    console.error('E2E exception:', err.message);
    process.exitCode = 1;
  } finally {
    const failCount = results.filter((r) => !r.ok).length;
    console.log(`\nE2E RESULT: ${results.length - failCount}/${results.length} steps passed`);
  }
}

main();
