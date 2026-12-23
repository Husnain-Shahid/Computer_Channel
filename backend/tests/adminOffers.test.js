const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../app');
const User = require('../models/User');
const Product = require('../models/Product');
const Offer = require('../models/Offer');
const SaleEvent = require('../models/SaleEvent');
const Order = require('../models/Order');
const { executeOrderPlacement } = require('../utils/orderService');

let mongod;
let app;
let adminToken;
let customerUser;

describe('Admin Offers A6b APIs & Order Stats', () => {
  before(async () => {
    process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_key_1234567890';
    process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_key_1234567890';
    process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    app = createApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Offer.deleteMany({}),
      SaleEvent.deleteMany({}),
      Order.deleteMany({})
    ]);

    await User.create({
      name: 'Admin User',
      email: 'admin@test.local',
      password: 'Password123',
      role: 'admin'
    });

    customerUser = await User.create({
      name: 'Customer User',
      email: 'cust@test.local',
      phone: '03001234567',
      password: 'Password123',
      role: 'customer'
    });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'Password123' });
    adminToken = loginRes.body.accessToken;
  });

  it('computes offer stats from orders, status counts, slug check, preview conflicts, duplicate and end-now', async () => {
    const p1 = await Product.create({
      name: 'Laptop A',
      brand: 'Dell',
      category: 'Laptop',
      price: 100000,
      discount: 30, // higher than 20% offer -> product_discount wins
      stock: 10
    });
    const p2 = await Product.create({
      name: 'Monitor B',
      brand: 'HP',
      category: 'Monitor',
      price: 50000,
      discount: 0,
      stock: 10
    });

    const now = Date.now();
    const createRes = await request(app)
      .post('/api/admin/offers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Spring Hardware Deal',
        discountPercentage: 20,
        startDate: new Date(now - 60_000).toISOString(),
        endDate: new Date(now + 86400_000).toISOString(),
        isActive: true,
        applicableProducts: [String(p2._id)]
      });
    assert.equal(createRes.status, 201);
    const offerId = createRes.body.offer._id;
    assert.equal(createRes.body.offer.slug, 'spring-hardware-deal');

    // Place an order for p2 so offerId snapshot is recorded
    const order = await executeOrderPlacement({
      user: customerUser,
      shippingAddress: { street: 'Main St', city: 'Lahore', country: 'Pakistan' },
      requestedItems: [{ productId: String(p2._id), quantity: 2 }]
    });
    assert.equal(order.items[0].offerTitle, 'Spring Hardware Deal');
    assert.equal(order.totalAmount, 80000); // 2 * 50,000 * 0.8

    // List with stats
    const listRes = await request(app)
      .get('/api/admin/offers')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.statusCounts.live, 1);
    assert.equal(listRes.body.offers[0].stats.unitsSold, 2);
    assert.equal(listRes.body.offers[0].stats.revenue, 80000);
    assert.equal(listRes.body.summary.unitsSold30d, 2);

    // Slug check
    const slugRes = await request(app)
      .get('/api/admin/offers/slug-check?slug=spring-hardware-deal')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(slugRes.body.available, false);
    assert.equal(slugRes.body.suggestion, 'spring-hardware-deal-2');

    // Preview conflict check
    const prevRes = await request(app)
      .post('/api/admin/offers/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        discountPercentage: 20,
        productIds: [String(p1._id), String(p2._id)],
        ignoreOfferId: offerId
      });
    assert.equal(prevRes.status, 200);
    assert.equal(prevRes.body.summary.beatenCount, 1);
    assert.equal(prevRes.body.summary.willGetOffer, 1);

    // Duplicate & End-now
    const dupRes = await request(app)
      .post(`/api/admin/offers/${offerId}/duplicate`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(dupRes.status, 201);
    assert.equal(dupRes.body.offer.status, 'paused');

    const endRes = await request(app)
      .post(`/api/admin/offers/${offerId}/end-now`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(endRes.status, 200);
    assert.equal(endRes.body.offer.status, 'ended');
  });
});
