import crypto from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../app.js';
import { User } from '../models/User.js';
import { seedAdminUser } from '../services/seedService.js';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '../utils/authTokens.js';

let mongoServer;
const originalNodeEnv = process.env.NODE_ENV;
const originalJwtSecret = process.env.JWT_SECRET;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

beforeEach(async () => {
  await User.deleteMany({});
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

describe('Phase 1 — Authentication, HttpOnly Cookies & RBAC', () => {
  const validCitizen = {
    name: 'Aarav Sharma',
    email: 'Aarav.Sharma@example.com',
    password: 'StrongPassword123!',
  };

  it('registers a citizen, hashes password, sets HttpOnly cookie, and omits passwordHash', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send(validCitizen);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      name: 'Aarav Sharma',
      email: 'aarav.sharma@example.com',
      role: 'citizen',
    });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.token).toBeUndefined();

    const setCookieHeader = res.headers['set-cookie']?.join('; ') || '';
    expect(setCookieHeader).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(setCookieHeader).toContain('HttpOnly');

    const storedUser = await User.findOne({ email: 'aarav.sharma@example.com' }).select(
      '+passwordHash'
    );
    expect(storedUser).not.toBeNull();
    expect(storedUser.passwordHash).not.toBe(validCitizen.password);
    expect(storedUser.passwordHash.startsWith('$2')).toBe(true);
  });

  it('never allows public admin registration via role field', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        ...validCitizen,
        role: 'admin',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);

    const storedUser = await User.findOne({ email: 'aarav.sharma@example.com' });
    expect(storedUser).toBeNull();
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/v1/auth/register').send(validCitizen);

    const duplicateRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Another Name',
        email: 'aarav.sharma@example.com',
        password: 'AnotherPassword123!',
      });

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.success).toBe(false);
    expect(duplicateRes.body.message).toMatch(/already exists/i);
  });

  it('validates invalid registration and login inputs with 400', async () => {
    const badRegister = await request(app).post('/api/v1/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });

    expect(badRegister.status).toBe(400);
    expect(badRegister.body.success).toBe(false);
    expect(Array.isArray(badRegister.body.errors)).toBe(true);
    expect(badRegister.body.errors.length).toBeGreaterThanOrEqual(3);

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'bad',
      password: '',
    });

    expect(badLogin.status).toBe(400);
    expect(badLogin.body.success).toBe(false);
  });

  it('logs in with valid credentials, rejects invalid password, and reads /me via cookie', async () => {
    await request(app).post('/api/v1/auth/register').send(validCitizen);

    const wrongPasswordRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: validCitizen.email,
        password: 'WrongPassword999!',
      });

    expect(wrongPasswordRes.status).toBe(401);
    expect(wrongPasswordRes.body.success).toBe(false);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: validCitizen.email,
      password: validCitizen.password,
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('aarav.sharma@example.com');
    expect(meRes.body.data.user.passwordHash).toBeUndefined();
  });

  it('clears the auth cookie on logout and blocks subsequent /me requests', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/register').send(validCitizen);

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.success).toBe(true);

    const meAfterLogout = await agent.get('/api/v1/auth/me');
    expect(meAfterLogout.status).toBe(401);
    expect(meAfterLogout.body.success).toBe(false);
  });

  it('rejects unauthenticated and tampered cookies on protected endpoints', async () => {
    const noCookieRes = await request(app).get('/api/v1/auth/me');
    expect(noCookieRes.status).toBe(401);

    const tamperedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `${AUTH_COOKIE_NAME}=invalid.jwt.token`);
    expect(tamperedRes.status).toBe(401);
  });

  it('enforces citizen vs admin RBAC on admin routes', async () => {
    const citizenAgent = request.agent(app);
    await citizenAgent.post('/api/v1/auth/register').send(validCitizen);

    const unauthAdminRes = await request(app).get('/api/v1/admin/overview');
    expect(unauthAdminRes.status).toBe(401);

    const citizenAdminRes = await citizenAgent.get('/api/v1/admin/overview');
    expect(citizenAdminRes.status).toBe(403);
    expect(citizenAdminRes.body.success).toBe(false);

    const adminSeedPass = `Admin-${crypto.randomBytes(8).toString('hex')}`;
    await seedAdminUser({
      name: 'Civix Lead Admin',
      email: 'admin@civix.local',
      password: adminSeedPass,
    });

    const adminAgent = request.agent(app);
    const adminLoginRes = await adminAgent.post('/api/v1/auth/login').send({
      email: 'admin@civix.local',
      password: adminSeedPass,
    });
    expect(adminLoginRes.status).toBe(200);
    expect(adminLoginRes.body.data.user.role).toBe('admin');

    const adminOverviewRes = await adminAgent.get('/api/v1/admin/overview');
    expect(adminOverviewRes.status).toBe(200);
    expect(adminOverviewRes.body.success).toBe(true);
    expect(adminOverviewRes.body.data.admin.role).toBe('admin');
  });

  it('seeds admin idempotently and refuses to overwrite an existing citizen account', async () => {
    const adminPassword = `Seed-${crypto.randomBytes(8).toString('hex')}`;

    const firstSeed = await seedAdminUser({
      name: 'Primary Admin',
      email: 'seedadmin@civix.local',
      password: adminPassword,
    });
    expect(firstSeed.status).toBe('created');
    expect(firstSeed.user.role).toBe('admin');

    const secondSeed = await seedAdminUser({
      name: 'Primary Admin',
      email: 'seedadmin@civix.local',
      password: adminPassword,
    });
    expect(secondSeed.status).toBe('already_exists');

    await request(app).post('/api/v1/auth/register').send(validCitizen);
    await expect(
      seedAdminUser({
        name: 'Conflict Admin',
        email: validCitizen.email,
        password: adminPassword,
      })
    ).rejects.toThrow(/non-admin account already exists/i);
  });

  it('uses secure cookie settings in production', () => {
    process.env.NODE_ENV = 'production';
    const prodOptions = getAuthCookieOptions();
    expect(prodOptions.httpOnly).toBe(true);
    expect(prodOptions.secure).toBe(true);
    expect(prodOptions.sameSite).toBe('none');

    process.env.NODE_ENV = 'test';
  });
});

