import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../app.js';
import { Complaint } from '../models/Complaint.js';
import { User } from '../models/User.js';
import { Vote } from '../models/Vote.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { ResolutionVerification } from '../models/ResolutionVerification.js';

vi.mock('../services/cloudinaryService.js', () => ({
  uploadImage: vi.fn(async (file) => ({
    url: `https://res.cloudinary.com/civix/${file.originalname}`,
    publicId: `civix/complaints/${file.originalname}`,
  })),
  deleteImage: vi.fn(async () => { }),
  cleanupUploadedImages: vi.fn(async () => { }),
}));

let mongoServer;
const originalNodeEnv = process.env.NODE_ENV;
const originalJwtSecret = process.env.JWT_SECRET;

function baseComplaintFields(overrides = {}) {
  return {
    title: 'Water logging on Main Road',
    description: 'Pipe burst causes water logging every morning near the market.',
    category: 'water',
    manualAddress: '12, Main Road, Sector 7, Cityville',
    ...overrides,
  };
}

async function createCitizenAgent(name = 'Citizen User') {
  const agent = request.agent(app);
  const email = `${name.toLowerCase().replace(/\s+/g, '.')}@example.com`;
  await agent.post('/api/v1/auth/register').send({
    name,
    email,
    password: 'StrongPassword123!',
  });
  return { agent, email };
}

async function createAdminAgent() {
  const email = 'admin@example.com';
  await User.create({
    name: 'Admin',
    email,
    passwordHash: await bcrypt.hash('StrongPassword123!', 10),
    role: 'admin',
  });
  const agent = request.agent(app);
  await agent.post('/api/v1/auth/login').send({
    email,
    password: 'StrongPassword123!',
  });
  return agent;
}

async function createComplaint(agent, overrides = {}) {
  const res = await agent
    .post('/api/v1/complaints')
    .field(baseComplaintFields(overrides));
  return res.body.data.complaint;
}

async function reachAdminReview(reporterAgent, overrides = {}) {
  const complaint = await createComplaint(reporterAgent, overrides);
  const voters = [];
  for (let i = 0; i < 10; i += 1) {
    voters.push(await createCitizenAgent(`Voter${i}`));
  }
  for (let i = 0; i < 5; i += 1) {
    await voters[i].agent.post(
      `/api/v1/complaints/${complaint._id}/votes/confirm`
    );
  }
  for (let i = 0; i < 10; i += 1) {
    await voters[i].agent.post(
      `/api/v1/complaints/${complaint._id}/votes/support`
    );
  }
  const refreshed = await Complaint.findById(complaint._id);
  expect(refreshed.status).toBe('admin_review');
  return refreshed;
}

async function approveAsAdmin(adminAgent, complaintId) {
  const res = await adminAgent
    .post(`/api/v1/admin/complaints/${complaintId}/review`)
    .send({
      decision: 'approve',
      authorityName: 'Springfield Water Authority',
      department: 'Operations',
    });
  expect(res.status).toBe(200);
  return res.body.data.complaint;
}

async function markResolvedAsAdmin(adminAgent, complaintId) {
  const res = await adminAgent
    .post(`/api/v1/admin/complaints/${complaintId}/resolution`)
    .field('summary', 'Pipe leak repaired and the area was cleaned up.');
  expect(res.status).toBe(200);
  expect(res.body.data.complaint.status).toBe('awaiting_resolution_verification');
  return res.body.data.complaint;
}

