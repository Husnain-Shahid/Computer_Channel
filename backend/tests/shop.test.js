const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const request = require('supertest');
const crypto = require('node:crypto');
Object.assign(process.env, {
  NODE_ENV: 'test',
  SKIP_DOTENV: 'true',
  MONGODB_URI: 'mongodb://127.0.0.1/shop_test',
  CLIENT_URL: 'http://localhost:3000',
  JWT_ACCESS_SECRET: 'a'.repeat(70),
  JWT_REFRESH_SECRET: 'b'.repeat(70),
  CLOUDINARY_API_KEY: 'test',
  CLOUDINARY_API_SECRET: 'test',
  CLOUDINARY_CLOUD_NAME: 'test',
});
const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../app');
const Product = require('../models/Product');
const User = require('../models/User');
const { Entry, Account, Serial, Shift } = require('../services/books');
const { executeOrderPlacement } = require('../utils/orderService');
let db, app, token, buyer;
const key = () => crypto.randomUUID();
const signed = (u) =>
  require('jsonwebtoken').sign(
    { sub: String(u._id) },
    process.env.JWT_ACCESS_SECRET,
  );
const base = '/api/admin/shop';
const call = (body, t = token) =>
  request(app)
    .post(base + '/entries')
    .set('Authorization', 'Bearer ' + t)
    .send({ key: key(), ...body });
const ok = async (body) => {
  const r = await call(body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
};
const product = async (channel, stock = 7, floor = 0) =>
  Product.create({
    name: 'Dell ' + key(),
    category: 'PC',
    brand: 'Dell',
    price: 100,
    stock,
    channel,
    floor,
    business: { cost: 5000 },
  });
const sale = (p, qty = 1) => ({
  kind: 'sale',
  lines: [{ id: String(p._id), qty }],
  payments: [{ method: 'Bank', amount: 10000 * qty }],
});
const order = (p) =>
  executeOrderPlacement({
    user: buyer,
    shippingAddress: {
      street: 'Test street',
      city: 'Lahore',
      country: 'Pakistan',
    },
    requestedItems: [{ productId: String(p._id), quantity: 1 }],
  });
before(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await connectDB(db.getUri('shop_test'));
  await Promise.all(
    [Product, Entry, Account, Serial, Shift].map((m) => m.init()),
  );
  app = createApp();
  token = signed(
    await User.create({
      role: 'admin',
      email: 'owner@example.com',
      password: 'Example123!Test',
      name: 'Owner',
    }),
  );
  buyer = await User.create({
    role: 'customer',
    email: 'buyer@example.com',
    password: 'Example123!Test',
    name: 'Buyer',
    phone: '03001234567',
  });
});
after(async () => {
  await disconnectDB();
  await db?.stop();
});
test('seven shared, one POS sale, online reserve and exactly one cancellation', async () => {
  const p = await product('shared');
  const body = { ...sale(p), key: key() };
  const r = await ok(body);
  assert.equal((await ok(body)).ref, r.ref);
  const web = await request(app).get('/api/products/' + p.id);
  assert.equal(web.body.product.stock, 6);
  assert.equal(web.body.product.business, undefined);
  const placed = await order(p);
  assert.equal((await Product.findById(p.id)).stock, 5);
  const results = await Promise.all(
    [1, 2].map(() =>
      request(app)
        .put('/api/orders/' + placed.id + '/cancel')
        .set('Authorization', 'Bearer ' + signed(buyer))
        .send({}),
    ),
  );
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal((await Product.findById(p.id)).stock, 6);
});
test('channel restrictions, allocation and final unit race', async () => {
  const p = await product('pos', 1);
  assert.equal((await request(app).get('/api/products/' + p.id)).status, 404);
  await assert.rejects(order(p));
  const attempts = await Promise.all([call(sale(p)), call(sale(p))]);
  assert.deepEqual(attempts.map((a) => a.status).sort(), [200, 409]);
  assert.equal((await call(sale(await product('online')))).status, 409);
  const split = await product('allocated', 7, 4);
  await ok(sale(split, 4));
  assert.equal((await call(sale(split))).status, 409);
  assert.equal(
    (await request(app).get('/api/products/' + split.id)).body.product.stock,
    3,
  );
  const last = await product('shared', 1);
  await Promise.allSettled([order(last), call(sale(last))]);
  assert.equal((await Product.findById(last.id)).stock, 0);
  assert.equal(await Entry.countDocuments({ 'lines.id': last.id }), 1);
  const safe = await product('shared', 2, 2);
  await assert.rejects(order(safe));
  await ok(sale(safe));
});
test('credit, cash shift, payment and protected report', async () => {
  const p = await product('shared');
  const contact = { party: 'Regular', phone: '03001234567' };
  await ok({ kind: 'open', amount: 1000 });
  await ok({ ...sale(p), payments: [], ...contact });
  await ok({
    kind: 'receive',
    amount: 10000,
    payments: [{ method: 'Cash', amount: 10000 }],
    ...contact,
  });
  assert.equal(
    (await ok({ kind: 'close', amount: 11000 })).details.difference,
    0,
  );
  assert.equal((await call(sale(p), signed(buyer))).status, 403);
  const res = await request(app)
    .get(base + '/entries?kind=sale')
    .set('Authorization', 'Bearer ' + token);
  assert.equal(res.status, 200);
  assert.ok(res.body.totals.revenue > 0);
});
test('serial unit and cost survive refund, duplicate refunds roll back', async () => {
  const p = await product('shared', 1);
  await ok({
    kind: 'configure',
    lines: [{ id: p.id, qty: 1 }],
    version: p.updatedAt.toISOString(),
    channel: 'shared',
    floor: 0,
    cost: 5000,
    serialized: true,
    codes: ['ABC'],
  });
  const s = sale(p);
  s.lines[0].codes = ['ABC'];
  const result = await ok(s);
  assert.equal(result.cost, 5000);
  const ret = {
    kind: 'return',
    source: result.ref,
    note: 'Wrong item',
    payments: s.payments,
  };
  await ok(ret);
  assert.equal((await call(ret)).status, 409);
  assert.equal((await Product.findById(p.id)).stock, 1);
});
