import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../app.js';
import { Complaint } from '../models/Complaint.js';
import { User } from '../models/User.js';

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

function jpegBuffer(label = 'photo') {
  return Buffer.from(`fake-jpeg-bytes-${label}`);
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

function baseComplaintFields(overrides = {}) {
  return {
    title: 'Water logging on Main Road',
    description: 'Pipe burst causes water logging every morning near the market.',
    category: 'water',
    manualAddress: '12, Main Road, Sector 7, Cityville',
    ...overrides,
  };
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

beforeEach(async () => {
  vi.clearAllMocks();
  await Promise.all([Complaint.deleteMany({}), User.deleteMany({})]);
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

describe('Phase 2 — Complaint Reporting, Tracking IDs & Cloudinary Uploads', () => {
  it('creates a complaint in community_review with dual statusHistory entries', async () => {
    const { agent } = await createCitizenAgent();

    const res = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields());

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const complaint = res.body.data.complaint;
    expect(complaint.status).toBe('community_review');
    expect(complaint.statusHistory).toHaveLength(2);
    expect(complaint.statusHistory[0].fromStatus).toBeNull();
    expect(complaint.statusHistory[0].toStatus).toBe('submitted');
    expect(complaint.statusHistory[1].fromStatus).toBe('submitted');
    expect(complaint.statusHistory[1].toStatus).toBe('community_review');
    expect(complaint.statusHistory[1].actorRole).toBe('citizen');
    expect(complaint.trackingId).toMatch(/^CIV-\d{4}-\d{6}$/);
    expect(complaint.location).toBeUndefined();
    expect(complaint.images).toEqual([]);
  });

  it('generates unique tracking IDs across multiple complaints', async () => {
    const { agent } = await createCitizenAgent();

    const first = await agent.post('/api/v1/complaints').field(baseComplaintFields());
    const second = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields({ title: 'Broken streetlight', description: 'Streetlight not working for a week near the park crossing.', category: 'streetlights' }));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body.data.complaint.trackingId).not.toBe(
      first.body.data.complaint.trackingId
    );

    const count = await Complaint.countDocuments({});
    expect(count).toBe(2);
  });

  it('preserves optional GPS coordinates as a GeoJSON point', async () => {
    const { agent } = await createCitizenAgent();

    const res = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields())
      .field('lat', '28.6139')
      .field('lng', '77.2090');

    expect(res.status).toBe(201);
    expect(res.body.data.complaint.location).toEqual({
      type: 'Point',
      coordinates: [77.209, 28.6139],
    });
  });

  it('uploads images to Cloudinary when provided', async () => {
    const { agent } = await createCitizenAgent();
    const { uploadImage } = await import('../services/cloudinaryService.js');

    const res = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields())
      .attach('images', jpegBuffer('one'), {
        filename: 'photo-one.jpg',
        contentType: 'image/jpeg',
      })
      .attach('images', jpegBuffer('two'), {
        filename: 'photo-two.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.complaint.images).toHaveLength(2);
    expect(uploadImage).toHaveBeenCalledTimes(2);
  });

  it('rejects unsupported image MIME types with 400', async () => {
    const { agent } = await createCitizenAgent();

    const res = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields())
      .attach('images', Buffer.from('not-an-image'), {
        filename: 'document.txt',
        contentType: 'text/plain',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects images larger than 5MB with 400', async () => {
    const { agent } = await createCitizenAgent();
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 1);

    const res = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields())
      .attach('images', oversized, {
        filename: 'huge.jpg',
        contentType: 'image/jpeg',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/5MB/i);
  });

  it('rejects more than 3 photos with 400', async () => {
    const { agent } = await createCitizenAgent();

    let req = agent.post('/api/v1/complaints').field(baseComplaintFields());
    for (let i = 0; i < 4; i += 1) {
      req = req.attach('images', jpegBuffer(`p${i}`), {
        filename: `photo-${i}.jpg`,
        contentType: 'image/jpeg',
      });
    }

    const res = await req;
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/3 photos/i);
  });

  it('requires all mandatory fields and a lat/lng pair', async () => {
    const { agent } = await createCitizenAgent();

    const missingFields = await agent
      .post('/api/v1/complaints')
      .field({ title: 'x' });
    expect(missingFields.status).toBe(400);
    expect(Array.isArray(missingFields.body.errors)).toBe(true);

    const partialCoords = await agent
      .post('/api/v1/complaints')
      .field(baseComplaintFields())
      .field('lat', '28.6139');
    expect(partialCoords.status).toBe(400);
    expect(
      partialCoords.body.errors.some((e) => e.message.includes('Both lat and lng'))
    ).toBe(true);
  });

  it('GET /complaints/my returns only the authenticated user\'s complaints', async () => {
    const { agent } = await createCitizenAgent('Alice');
    const { agent: bob } = await createCitizenAgent('Bob');

    await agent.post('/api/v1/complaints').field(baseComplaintFields());
    await bob.post('/api/v1/complaints').field(
      baseComplaintFields({
        title: 'Broken streetlight',
        description: 'Streetlight not working for a week near the park crossing.',
        category: 'streetlights',
      })
    );

    const myRes = await agent.get('/api/v1/complaints/my');
    expect(myRes.status).toBe(200);
    expect(myRes.body.data.complaints).toHaveLength(1);
    expect(myRes.body.data.complaints[0].title).toBe('Water logging on Main Road');
    expect(myRes.body.meta.total).toBe(1);

    // Unauthenticated request is rejected.
    const anon = await request(app).get('/api/v1/complaints/my');
    expect(anon.status).toBe(401);
  });

  it('requires authentication to create a complaint', async () => {
    const res = await request(app)
      .post('/api/v1/complaints')
      .field(baseComplaintFields());

    expect(res.status).toBe(401);
  });

  it('lists complaints with pagination and filters', async () => {
    const { agent } = await createCitizenAgent();

    await agent.post('/api/v1/complaints').field(
      baseComplaintFields({ category: 'water' })
    );
    await agent.post('/api/v1/complaints').field(
      baseComplaintFields({
        title: 'Illegal garbage dumping',
        description: 'Garbage is dumped daily near the school playground entrance.',
        category: 'garbage',
      })
    );

    const listRes = await request(app).get('/api/v1/complaints').query({
      status: 'community_review',
      category: 'water',
    });

    expect(listRes.status).toBe(200);
    expect(listRes.body.data.complaints).toHaveLength(1);
    expect(listRes.body.data.complaints[0].category).toBe('water');
    expect(listRes.body.meta.total).toBe(1);
  });

  it('looks up a complaint by tracking ID case-insensitively', async () => {
    const { agent } = await createCitizenAgent();

    const created = await agent.post('/api/v1/complaints').field(baseComplaintFields());
    const trackingId = created.body.data.complaint.trackingId;

    const res = await request(app).get(`/api/v1/complaints/track/${trackingId.toLowerCase()}`);
    expect(res.status).toBe(200);
    expect(res.body.data.complaint.trackingId).toBe(trackingId);
    expect(res.body.data.complaint.statusHistory).toHaveLength(2);

    const missing = await request(app).get('/api/v1/complaints/track/CIV-1999-000000');
    expect(missing.status).toBe(404);
  });

  it('returns only GPS-tagged complaints within the requested radius', async () => {
    const { agent } = await createCitizenAgent();
    const origin = { lat: '28.6139', lng: '77.2090' };

    await agent.post('/api/v1/complaints').field(
      baseComplaintFields({ category: 'roads' })
    ).field('lat', origin.lat).field('lng', origin.lng);

    // Roughly 2km south-east of origin.
    await agent.post('/api/v1/complaints').field(
      baseComplaintFields({ title: 'Pothole on ring road', description: 'Deep pothole on the ring road near the flyover block.', category: 'roads' })
    ).field('lat', '28.5960').field('lng', '77.2260');

    // Far away (~40km north).
    await agent.post('/api/v1/complaints').field(
      baseComplaintFields({ title: 'Drainage overflow', description: 'Drainage overflow in the northern sector market area.', category: 'drainage' })
    ).field('lat', '28.9600').field('lng', '77.1500');

    const near = await request(app).get('/api/v1/complaints/nearby').query({
      lat: origin.lat,
      lng: origin.lng,
      radiusMeters: '5000',
    });

    expect(near.status).toBe(200);
    expect(near.body.data.complaints).toHaveLength(2);
  });
});
