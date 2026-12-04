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

describe('Phase 3 — Community Feed', () => {
  it('returns only community_review complaints as open issues', async () => {
    const { agent } = await createCitizenAgent();
    const open = await createComplaint(agent);
    // Move another complaint to admin_review via thresholds (2 x 5 + 10 votes).
    const closed = await createComplaint(agent);
    const voters = [];
    for (let i = 0; i < 10; i += 1) {
      voters.push(await createCitizenAgent(`Voter${i}`));
    }
    for (let i = 0; i < 5; i += 1) {
      await castVote(voters[i].agent, closed._id, 'confirm');
    }
    for (let i = 0; i < 10; i += 1) {
      await castVote(voters[i].agent, closed._id, 'support');
    }

    const res = await request(app).get('/api/v1/complaints/community');
    expect(res.status).toBe(200);
    const ids = res.body.data.complaints.map((c) => c._id);
    expect(ids).toContain(open._id);
    expect(ids).not.toContain(closed._id);
    expect(
      res.body.data.complaints.every((c) => c.status === 'community_review')
    ).toBe(true);
  });

  it('filters by category and locality/address search', async () => {
    const { agent } = await createCitizenAgent();
    await createComplaint(agent); // water
    await createComplaint(agent, {
      title: 'Illegal garbage dumping',
      description: 'Garbage is dumped daily near the school playground entrance.',
      category: 'garbage',
      manualAddress: 'Brindavan Colony, Sector 9, Cityville',
    });

    const byCategory = await request(app)
      .get('/api/v1/complaints/community')
      .query({ category: 'garbage' });
    expect(byCategory.body.data.complaints).toHaveLength(1);
    expect(byCategory.body.data.complaints[0].category).toBe('garbage');

    const bySearch = await request(app)
      .get('/api/v1/complaints/community')
      .query({ search: 'Brindavan' });
    expect(bySearch.body.data.complaints).toHaveLength(1);
    expect(bySearch.body.data.complaints[0].category).toBe('garbage');
  });

  it('supports pagination and popularity sorting', async () => {
    const { agent } = await createCitizenAgent();
    const first = await createComplaint(agent);
    const second = await createComplaint(agent, {
      title: 'Pothole on ring road',
      description: 'Deep pothole on the ring road near the flyover block.',
      category: 'roads',
    });

    const voter = await createCitizenAgent('SingleVoter');
    // Give the second complaint more votes so it ranks first by popularity.
    await castVote(voter.agent, second._id, 'confirm');

    const pop = await request(app)
      .get('/api/v1/complaints/community')
      .query({ sort: 'popularity' });
    expect(pop.body.data.complaints[0]._id).toBe(second._id);

    const paged = await request(app)
      .get('/api/v1/complaints/community')
      .query({ page: 1, limit: 1 });
    expect(paged.body.data.complaints).toHaveLength(1);
    expect(paged.body.meta.total).toBe(2);
    expect(paged.body.meta.page).toBe(1);

    const page2 = await request(app)
      .get('/api/v1/complaints/community')
      .query({ page: 2, limit: 1 });
    expect(page2.body.data.complaints).toHaveLength(1);
    expect(first._id).toBeTruthy();
  });

  it('supports optional nearby GPS radius filtering', async () => {
    const { agent } = await createCitizenAgent();
    await createComplaint(agent);
    await createComplaint(agent, {
      title: 'Pothole on ring road',
      description: 'Deep pothole on the ring road near the flyover block.',
      category: 'roads',
    }).then(() => { });

    const withGps = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields({ title: 'Broken streetlight', description: 'Streetlight broken near the park crossing for a week.', category: 'streetlights' }))
      .field('lat', '28.6139')
      .field('lng', '77.2090');

    const near = await request(app)
      .get('/api/v1/complaints/community')
      .query({ lat: '28.6139', lng: '77.2090', radiusMeters: '5000' });
    expect(near.status).toBe(200);
    expect(near.body.data.complaints).toHaveLength(1);
    expect(near.body.data.complaints[0]._id).toBe(withGps.body.data.complaint._id);
  });
});

