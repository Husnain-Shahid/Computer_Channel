const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/computer_channel_acceptance_test';

const { config } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../app');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Invoice = require('../models/Invoice');
const RefreshToken = require('../models/RefreshToken');

const REPO_ROOT = path.resolve(__dirname, '../..');

function extractCookie(setCookieHeaders, name) {
  if (!Array.isArray(setCookieHeaders)) return null;
  const target = setCookieHeaders.find((h) => h.startsWith(`${name}=`));
  return target ? target.split(';')[0].split('=').slice(1).join('=') : null;
}

function walkFiles(dir, ignoreDirs = new Set(['node_modules', '.git', 'dist'])) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoreDirs.has(entry.name)) {
        results.push(...walkFiles(path.join(dir, entry.name), ignoreDirs));
      }
    } else {
      results.push(path.join(dir, entry.name));
    }
  }
  return results;
}

describe('Section 13 Full Acceptance Suite', () => {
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
      Product.deleteMany({}),
      Order.deleteMany({}),
      Invoice.deleteMany({}),
      RefreshToken.deleteMany({})
    ]);
  });

  it('Authentication: bcrypt hashes never leaked, expired access token refreshes, reused refresh token revokes session', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Accept User',
      email: 'accept@example.com',
      phone: '+923001234567',
      password: 'StrongPassword1',
      role: 'admin'
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.user.role, 'customer');
    assert.equal(JSON.stringify(reg.body).includes('$2b$'), false);

    const dbUser = await User.findOne({ email: 'accept@example.com' }).select('+password +refreshTokenHash');
    assert.ok(dbUser.password.startsWith('$2b$12$'));
    assert.equal(dbUser.password.length, 60);

    const rt1 = extractCookie(reg.headers['set-cookie'], 'refreshToken');
    assert.ok(rt1);

    // Simulate expired access token -> 401 -> refresh -> retry succeeds with 200
    const expiredAccessToken = jwt.sign(
      { sub: String(dbUser._id), role: 'customer' },
      config.jwtAccessSecret,
      { expiresIn: '-5s' }
    );

    const expiredCall = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredAccessToken}`);
    assert.equal(expiredCall.status, 401);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${rt1}`);
    assert.equal(refreshed.status, 200);
    const rt2 = extractCookie(refreshed.headers['set-cookie'], 'refreshToken');
    assert.ok(rt2 && rt2 !== rt1);

    const retryCall = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`);
    assert.equal(retryCall.status, 200);
    assert.equal(JSON.stringify(retryCall.body).includes('$2b$'), false);
    assert.equal(retryCall.body.user.refreshTokenHash, undefined);

    // Reusing RT1 rejects with 401 and revokes RT2 as well
    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${rt1}`);
    assert.equal(replay.status, 401);

    const rt2AfterReplay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refreshToken=${rt2}`);
    assert.equal(rt2AfterReplay.status, 401);
  });

  it('Authorization: checks all /admin/* endpoints against guests (401) and customers (403), and blocks admin shopping (403)', async () => {
    await User.create({
      name: 'Admin',
      email: 'admin@example.com',
      password: 'Password1',
      role: 'admin'
    });
    await User.create({
      name: 'Cust',
      email: 'cust@example.com',
      phone: '+923001112223',
      password: 'Password1',
      role: 'customer'
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'Password1'
    });
    const custLogin = await request(app).post('/api/auth/login').send({
      email: 'cust@example.com',
      password: 'Password1'
    });
    const adminToken = adminLogin.body.accessToken;
    const custToken = custLogin.body.accessToken;

    const adminEndpoints = [
      ['get', '/api/admin/dashboard'],
      ['get', '/api/admin/users'],
      ['post', '/api/admin/users'],
      ['post', '/api/admin/products'],
      ['post', '/api/admin/uploads/sign'],
      ['get', '/api/admin/orders'],
      ['get', '/api/admin/sales/summary'],
      ['get', '/api/admin/sales/charts'],
      ['post', '/api/admin/offers'],
      ['post', '/api/admin/daily-updates'],
      ['get', '/api/admin/reviews'],
      ['get', '/api/admin/notifications']
    ];

    for (const [method, endpoint] of adminEndpoints) {
      const guestRes = await request(app)[method](endpoint);
      assert.equal(guestRes.status, 401, `Guest ${method.toUpperCase()} ${endpoint} should be 401`);

      const custRes = await request(app)
        [method](endpoint)
        .set('Authorization', `Bearer ${custToken}`);
      assert.equal(custRes.status, 403, `Customer ${method.toUpperCase()} ${endpoint} should be 403`);
    }

    for (const [method, endpoint] of [
      ['get', '/api/cart'],
      ['post', '/api/cart'],
      ['put', '/api/cart'],
      ['delete', '/api/cart'],
      ['post', '/api/orders']
    ]) {
      const adminShopRes = await request(app)
        [method](endpoint)
        .set('Authorization', `Bearer ${adminToken}`);
      assert.equal(adminShopRes.status, 403, `Admin ${method.toUpperCase()} ${endpoint} should be 403`);
    }
  });

  it('Keys & Config: server refuses missing required env vars, .env is untracked, codebase & frontend bundle contain zero secrets', () => {
    // 1. Missing required env var refuses startup
    for (const missingKey of [
      'MONGODB_URI',
      'JWT_ACCESS_SECRET',
      'JWT_REFRESH_SECRET',
      'CLOUDINARY_API_SECRET',
      'CLIENT_URL'
    ]) {
      const cleanEnv = { ...process.env, SKIP_DOTENV: 'true' };
      delete cleanEnv[missingKey];
      const proc = spawnSync(process.execPath, ['-e', "require('./config/env')"], {
        cwd: path.join(REPO_ROOT, 'backend'),
        env: cleanEnv,
        encoding: 'utf8'
      });
      assert.notEqual(proc.status, 0, `Expected startup failure when ${missingKey} is missing`);
      assert.match(proc.stderr, new RegExp(missingKey));
    }

    // 2. .env files are not tracked by Git
    const gitFiles = spawnSync('git', ['ls-files'], { cwd: REPO_ROOT, encoding: 'utf8' });
    assert.equal(gitFiles.status, 0);
    const tracked = gitFiles.stdout.split(/\r?\n/).filter(Boolean);
    assert.equal(
      tracked.some((f) => /(^|\/)\.env($|\.)/.test(f) && !f.endsWith('.env.example')),
      false,
      'No .env files may be tracked in Git'
    );

    // 3. Read secrets from backend/.env in memory only for scanning (never printed)
    const dotenv = require('dotenv');
    const backendEnv = dotenv.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'backend/.env'), 'utf8')
    );
    const secretValues = [
      backendEnv.JWT_ACCESS_SECRET,
      backendEnv.JWT_REFRESH_SECRET,
      backendEnv.CLOUDINARY_API_SECRET,
      backendEnv.MONGODB_URI,
      backendEnv.ADMIN_PASSWORD
    ].filter((v) => typeof v === 'string' && v.length >= 6);

    // Scan source files (excluding .env* files)
    const sourceFiles = walkFiles(REPO_ROOT).filter((filePath) => {
      const base = path.basename(filePath);
      return !base.startsWith('.env') && /\.(js|jsx|ts|tsx|json|html|css|md)$/i.test(base);
    });
    for (const filePath of sourceFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const secret of secretValues) {
        assert.equal(
          content.includes(secret),
          false,
          `Secret value leaked in source file: ${path.relative(REPO_ROOT, filePath)}`
        );
      }
    }

    // 4. Scan built frontend bundle in frontend/dist (if built)
    const distAssetsDir = path.join(REPO_ROOT, 'frontend/dist/assets');
    assert.ok(fs.existsSync(distAssetsDir), 'frontend/dist/assets must exist (run npm run build)');
    const distContents = fs
      .readdirSync(distAssetsDir)
      .map((f) => fs.readFileSync(path.join(distAssetsDir, f), 'utf8'))
      .join('\n');

    for (const secret of secretValues) {
      assert.equal(distContents.includes(secret), false, 'Frontend bundle must never contain backend secrets');
    }

    // 5. Verify frontend client.js does not use localStorage or sessionStorage APIs
    const clientCode = fs.readFileSync(
      path.join(REPO_ROOT, 'frontend/src/api/client.js'),
      'utf8'
    );
    const strippedComments = clientCode.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.equal(
      /\b(localStorage|sessionStorage)\b/.test(strippedComments),
      false,
      'client.js must keep access token in memory only'
    );

    // 6. Verify LocationPage wires VITE_GOOGLE_MAPS_API_KEY and handles auth failure
    const locationCode = fs.readFileSync(
      path.join(REPO_ROOT, 'frontend/src/pages/LocationPage.jsx'),
      'utf8'
    );
    assert.ok(locationCode.includes('VITE_GOOGLE_MAPS_API_KEY'));
    assert.ok(locationCode.includes('gm_authFailure'));
  });

  it('Concurrency: 5 simultaneous orders for 2 remaining units allow exactly 2 successes and stock finishes at 0', async () => {
    const product = await Product.create({
      name: 'Concurrent Stock GPU',
      brand: 'AMD',
      category: 'GPUs',
      price: 150000,
      stock: 2
    });

    const tokens = [];
    for (let i = 0; i < 5; i += 1) {
      await User.create({
        name: `Race User ${i}`,
        email: `race${i}@example.com`,
        phone: `+92300100000${i}`,
        password: 'Password1',
        role: 'customer'
      });
      const res = await request(app).post('/api/auth/login').send({
        email: `race${i}@example.com`,
        password: 'Password1'
      });
      tokens.push(res.body.accessToken);
    }

    const responses = await Promise.all(
      tokens.map((tok) =>
        request(app)
          .post('/api/orders')
          .set('Authorization', `Bearer ${tok}`)
          .send({
            shippingAddress: { street: 'Race St', city: 'Lahore' },
            items: [{ productId: String(product._id), quantity: 1 }]
          })
      )
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    assert.equal(successes.length, 2);
    assert.equal(conflicts.length, 3);

    const finalProduct = await Product.findById(product._id);
    assert.equal(finalProduct.stock, 0);
  });
});