async function reachAwaitingResolution() {
  const reporter = await createCitizenAgent('Reporter');
  const complaint = await reachAdminReview(reporter.agent);
  const admin = await createAdminAgent();
  const escalated = await approveAsAdmin(admin, complaint._id);
  const awaiting = await markResolvedAsAdmin(admin, escalated._id);
  return { reporter, admin, complaint, awaiting };
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

beforeEach(async () => {
  vi.clearAllMocks();
  await Promise.all([
    Complaint.deleteMany({}),
    User.deleteMany({}),
    Vote.deleteMany({}),
    AdminNotification.deleteMany({}),
    ResolutionVerification.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
  process.env.NODE_ENV = originalNodeEnv;
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

describe('Phase 5 — Admin Resolution Submission', () => {
  it('marks an escalated/in-progress complaint as awaiting resolution verification', async () => {
    const reporter = await createCitizenAgent('Reporter');
    const complaint = await reachAdminReview(reporter.agent);
    const admin = await createAdminAgent();
    const escalated = await approveAsAdmin(admin, complaint._id);

    const res = await admin
      .post(`/api/v1/admin/complaints/${escalated._id}/resolution`)
      .field('summary', 'Pipe leak repaired and the area was cleaned up.')
      .field('workCompletedAt', '2026-01-10')
      .field('notes', 'Contractor verified the repair on site.');

    expect(res.status).toBe(200);
    expect(res.body.data.complaint.status).toBe('awaiting_resolution_verification');
    expect(res.body.data.complaint.currentResolutionReport.summary).toBe(
      'Pipe leak repaired and the area was cleaned up.'
    );
    expect(res.body.data.complaint.currentResolutionReport.submittedBy).toBeTruthy();
    const history = res.body.data.complaint.statusHistory;
    expect(history[history.length - 1]).toMatchObject({
      fromStatus: 'escalated',
      toStatus: 'awaiting_resolution_verification',
      actorRole: 'admin',
    });
    // escalationHistory untouched by the resolution step.
    expect(res.body.data.complaint.escalationHistory).toHaveLength(1);
  });

  it('rejects invalid source statuses (community_review)', async () => {
    const reporter = await createCitizenAgent('Reporter');
    const complaint = await createComplaint(reporter.agent);
    const admin = await createAdminAgent();

    const res = await admin
      .post(`/api/v1/admin/complaints/${complaint._id}/resolution`)
      .field('summary', 'Repaired.');
    expect(res.status).toBe(409);
  });

  it('requires a resolution summary', async () => {
    const reporter = await createCitizenAgent('Reporter');
    const complaint = await reachAdminReview(reporter.agent);
    const admin = await createAdminAgent();
    const escalated = await approveAsAdmin(admin, complaint._id);

    const res = await admin.post(
      `/api/v1/admin/complaints/${escalated._id}/resolution`
    );
    expect(res.status).toBe(400);
  });
});

describe('Phase 5 — Citizen Resolution Verification', () => {
  it('lets a citizen confirm resolution', async () => {
    const { reporter, awaiting } = await reachAwaitingResolution();
    const citizen = await createCitizenAgent('Voter');

    const res = await citizen.agent.post(
      `/api/v1/complaints/${awaiting._id}/resolution/confirm`
    );
    expect(res.status).toBe(201);

    const counts = await citizen.agent.get(
      `/api/v1/complaints/${awaiting._id}/resolution/counts`
    );
    expect(counts.body.data.counts.confirmedResolvedCount).toBe(1);

    const me = await citizen.agent.get(
      `/api/v1/complaints/${awaiting._id}/resolution/me`
    );
    expect(me.body.data.state).toEqual({ responded: true, decision: 'confirm_resolved' });
    expect(reporter).toBeTruthy();
  });

  it('lets a citizen flag unresolved with a note', async () => {
    const { awaiting } = await reachAwaitingResolution();
    const citizen = await createCitizenAgent('Voter');

    const res = await citizen.agent
      .post(`/api/v1/complaints/${awaiting._id}/resolution/flag`)
      .field('note', 'Water is still leaking from the same pipe.');

    expect(res.status).toBe(201);
    const counts = await citizen.agent.get(
      `/api/v1/complaints/${awaiting._id}/resolution/counts`
    );
    expect(counts.body.data.counts.flaggedUnresolvedCount).toBe(1);

    const records = await ResolutionVerification.find({ complaint: awaiting._id });
    expect(records).toHaveLength(1);
    expect(records[0].decision).toBe('flag_unresolved');
  });

  it('rejects duplicate responses in the same cycle', async () => {
    const { awaiting } = await reachAwaitingResolution();
    const citizen = await createCitizenAgent('Voter');

    const first = await citizen.agent.post(
      `/api/v1/complaints/${awaiting._id}/resolution/confirm`
    );
    expect(first.status).toBe(201);

    const dup = await citizen.agent.post(
      `/api/v1/complaints/${awaiting._id}/resolution/confirm`
    );
    expect(dup.status).toBe(409);

    // A flag after a confirm is also a duplicate response for this cycle.
    const dupFlag = await citizen.agent.post(
      `/api/v1/complaints/${awaiting._id}/resolution/flag`
    );
    expect(dupFlag.status).toBe(409);
  });

  it('rejects admin citizen verification votes', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();

    const confirm = await admin.post(
      `/api/v1/complaints/${awaiting._id}/resolution/confirm`
    );
    expect(confirm.status).toBe(403);

    const flag = await admin.post(
      `/api/v1/complaints/${awaiting._id}/resolution/flag`
    );
    expect(flag.status).toBe(403);
  });

  it('rejects responses when not awaiting resolution verification', async () => {
    const reporter = await createCitizenAgent('Reporter');
    const complaint = await createComplaint(reporter.agent);
    const citizen = await createCitizenAgent('Voter');

    const res = await citizen.agent.post(
      `/api/v1/complaints/${complaint._id}/resolution/confirm`
    );
    expect(res.status).toBe(409);
  });
});

describe('Phase 5 — Threshold Notifications', () => {
  it('creates exactly one resolution_ready notification at 3 confirmations', async () => {
    const { awaiting } = await reachAwaitingResolution();

    const voters = [];
    for (let i = 0; i < 3; i += 1) {
      voters.push(await createCitizenAgent(`Confirm${i}`));
    }
    for (let i = 0; i < 3; i += 1) {
      await voters[i].agent.post(
        `/api/v1/complaints/${awaiting._id}/resolution/confirm`
      );
    }

    const notifications = await AdminNotification.find({
      complaint: awaiting._id,
      type: 'resolution_ready',
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].cycle).toBe(1);
    expect(notifications[0].eventKey).toBe(
      `resolution_ready:${awaiting._id}:1`
    );

    const refreshed = await Complaint.findById(awaiting._id);
    expect(refreshed.status).toBe('awaiting_resolution_verification');
  });

  it('creates exactly one resolution_disputed notification at 2 flags', async () => {
    const { awaiting } = await reachAwaitingResolution();

    const voters = [];
    for (let i = 0; i < 2; i += 1) {
      voters.push(await createCitizenAgent(`Flag${i}`));
    }
    for (let i = 0; i < 2; i += 1) {
      await voters[i].agent.post(
        `/api/v1/complaints/${awaiting._id}/resolution/flag`
      );
    }

    const notifications = await AdminNotification.find({
      complaint: awaiting._id,
      type: 'resolution_disputed',
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0].cycle).toBe(1);
  });

  it('does not duplicate notifications under concurrent threshold-crossing votes', async () => {
    const { awaiting } = await reachAwaitingResolution();

    // Two confirmations already present.
    const first = await createCitizenAgent('Conc0');
    const second = await createCitizenAgent('Conc1');
    await first.agent.post(
      `/api/v1/complaints/${awaiting._id}/resolution/confirm`
    );
    await second.agent.post(
      `/api/v1/complaints/${awaiting._id}/resolution/confirm`
    );

    // Two concurrent confirmations crossing the threshold of 3.
    const third = await createCitizenAgent('Conc2');
    const fourth = await createCitizenAgent('Conc3');
    const [ra, rb] = await Promise.all([
      third.agent.post(`/api/v1/complaints/${awaiting._id}/resolution/confirm`),
      fourth.agent.post(`/api/v1/complaints/${awaiting._id}/resolution/confirm`),
    ]);
    expect(ra.status).toBe(201);
    expect(rb.status).toBe(201);

    const notifications = await AdminNotification.find({
      complaint: awaiting._id,
      type: 'resolution_ready',
    });
    expect(notifications).toHaveLength(1);
  });
});

describe('Phase 5 — Admin Final Decision', () => {
  it('requires 3 confirmations to mark resolved', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();

    const res = await admin
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution/decision`)
      .send({ decision: 'resolved' });
    expect(res.status).toBe(409);
  });

  it('requires a reason to reopen', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();

    const res = await admin
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution/decision`)
      .send({ decision: 'reopened' });
    expect(res.status).toBe(400);
  });

  it('marks resolved when 3 confirmations exist, preserving history', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();

    const voters = [];
    for (let i = 0; i < 3; i += 1) {
      voters.push(await createCitizenAgent(`Res${i}`));
    }
    for (let i = 0; i < 3; i += 1) {
      await voters[i].agent.post(
        `/api/v1/complaints/${awaiting._id}/resolution/confirm`
      );
    }

    const res = await admin
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution/decision`)
      .send({ decision: 'resolved', reason: 'Confirmed repaired by citizens' });

    expect(res.status).toBe(200);
    expect(res.body.data.complaint.status).toBe('resolved');

    const history = res.body.data.complaint.resolutionHistory;
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      cycle: 1,
      confirmedResolvedCount: 3,
      outcome: 'resolved',
    });
    const statusHistory = res.body.data.complaint.statusHistory;
    expect(statusHistory[statusHistory.length - 1]).toMatchObject({
      fromStatus: 'awaiting_resolution_verification',
      toStatus: 'resolved',
      actorRole: 'admin',
    });
  });

  it('reopens with a reason, increments the cycle and preserves previous votes', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();

    const voters = [];
    for (let i = 0; i < 2; i += 1) {
      voters.push(await createCitizenAgent(`Dispute${i}`));
    }
    for (let i = 0; i < 2; i += 1) {
      await voters[i].agent.post(
        `/api/v1/complaints/${awaiting._id}/resolution/flag`
      );
    }

    const res = await admin
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution/decision`)
      .send({ decision: 'reopened', reason: 'Issue still observed on the ground' });

    expect(res.status).toBe(200);
    const reopened = res.body.data.complaint;
    expect(reopened.status).toBe('reopened');
    expect(reopened.verificationCycle).toBe(2);
    expect(reopened.resolutionSummary).toEqual({
      confirmedResolvedCount: 0,
      flaggedUnresolvedCount: 0,
    });

    // History preserved.
    expect(reopened.resolutionHistory).toHaveLength(1);
    expect(reopened.resolutionHistory[0]).toMatchObject({
      cycle: 1,
      flaggedUnresolvedCount: 2,
      outcome: 'reopened',
    });

    // Previous verification records remain intact.
    const records = await ResolutionVerification.find({ complaint: awaiting._id });
    expect(records).toHaveLength(2);
  });

  it('supports valid transitions from reopened status (in_progress)', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();

    const reopen = await admin
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution/decision`)
      .send({ decision: 'reopened', reason: 'Issue reappeared after heavy rain' });
    expect(reopen.status).toBe(200);

    const res = await admin
      .patch(`/api/v1/admin/complaints/${awaiting._id}/status`)
      .send({ toStatus: 'in_progress', note: 'Crew dispatched again' });
    expect(res.status).toBe(200);
    expect(res.body.data.complaint.status).toBe('in_progress');
  });

  it('lets admin re-mark a reopened complaint as awaiting for a new cycle', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();

    const reopen = await admin
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution/decision`)
      .send({ decision: 'reopened', reason: 'Issue reappeared after heavy rain' });
    expect(reopen.status).toBe(200);

    const res = await admin
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution`)
      .field('summary', 'Second repair completed; awaiting new-cycle verification.');
    expect(res.status).toBe(200);
    expect(res.body.data.complaint.status).toBe('awaiting_resolution_verification');
    expect(res.body.data.complaint.verificationCycle).toBe(2);
    const history = res.body.data.complaint.statusHistory;
    expect(history[history.length - 1]).toMatchObject({
      fromStatus: 'reopened',
      toStatus: 'awaiting_resolution_verification',
      actorRole: 'admin',
    });
  });

  it('lets admin read citizen resolution records; blocks citizens', async () => {
    const { awaiting, admin } = await reachAwaitingResolution();
    const citizen = await createCitizenAgent('NoteVoter');
    await citizen.agent
      .post(`/api/v1/complaints/${awaiting._id}/resolution/flag`)
      .field('note', 'Leak still visible after rain');

    const res = await admin.get(
      `/api/v1/admin/complaints/${awaiting._id}/resolution/records`
    );
    expect(res.status).toBe(200);
    expect(res.body.data.records).toHaveLength(1);
    expect(res.body.data.records[0].decision).toBe('flag_unresolved');
    expect(res.body.data.records[0].note).toBe('Leak still visible after rain');
    // Citizen identity is not exposed in records.
    expect(res.body.data.records[0].user).toBeUndefined();

    const blocked = await citizen.agent.get(
      `/api/v1/admin/complaints/${awaiting._id}/resolution/records`
    );
    expect(blocked.status).toBe(403);
  });

  it('blocks citizens from making admin final decisions', async () => {
    const { awaiting } = await reachAwaitingResolution();
    const citizen = await createCitizenAgent('Citizen');

    const res = await citizen.agent
      .post(`/api/v1/admin/complaints/${awaiting._id}/resolution/decision`)
      .send({ decision: 'resolved' });
    expect(res.status).toBe(403);
  });
});