describe('Phase 3 — Voting Rules', () => {
  it('requires authentication to vote', async () => {
    const { agent } = await createCitizenAgent();
    const complaint = await createComplaint(agent);
    const res = await request(app).post(
      `/api/v1/complaints/${complaint._id}/votes/confirm`
    );
    expect(res.status).toBe(401);
  });

  it('rejects admin voting', async () => {
    const { agent: citizen } = await createCitizenAgent();
    const complaint = await createComplaint(citizen);
    const admin = await createAdminAgent();

    const res = await admin.post(
      `/api/v1/complaints/${complaint._id}/votes/confirm`
    );
    expect(res.status).toBe(403);
  });

  it('rejects self-voting', async () => {
    const { agent } = await createCitizenAgent();
    const complaint = await createComplaint(agent);

    const res = await castVote(agent, complaint._id, 'confirm');
    expect(res.status).toBe(403);
  });

  it('rejects duplicate confirm and support votes', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);
    const voter = await createCitizenAgent('Voter');

    const firstConfirm = await castVote(voter.agent, complaint._id, 'confirm');
    expect(firstConfirm.status).toBe(201);

    const dupConfirm = await castVote(voter.agent, complaint._id, 'confirm');
    expect(dupConfirm.status).toBe(409);

    const firstSupport = await castVote(voter.agent, complaint._id, 'support');
    expect(firstSupport.status).toBe(201);

    const dupSupport = await castVote(voter.agent, complaint._id, 'support');
    expect(dupSupport.status).toBe(409);
  });

  it('allows independent confirm and support actions', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);
    const voter = await createCitizenAgent('Voter');

    await castVote(voter.agent, complaint._id, 'confirm');
    const support = await castVote(voter.agent, complaint._id, 'support');

    expect(support.status).toBe(201);
    const refreshed = await Complaint.findById(complaint._id);
    expect(refreshed.confirmCount).toBe(1);
    expect(refreshed.supportCount).toBe(1);
  });

  it('exposes the current user vote state via /votes/me', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);
    const voter = await createCitizenAgent('Voter');

    const before = await voter.agent.get(
      `/api/v1/complaints/${complaint._id}/votes/me`
    );
    expect(before.body.data.votes).toEqual({ confirmed: false, supported: false });

    await castVote(voter.agent, complaint._id, 'confirm');

    const after = await voter.agent.get(
      `/api/v1/complaints/${complaint._id}/votes/me`
    );
    expect(after.body.data.votes).toEqual({ confirmed: true, supported: false });
  });

  it('requires BOTH thresholds to be reached before transitioning', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);

    // 5 confirms but only 9 supports (one short) -> no transition.
    const voters = [];
    for (let i = 0; i < 9; i += 1) {
      voters.push(await createCitizenAgent(`Voter${i}`));
    }
    for (let i = 0; i < 5; i += 1) {
      await castVote(voters[i].agent, complaint._id, 'confirm');
    }
    for (let i = 0; i < 9; i += 1) {
      await castVote(voters[i].agent, complaint._id, 'support');
    }

    const refreshed = await Complaint.findById(complaint._id);
    expect(refreshed.status).toBe('community_review');
    const notifications = await AdminNotification.find({});
    expect(notifications).toHaveLength(0);
  });

  it('transitions and creates exactly one notification when thresholds met', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);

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

    const refreshed = await Complaint.findById(complaint._id);
    expect(refreshed.status).toBe('admin_review');
    expect(refreshed.thresholdsReachedAt).toBeTruthy();
    expect(refreshed.statusHistory).toHaveLength(3);
    expect(refreshed.statusHistory[2].toStatus).toBe('admin_review');
    expect(refreshed.statusHistory[2].actorRole).toBe('system');

    const notifications = await AdminNotification.find({});
    expect(notifications).toHaveLength(1);
    expect(notifications[0].type).toBe('thresholds_reached');
    expect(notifications[0].cycle).toBe(0);
    expect(notifications[0].eventKey).toBe(`thresholds:${complaint._id}:0`);
  });

  it('prevents duplicate transitions/notifications under concurrent threshold votes', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);

    const voters = [];
    for (let i = 0; i < 10; i += 1) {
      voters.push(await createCitizenAgent(`Voter${i}`));
    }
    // 4 confirms + 9 supports: one vote short of each threshold.
    for (let i = 0; i < 4; i += 1) {
      await castVote(voters[i].agent, complaint._id, 'confirm');
    }
    for (let i = 0; i < 9; i += 1) {
      await castVote(voters[i].agent, complaint._id, 'support');
    }

    // Fire the two threshold-crossing votes concurrently.
    const [confirmRes, supportRes] = await Promise.all([
      castVote(voters[4].agent, complaint._id, 'confirm'),
      castVote(voters[9].agent, complaint._id, 'support'),
    ]);

    expect(confirmRes.status).toBe(201);
    expect(supportRes.status).toBe(201);

    const refreshed = await Complaint.findById(complaint._id);
    expect(refreshed.status).toBe('admin_review');

    const notifications = await AdminNotification.find({});
    expect(notifications).toHaveLength(1);
  });

  it('blocks voting once a complaint leaves community review', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);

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

    const extra = await createCitizenAgent('LateVoter');
    const res = await castVote(extra.agent, complaint._id, 'support');
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/closed/i);
  });
});

describe('Phase 3 — Admin RBAC & Notifications', () => {
  it('guards admin endpoints (401 anonymous, 403 citizen)', async () => {
    const anon = await request(app).get('/api/v1/admin/notifications');
    expect(anon.status).toBe(401);

    const { agent: citizen } = await createCitizenAgent();
    const citizenRes = await citizen.get('/api/v1/admin/notifications');
    expect(citizenRes.status).toBe(403);
  });

  it('lists notifications and marks them read as admin', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);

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

    const admin = await createAdminAgent();

    const list = await admin.get('/api/v1/admin/notifications');
    expect(list.status).toBe(200);
    expect(list.body.data.unreadCount).toBe(1);
    expect(list.body.data.notifications).toHaveLength(1);
    expect(list.body.data.notifications[0].isRead).toBe(false);

    const notificationId = list.body.data.notifications[0]._id;
    const mark = await admin.patch(
      `/api/v1/admin/notifications/${notificationId}/read`
    );
    expect(mark.status).toBe(200);
    expect(mark.body.data.notification.isRead).toBe(true);
    expect(mark.body.data.notification.readBy).toBeTruthy();

    const after = await admin.get('/api/v1/admin/notifications');
    expect(after.body.data.unreadCount).toBe(0);
  });

  it('returns the admin review queue of community-verified complaints', async () => {
    const { agent: reporter } = await createCitizenAgent();
    const complaint = await createComplaint(reporter);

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

    const admin = await createAdminAgent();
    const res = await admin.get('/api/v1/admin/community-review');
    expect(res.status).toBe(200);
    expect(res.body.data.complaints).toHaveLength(1);
    expect(res.body.data.complaints[0]._id).toBe(complaint._id);
    expect(res.body.data.complaints[0].status).toBe('admin_review');
  });
});
