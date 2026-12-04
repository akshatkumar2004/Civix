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

async function castVote(agent, complaintId, type) {
  return agent.post(`/api/v1/complaints/${complaintId}/votes/${type}`);
}

/** Drive a complaint to `admin_review` by reaching both community thresholds. */
async function reachAdminReview() {
  const { agent } = await createCitizenAgent('Reporter');
  const complaint = await createComplaint(agent);
  const voters = [];
  for (let i = 0; i < 10; i += 1) {
    voters.push(await createCitizenAgent(`Voter${i}`));
  }
  for (let i = 0; i < 5; i += 1) {
    await castVote(voters[i].agent, complaint._id, 'confirm');
  }
  for (let i = 0; i < 10; i += 1) {
    await castVote(voters[i].agent, complaint._id, 'support');
  }
  return { complaint, admin: await createAdminAgent() };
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

describe('Phase 4 — Admin Review Queue', () => {
  it('lists eligible complaints and supports filters', async () => {
    const { complaint, admin } = await reachAdminReview();

    const res = await admin.get('/api/v1/admin/community-review');
    expect(res.status).toBe(200);
    expect(res.body.data.complaints).toHaveLength(1);
    expect(res.body.data.complaints[0]._id).toBe(complaint._id);
    expect(res.body.data.complaints[0].status).toBe('admin_review');

    const categoryFilter = await admin
      .get('/api/v1/admin/community-review')
      .query({ category: 'garbage' });
    expect(categoryFilter.body.data.complaints).toHaveLength(0);

    const search = await admin
      .get('/api/v1/admin/community-review')
      .query({ search: 'Sector 7' });
    expect(search.body.data.complaints).toHaveLength(1);
  });

  it('rejects citizen access to the admin queue', async () => {
    await reachAdminReview();
    const { agent } = await createCitizenAgent('Sneaky');
    const res = await agent.get('/api/v1/admin/community-review');
    expect(res.status).toBe(403);
  });
});

describe('Phase 4 — Approve Complaint', () => {
  it('approves and transitions admin_review -> escalated with escalation metadata', async () => {
    const { complaint, admin } = await reachAdminReview();

    const res = await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
      authorityName: 'City Water Board',
      department: 'Maintenance',
      contact: 'help@waterboard.gov',
      officialReferenceNumber: 'WREF-2026-001',
      xPostUrl: 'https://x.com/citywater/status/123456',
      notes: 'Verified leak location; escalated for repair.',
    });

    expect(res.status).toBe(200);
    const updated = res.body.data.complaint;
    expect(updated.status).toBe('escalated');
    expect(updated.currentEscalation.authorityName).toBe('City Water Board');
    expect(updated.currentEscalation.department).toBe('Maintenance');
    expect(updated.currentEscalation.officialReferenceNumber).toBe('WREF-2026-001');
    expect(updated.escalationHistory).toHaveLength(1);
    expect(updated.statusHistory.some((e) => e.toStatus === 'escalated')).toBe(true);
  });

  it('requires authorityName and department to approve', async () => {
    const { complaint, admin } = await reachAdminReview();
    const res = await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
    });
    expect(res.status).toBe(400);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  it('rejects citizen approval', async () => {
    const { complaint } = await reachAdminReview();
    const { agent } = await createCitizenAgent('CitizenAdmin');
    const res = await agent.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
      authorityName: 'City Water Board',
      department: 'Maintenance',
    });
    expect(res.status).toBe(403);
  });

  it('rejects approval of a non-admin_review complaint', async () => {
    const { agent } = await createCitizenAgent('Reporter2');
    const complaint = await createComplaint(agent);
    const admin = await createAdminAgent();
    const res = await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
      authorityName: 'City Water Board',
      department: 'Maintenance',
    });
    expect(res.status).toBe(409);
  });
});

describe('Phase 4 — Reject Complaint', () => {
  it('rejects with mandatory reason and records history', async () => {
    const { complaint, admin } = await reachAdminReview();

    const noReason = await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'reject',
    });
    expect(noReason.status).toBe(400);

    const res = await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'reject',
      rejectionReason: 'Duplicate of an existing report already under review.',
    });
    expect(res.status).toBe(200);
    const updated = res.body.data.complaint;
    expect(updated.status).toBe('rejected');
    expect(updated.rejectionReason).toMatch(/Duplicate/);
    expect(updated.statusHistory.some((e) => e.toStatus === 'rejected')).toBe(true);
    const rejectedEntry = updated.statusHistory.find((e) => e.toStatus === 'rejected');
    expect(rejectedEntry.fromStatus).toBe('admin_review');
    expect(rejectedEntry.actorRole).toBe('admin');
    expect(rejectedEntry.changedBy).toBeTruthy();
  });
});

describe('Phase 4 — Escalation & Status Updates', () => {
  it('appends escalation updates without erasing prior history', async () => {
    const { complaint, admin } = await reachAdminReview();
    await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
      authorityName: 'City Water Board',
      department: 'Maintenance',
      officialReferenceNumber: 'WREF-2026-001',
    });

    const second = await admin.patch(`/api/v1/admin/complaints/${complaint._id}/escalation`).send({
      notes: 'Authority acknowledged the complaint.',
      officialReferenceNumber: 'WREF-2026-001',
    });
    expect(second.status).toBe(200);
    expect(second.body.data.complaint.escalationHistory).toHaveLength(2);
    expect(second.body.data.complaint.escalationHistory[1].notes).toMatch(/acknowledged/i);

    const third = await admin.patch(`/api/v1/admin/complaints/${complaint._id}/escalation`).send({
      xPostUrl: 'https://twitter.com/citywater/status/999',
    });
    expect(third.body.data.complaint.escalationHistory).toHaveLength(3);
    expect(third.body.data.complaint.escalationHistory[2].xPostUrl).toBe(
      'https://twitter.com/citywater/status/999'
    );
  });

  it('blocks escalation updates on non-escalated complaints', async () => {
    const { complaint, admin } = await reachAdminReview();
    const res = await admin.patch(`/api/v1/admin/complaints/${complaint._id}/escalation`).send({
      notes: 'attempt',
    });
    expect(res.status).toBe(409);
  });

  it('validates X URLs', async () => {
    const { complaint, admin } = await reachAdminReview();
    const bad = await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
      authorityName: 'City Water Board',
      department: 'Maintenance',
      xPostUrl: 'http://x.com/status/1',
    });
    expect(bad.status).toBe(400);

    const fakeHost = await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
      authorityName: 'City Water Board',
      department: 'Maintenance',
      xPostUrl: 'https://evil.com/post',
    });
    expect(fakeHost.status).toBe(400);
  });

  it('transitions escalated -> in_progress', async () => {
    const { complaint, admin } = await reachAdminReview();
    await admin.post(`/api/v1/admin/complaints/${complaint._id}/review`).send({
      decision: 'approve',
      authorityName: 'City Water Board',
      department: 'Maintenance',
    });

    const res = await admin.patch(`/api/v1/admin/complaints/${complaint._id}/status`).send({
      toStatus: 'in_progress',
      note: 'Crew dispatched',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.complaint.status).toBe('in_progress');
    expect(res.body.data.complaint.statusHistory.some((e) => e.toStatus === 'in_progress')).toBe(true);
  });

  it('rejects invalid status transitions', async () => {
    const { complaint, admin } = await reachAdminReview();
    const res = await admin.patch(`/api/v1/admin/complaints/${complaint._id}/status`).send({
      toStatus: 'in_progress',
    });
    expect(res.status).toBe(409);
  });
});
