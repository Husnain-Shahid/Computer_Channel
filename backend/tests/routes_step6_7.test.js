const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/computer_channel_step6_7_test';

const { config } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { createApp } = require('../app');
const User = require('../models/User');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Invoice = require('../models/Invoice');
const Review = require('../models/Review');
const Offer = require('../models/Offer');
const DailyUpdate = require('../models/DailyUpdate');
const RefreshToken = require('../models/RefreshToken');

async function loginAs(app, email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `Expected login success for ${email}, got ${res.status}`);
  return res.body.accessToken;
}

describe('Steps 6 & 7: RBAC, Ownership Isolation, Atomic Stock, Order Workflow & Cloudinary Sign', () => {
  let app;
  let adminUser;
  let customerA;
  let customerB;
  let adminToken;
  let tokenA;
  let tokenB;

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
      Category.deleteMany({}),
      Cart.deleteMany({}),
      Order.deleteMany({}),
      Invoice.deleteMany({}),
      Review.deleteMany({}),
      Offer.deleteMany({}),
      DailyUpdate.deleteMany({}),
      RefreshToken.deleteMany({})
    ]);

    adminUser = await User.create({
      name: 'Admin One',
      email: 'admin1@example.com',
      password: 'Password1',
      role: 'admin'
    });
    customerA = await User.create({
      name: 'Customer A',
      email: 'a@example.com',
      phone: '+923001111111',
      password: 'Password1',
      role: 'customer'
    });
    customerB = await User.create({
      name: 'Customer B',
      email: 'b@example.com',
      phone: '+923002222222',
      password: 'Password1',
      role: 'customer'
    });

    adminToken = await loginAs(app, 'admin1@example.com', 'Password1');
    tokenA = await loginAs(app, 'a@example.com', 'Password1');
    tokenB = await loginAs(app, 'b@example.com', 'Password1');
  });

  it('enforces RBAC on /admin/*, /cart, and /orders', async () => {
    // Guest calling /admin/* gets 401
    const guestAdmin = await request(app).get('/api/admin/dashboard');
    assert.equal(guestAdmin.status, 401);

    // Customer calling /admin/* gets 403
    const custAdmin = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(custAdmin.status, 403);

    // Admin calling /cart or POST /orders gets 403
    const adminCart = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminCart.status, 403);

    const adminOrder = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        shippingAddress: { street: '1 Admin Rd', city: 'Lahore' }
      });
    assert.equal(adminOrder.status, 403);

    // Public routes work without auth
    const pubProducts = await request(app).get('/api/products');
    assert.equal(pubProducts.status, 200);
    const pubStore = await request(app).get('/api/store-info');
    assert.equal(pubStore.status, 200);
    assert.ok(pubStore.body.storeInfo.storeName);
  });

  it('isolates customer orders, invoices & reviews (returns 404 to other customer) and rejects client-supplied price/total/status', async () => {
    const product = await Product.create({
      name: 'RTX 4070 GPU',
      brand: 'NVIDIA',
      category: 'GPUs',
      price: 200000,
      discount: 10,
      stock: 5
    });

    // Reject client-supplied status, price, or totalAmount
    const tampered = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        shippingAddress: { street: '10 Gulberg', city: 'Lahore' },
        items: [{ productId: String(product._id), quantity: 1 }],
        status: 'Delivered',
        totalAmount: 1
      });
    assert.equal(tampered.status, 400);

    // Customer A places legitimate order
    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        shippingAddress: { street: '10 Gulberg', city: 'Lahore' },
        items: [{ productId: String(product._id), quantity: 2 }]
      });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.order.status, 'Pending');
    // Server computed price: 200000 * 0.9 * 2 = 360000
    assert.equal(orderRes.body.order.totalAmount, 360000);
    const orderId = orderRes.body.order._id;

    // Admin generates invoice for order
    const invCreate = await request(app)
      .post(`/api/admin/invoices/${orderId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(invCreate.status, 201);
    assert.equal(invCreate.body.invoice.grandTotal, 360000);

    // Customer A can fetch own order and invoice
    const aOrder = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(aOrder.status, 200);
    const aInv = await request(app)
      .get(`/api/invoices/${orderId}`)
      .set('Authorization', `Bearer ${tokenA}`);
    assert.equal(aInv.status, 200);

    // Customer B requesting Customer A's order, cancel, or invoice gets 404 (not 403)
    const bOrder = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(bOrder.status, 404);

    const bCancel = await request(app)
      .put(`/api/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({});
    assert.equal(bCancel.status, 404);

    const bInv = await request(app)
      .get(`/api/invoices/${orderId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    assert.equal(bInv.status, 404);

    // Review ownership & moderation
    const revCreate = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: String(product._id), rating: 5, comment: 'Great GPU!' });
    assert.equal(revCreate.status, 201);
    const reviewId = revCreate.body.review._id;

    // Duplicate review by same user -> 409
    const revDup = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ productId: String(product._id), rating: 4, comment: 'Again' });
    assert.equal(revDup.status, 409);

    // Customer B cannot edit Customer A's review -> 404
    const revBEdit = await request(app)
      .put(`/api/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ comment: 'Hacked' });
    assert.equal(revBEdit.status, 404);

    // Public reviews hide unapproved; once admin approves, visible; once hidden, hidden
    const pubBefore = await request(app).get(`/api/reviews/product/${product._id}`);
    assert.equal(pubBefore.body.reviews.length, 0);

    await request(app)
      .put(`/api/admin/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isApproved: true, isHidden: false });
    const pubApproved = await request(app).get(`/api/reviews/product/${product._id}`);
    assert.equal(pubApproved.body.reviews.length, 1);

    await request(app)
      .put(`/api/admin/reviews/${reviewId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isHidden: true });
    const pubHidden = await request(app).get(`/api/reviews/product/${product._id}`);
    assert.equal(pubHidden.body.reviews.length, 0);
  });

  it('handles concurrent orders for the last unit cleanly (exactly one succeeds) and rejects invalid status jumps', async () => {
    const lastUnitProduct = await Product.create({
      name: 'Limited Edition SSD',
      brand: 'Samsung',
      category: 'Storage',
      price: 25000,
      stock: 1
    });

    const payload = {
      shippingAddress: { street: '55 Liberty', city: 'Lahore' },
      items: [{ productId: String(lastUnitProduct._id), quantity: 1 }]
    };

    const [resA, resB] = await Promise.all([
      request(app).post('/api/orders').set('Authorization', `Bearer ${tokenA}`).send(payload),
      request(app).post('/api/orders').set('Authorization', `Bearer ${tokenB}`).send(payload)
    ]);

    const statuses = [resA.status, resB.status].sort((x, y) => x - y);
    assert.deepEqual(statuses, [201, 409], `Expected [201, 409], got ${statuses}`);

    const updatedProduct = await Product.findById(lastUnitProduct._id);
    assert.equal(updatedProduct.stock, 0);

    const winnerOrder = resA.status === 201 ? resA.body.order : resB.body.order;

    // Invalid status jump Pending -> Shipped must fail with 400
    const badJump = await request(app)
      .put(`/api/admin/orders/${winnerOrder._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Shipped' });
    assert.equal(badJump.status, 400);

    // Valid transition Pending -> Confirmed succeeds
    const validJump = await request(app)
      .put(`/api/admin/orders/${winnerOrder._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'Confirmed' });
    assert.equal(validJump.status, 200);
    assert.equal(validJump.body.order.status, 'Confirmed');

    // Customer cannot cancel once Confirmed
    const winnerToken = resA.status === 201 ? tokenA : tokenB;
    const custCancel = await request(app)
      .put(`/api/orders/${winnerOrder._id}/cancel`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({});
    assert.equal(custCancel.status, 400);
  });

  it('protects admin self-harm / last-admin removal and validates Cloudinary signed uploads', async () => {
    // Admin cannot deactivate themselves
    const selfDeactivate = await request(app)
      .put(`/api/admin/users/${adminUser._id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    assert.equal(selfDeactivate.status, 403);

    // Admin can create a second admin
    const createAdmin2 = await request(app)
      .post('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Admin Two',
        email: 'admin2@example.com',
        password: 'Password1'
      });
    assert.equal(createAdmin2.status, 201);
    assert.equal(createAdmin2.body.user.role, 'admin');
    const admin2Id = createAdmin2.body.user._id;
    const admin2Token = await loginAs(app, 'admin2@example.com', 'Password1');

    // Admin 2 deactivates Admin 1 -> allowed since Admin 2 remains active
    const deactAdmin1 = await request(app)
      .put(`/api/admin/users/${adminUser._id}`)
      .set('Authorization', `Bearer ${admin2Token}`)
      .send({ isActive: false });
    assert.equal(deactAdmin1.status, 200);

    // Admin 1's existing token stops working immediately
    const admin1After = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(admin1After.status, 401);

    // Now Admin 2 is the last active admin -> cannot deactivate or delete themselves
    const selfDeact2 = await request(app)
      .put(`/api/admin/users/${admin2Id}`)
      .set('Authorization', `Bearer ${admin2Token}`)
      .send({ isActive: false });
    assert.equal(selfDeact2.status, 403);

    // Reactivate admin 1, then test last-admin guard via another check:
    await User.updateOne({ _id: adminUser._id }, { $set: { isActive: true } });
    // Admin 1 cannot demote admin 2 if admin 1 was inactive; wait - test demoting last admin directly
    await User.deleteOne({ _id: admin2Id });
    const admin1ReLogin = await loginAs(app, 'admin1@example.com', 'Password1');
    const selfDemote = await request(app)
      .put(`/api/admin/users/${adminUser._id}`)
      .set('Authorization', `Bearer ${admin1ReLogin}`)
      .send({ role: 'customer' });
    assert.equal(selfDemote.status, 403);

    // Cloudinary upload signing validation (Step 7)
    const badType = await request(app)
      .post('/api/admin/uploads/sign')
      .set('Authorization', `Bearer ${admin1ReLogin}`)
      .send({ fileType: 'svg', fileSize: 1024 });
    assert.equal(badType.status, 400);

    const tooLarge = await request(app)
      .post('/api/admin/uploads/sign')
      .set('Authorization', `Bearer ${admin1ReLogin}`)
      .send({ fileType: 'png', fileSize: 6 * 1024 * 1024 });
    assert.equal(tooLarge.status, 400);

    const validSign = await request(app)
      .post('/api/admin/uploads/sign')
      .set('Authorization', `Bearer ${admin1ReLogin}`)
      .send({ fileType: 'webp', fileSize: 102400 });
    assert.equal(validSign.status, 200);
    assert.ok(validSign.body.signature);
    assert.equal(validSign.body.cloudName, config.cloudinary.cloudName);
    assert.equal(validSign.body.apiKey, config.cloudinary.apiKey);
    // Secret must NEVER be leaked in response
    assert.equal(JSON.stringify(validSign.body).includes(config.cloudinary.apiSecret), false);

    // Verify signature is valid SHA-1 HMAC over params + apiSecret
    const expectedSig = crypto
      .createHash('sha1')
      .update(
        `allowed_formats=jpg,jpeg,png,webp&folder=computer-channel/products&timestamp=${validSign.body.timestamp}${config.cloudinary.apiSecret}`
      )
      .digest('hex');
    assert.equal(validSign.body.signature, expectedSig);
  });
});

