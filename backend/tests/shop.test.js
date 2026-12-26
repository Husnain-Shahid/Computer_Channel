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

test('cashier permissions, journal privacy and rollback on unconfirmed cash', async () => {
  const staff = await User.create({
    name: 'Counter',
    email: 'counter@example.com',
    role: 'customer',
    phone: '03009876543',
    password: 'Testing123!',
  });
  const session = signed(staff);
  await ok({ kind: 'staff', userId: staff.id, role: 'cashier' });
  const p = await product('pos');
  const stock = await request(app)
    .get(base + '/stock?q=' + encodeURIComponent(p.name))
    .set('Authorization', 'Bearer ' + session);
  assert.equal(stock.status, 200);
  assert.equal(stock.body.items[0].cost, undefined);
  assert.equal(
    (await call({ kind: 'expense', amount: 1000, note: 'x' }, session)).status,
    403,
  );
  assert.equal(
    (
      await call(
        { ...sale(p), payments: [{ method: 'Cash', amount: 10000 }] },
        session,
      )
    ).status,
    409,
  );
  assert.equal((await Product.findById(p.id)).stock, 7);
  const r = await call(sale(p), session);
  assert.equal(r.status, 200);
  assert.equal(r.body.lines[0].cost, undefined);
  assert.equal(r.body.cost, undefined);
  const journal = await request(app)
    .get(base + '/entries')
    .set('Authorization', 'Bearer ' + session);
  assert.equal(journal.body.totals, undefined);
  assert.equal(journal.body.items.length, 1);
  await ok({ kind: 'staff', userId: staff.id, role: 'none' });
  assert.equal((await call(sale(p), session)).status, 403);
});
test('partial POS refund, assembly counts, weighted costs and bulk channels', async () => {
  const p = await product('pos', 2),
    other = await product('pos');
  const bulk = {
    kind: 'bulk',
    lines: [p, other].map((x) => ({
      id: x.id,
      qty: 1,
      version: x.updatedAt.toISOString(),
    })),
    channel: 'shared',
    floor: 1,
    note: 'publish',
  };
  await ok(bulk);
  assert.equal((await call(bulk)).status, 409);
  await ok({
    kind: 'purchase',
    lines: [{ id: p.id, qty: 2, price: 7000 }],
    party: 'Vendor',
    phone: '03005550000',
  });
  const body = {
    kind: 'sale',
    lines: [
      { id: p.id, qty: 1 },
      { id: other.id, qty: 1 },
    ],
    payments: [{ method: 'Bank', amount: 20000 }],
  };
  const invoice = await ok(body);
  assert.equal(invoice.cost, 11000);
  const ret = {
    kind: 'return',
    source: invoice.ref,
    note: 'return',
    returnIds: [p.id],
    payments: [{ method: 'Bank', amount: 10000 }],
  };
  await ok(ret);
  assert.equal((await call(ret)).status, 409);
  const pc = await ok({
    ...body,
    build: true,
    assembly: 500,
    note: 'Custom PC',
    payments: [{ method: 'Bank', amount: 20500 }],
  });
  const report = await request(app)
    .get(base + '/entries?q=' + pc.ref)
    .set('Authorization', 'Bearer ' + token);
  assert.equal(report.body.totals.units, 1);
  assert.equal(report.body.totals.revenue, 20500);
});
test('delivered online order records one sale and original cost; no second deduction', async () => {
  const p = await product('shared');
  const placed = await order(p);
  await Product.updateOne({ _id: p._id }, { $set: { 'business.cost': 7777 } });
  for (const status of ['Confirmed', 'Processing', 'Shipped', 'Delivered']) {
    const res = await request(app)
      .put('/api/admin/orders/' + placed.id + '/status')
      .set('Authorization', 'Bearer ' + token)
      .send({ status });
    assert.equal(res.status, 200, JSON.stringify(res.body));
  }
  assert.equal((await Product.findById(p.id)).stock, 6);
  const rows = await Entry.find({ kind: 'sale', source: placed.orderNumber });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cost, 5000);
});

test('privileged export follows filters and produces typed Excel rows', async () => {
  const p = await product('shared');
  const entry = await ok({ ...sale(p), note: '=1+1' });
  const res = await request(app)
    .get(base + '/entries?export=excel&q=' + entry.ref)
    .set('Authorization', 'Bearer ' + token);
  assert.equal(res.status, 200);
  assert.ok(res.text.includes(entry.ref));
  assert.ok(res.text.includes('ss:Type="String">=1+1'));
  assert.ok(res.text.endsWith('</Workbook>'));
});

