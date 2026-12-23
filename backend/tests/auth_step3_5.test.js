const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/computer_channel_step3_5_test';

const { config } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../app');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const LoginLog = require('../models/LoginLog');

function extractCookieValue(setCookieHeaders, name) {
  if (!Array.isArray(setCookieHeaders)) return null;
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${name}=`)) {
      return header.split(';')[0].split('=').slice(1).join('=');
    }
  }
  return null;
}

describe('Steps 3, 4 & 5: Auth, Middleware, Rate Limit & Security Hardening', () => {
  let app;

  before(async () => {
    await connectDB(process.env.MONGODB_URI);
  });

  after(async () => {
    await User.db.dropDatabase();
    await disconnectDB();
  });

  beforeEach(async () => {
    app = createApp();
    await Promise.all([
      User.deleteMany({}),
      RefreshToken.deleteMany({}),
      LoginLog.deleteMany({})
    ]);
  });

  it('registers customer, ignores role:admin, rejects unknown fields, weak passwords & duplicate email', async () => {
    // Weak password -> 400
    const weakRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      phone: '+923001234567',
      password: 'weak'
    });
    assert.equal(weakRes.status, 400);

    // Unknown field -> 400
    const extraRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      phone: '+923001234567',
      password: 'Password1',
      isActive: false
    });
    assert.equal(extraRes.status, 400);

    // Sending role: 'admin' still creates role: 'customer'
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Customer',
      email: 'alice@example.com',
      phone: '03001234567',
      password: 'Password1',
      role: 'admin'
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'customer');
    assert.ok(res.body.accessToken);
    assert.equal(res.body.user.password, undefined);

    // Verify JWT access token has ONLY sub & role (no email/PII)
    const decoded = jwt.verify(res.body.accessToken, config.jwtAccessSecret);
    assert.equal(decoded.role, 'customer');
    assert.ok(decoded.sub);
    assert.equal(decoded.email, undefined);

    // Verify httpOnly SameSite=Strict Path=/api/auth cookie
    const cookies = res.headers['set-cookie'];
    assert.ok(cookies && cookies.some((c) => c.startsWith('refreshToken=') && c.includes('HttpOnly') && c.includes('SameSite=Strict') && c.includes('Path=/api/auth')));

    // Duplicate email -> 409
    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Two',
      email: 'ALICE@example.com',
      phone: '+923001234568',
      password: 'Password1'
    });
    assert.equal(dupRes.status, 409);
  });

  it('returns identical 401 for wrong email and wrong password, and triggers 423/429 after 5 failed logins', async () => {
    await User.create({
      name: 'Bob',
      email: 'bob@example.com',
      phone: '+923001234567',
      password: 'Password1',
      role: 'customer'
    });

    const unknownRes = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'WrongPassword1'
    });
    assert.equal(unknownRes.status, 401);

    const wrongPassRes = await request(app).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'WrongPassword1'
    });
    assert.equal(wrongPassRes.status, 401);
    assert.equal(wrongPassRes.body.error, unknownRes.body.error);

    // Remaining 4 failed attempts (total 5 failed logins for Bob)
    for (let i = 0; i < 4; i += 1) {
      const r = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'WrongPassword1'
      });
      assert.equal(r.status, 401);
    }

    // 6th attempt -> 429 on same app instance (rate limit) OR 423 on fresh app instance (DB lockout)
    const sixthSameApp = await request(app).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'Password1'
    });
    assert.ok([423, 429].includes(sixthSameApp.status), `Expected 423 or 429, got ${sixthSameApp.status}`);

    const freshApp = createApp();
    const sixthFreshApp = await request(freshApp).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'Password1'
    });
    assert.equal(sixthFreshApp.status, 423);
  });

  it('rotates refresh tokens, revokes all sessions on reuse, and supports logout', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Carol',
      email: 'carol@example.com',
      phone: '+923001234567',
      password: 'Password1'
    });
    const rt1 = extractCookieValue(reg.headers['set-cookie'], 'refreshToken');
    assert.ok(rt1);

    // Refresh once -> gets RT2
    const ref1 = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${rt1}`);
    assert.equal(ref1.status, 200);
    assert.ok(ref1.body.accessToken);
    const rt2 = extractCookieValue(ref1.headers['set-cookie'], 'refreshToken');
    assert.ok(rt2);
    assert.notEqual(rt2, rt1);

    // Replaying RT1 must fail with 401 AND revoke all sessions (so RT2 also stops working!)
    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${rt1}`);
    assert.equal(replay.status, 401);

    const afterReplay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${rt2}`);
    assert.equal(afterReplay.status, 401);

    // Login again, then logout -> refresh fails
    const login = await request(app).post('/api/auth/login').send({
      email: 'carol@example.com',
      password: 'Password1'
    });
    assert.equal(login.status, 200);
    const rt3 = extractCookieValue(login.headers['set-cookie'], 'refreshToken');

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${login.body.accessToken}`);
    assert.equal(logout.status, 200);

    const postLogoutRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${rt3}`);
    assert.equal(postLogoutRefresh.status, 401);
  });

  it('supports /me, change-password, deactivated user immediate token revocation, Helmet, CORS & 10kb limit', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Dave',
      email: 'dave@example.com',
      phone: '+923001234567',
      password: 'Password1'
    });
    const token = reg.body.accessToken;

    // GET /me
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'dave@example.com');
    assert.equal(me.body.user.password, undefined);
    assert.equal(me.body.user.refreshTokenHash, undefined);
    // Helmet header check
    assert.equal(me.headers['x-content-type-options'], 'nosniff');

    // PUT /me rejects role tampering
    const badUpdate = await request(app)
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ role: 'admin' });
    assert.equal(badUpdate.status, 400);

    // PUT /me updates allowed fields (with XSS sanitization)
    const goodUpdate = await request(app)
      .put('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Dave Updated',
        address: { street: '123 Main St', city: 'Lahore', postalCode: '54000' }
      });
    assert.equal(goodUpdate.status, 200);
    assert.equal(goodUpdate.body.user.name, 'Dave Updated');
    assert.equal(goodUpdate.body.user.address.city, 'Lahore');

    // Change password
    const wrongCurrent = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Wrong1234', newPassword: 'NewPassword1' });
    assert.equal(wrongCurrent.status, 401);

    const changed = await request(app)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'Password1', newPassword: 'NewPassword1' });
    assert.equal(changed.status, 200);

    // Deactivated user's existing token stops working immediately
    await User.updateOne({ email: 'dave@example.com' }, { $set: { isActive: false } });
    const afterDeactivate = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(afterDeactivate.status, 401);

    // CORS check
    const allowedCors = await request(app)
      .get('/')
      .set('Origin', config.clientUrl);
    assert.equal(allowedCors.headers['access-control-allow-origin'], config.clientUrl);

    const blockedCors = await request(app)
      .get('/')
      .set('Origin', 'https://evil.example.com');
    assert.equal(blockedCors.status, 403);
    assert.equal(blockedCors.headers['access-control-allow-origin'], undefined);

    // 10kb JSON limit on auth route
    const hugeBody = { email: 'a@b.com', password: 'x'.repeat(15000) };
    const largeRes = await request(app).post('/api/auth/login').send(hugeBody);
    assert.equal(largeRes.status, 413);
  });
});