test('audit imports verified historical deliveries once without touching current inventory', async () => {
  const Order = require('../models/Order');
  const History = require('../models/OrderStatusHistory');
  const audit = require('../scripts/shopAudit');
  const p = await product('shared');
  const placed = await order(p);
  await Order.updateOne({ _id: placed._id }, { $set: { status: 'Delivered' } });
  await History.create({
    orderId: placed.orderNumber,
    previousStatus: 'Shipped',
    newStatus: 'Delivered',
    updatedBy: 'admin',
  });
  const dry = await audit();
  assert.equal(dry.eligibleSales, 1);
  assert.equal(dry.imported, 0);
  assert.equal((await audit(true)).imported, 1);
  assert.equal((await audit(true)).imported, 0);
  assert.equal((await Product.findById(p.id)).stock, 6);
});

test('encrypted shop snapshot restores products, journal, and indexes to a fresh database', async () => {
  const { snapshot, restore } = require('../scripts/shopBackup');
  const secret = crypto.randomBytes(32);
  const bytes = await snapshot(Product.db, secret);
  const name = await restore(Product.db, bytes, secret);
  const recovered = Product.db.getClient().db(name);
  assert.notEqual(name, Product.db.name);
  assert.equal(
    await recovered.collection('products').countDocuments(),
    await Product.countDocuments(),
  );
  assert.equal(
    await recovered.collection(Entry.collection.name).countDocuments(),
    await Entry.countDocuments(),
  );
  assert.ok(
    (await recovered.collection(Entry.collection.name).indexes()).some(
      (i) => i.unique && i.key.key,
    ),
  );
});

test('PO does not change stock, caps partial receipts, and limits supplier reimbursement', async () => {
  const p = await product('pos', 0);
  const line = { id: p.id, qty: 3, price: 2500 };
  const supplier = { phone: '03001239876', party: 'Parts supplier' };
  const po = await ok({ kind: 'order', lines: [line], ...supplier });
  assert.equal((await Product.findById(p.id)).stock, 0);
  const receipt = {
    kind: 'purchase',
    source: po.ref,
    lines: [{ ...line, qty: 2 }],
    payments: [{ method: 'Bank', amount: 5000 }],
    ...supplier,
  };
  const received = await ok(receipt);
  assert.equal((await call(receipt)).status, 409);
  const refund = {
    ...receipt,
    kind: 'supplierReturn',
    note: 'Defective batch',
    source: received.ref,
  };
  assert.equal((await ok(refund)).total, -5000);
  assert.equal((await call(refund)).status, 409);
  assert.equal((await Product.findById(p.id)).stock, 0);
});

test('statement credits oldest open sale first and computes overdue dues in paisa', async () => {
  const p = await product('shared');
  const customer = { party: 'Statement customer', phone: '03004321000' };
  await ok({ ...sale(p), ...customer, payments: [], dueDate: '2000-01-01' });
  await ok({ ...sale(p), ...customer, payments: [], dueDate: '2099-01-01' });
  await ok({
    ...customer,
    kind: 'receive',
    amount: 3000,
    payments: [{ method: 'Bank', amount: 3000 }],
  });
  const result = await request(app)
    .get(base + '/statement')
    .query({ account: 'customer:' + customer.phone })
    .set('Authorization', 'Bearer ' + token);
  assert.equal(result.status, 200);
  assert.equal(result.body.overdue, 7000);
  assert.equal(result.body.balance, 17000);
});

test('owner provisions and revokes a cashier without granting admin privileges', async () => {
  const credentials = {
    email: 'newclerk@example.com',
    password: 'Sample12345!',
  };
  const staff = {
    ...credentials,
    name: 'Shop clerk',
    phone: '03008884567',
    shopRole: 'cashier',
  };
  const create = (body, t = token) =>
    request(app)
      .post(base + '/staff')
      .set('Authorization', 'Bearer ' + t)
      .send(body);
  await create(staff, signed(buyer)).expect(403);
  await create({ ...staff, shopRole: 'owner' }).expect(400);
  const { body } = await create(staff).expect(201);
  assert.equal(body.password, undefined);
  await create(staff).expect(409);
  const login = await request(app)
    .post('/api/auth/login')
    .send(credentials)
    .expect(200);
  const t = login.body.accessToken;
  const get = (url) =>
    request(app)
      .get(url)
      .set('Authorization', 'Bearer ' + t);
  assert.equal((await get(base + '/me').expect(200)).body.role, 'cashier');
  await get('/api/admin/users').expect(403);
  await create(staff, t).expect(403);
  await ok({ kind: 'staff', userId: body._id, role: 'none' });
  await get(base + '/me').expect(403);
});
