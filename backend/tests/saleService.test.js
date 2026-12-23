const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const Product = require('../models/Product');
const SaleEvent = require('../models/SaleEvent');
const User = require('../models/User');
const { getSaleMap, getEffectivePricing } = require('../utils/saleService');
const { executeOrderPlacement } = require('../utils/orderService');

let mongod;

describe('SaleEvent & saleService unit tests', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      Product.deleteMany({}),
      SaleEvent.deleteMany({}),
      User.deleteMany({})
    ]);
  });

  it('getSaleMap returns live event pricing and skips paused/scheduled/ended events', async () => {
    const p1 = await Product.create({
      name: 'RTX 4070',
      brand: 'MSI',
      category: 'GPU',
      price: 200000,
      stock: 10
    });

    const now = Date.now();
    await SaleEvent.create({
      title: '11.11 Mega Sale',
      slug: '11-11-mega-sale',
      startDate: new Date(now - 60_000),
      endDate: new Date(now + 3600_000),
      isActive: true,
      items: [{ product: p1._id, discountPercentage: 25, saleStock: 10, soldCount: 2 }]
    });

    await SaleEvent.create({
      title: 'Paused Sale',
      slug: 'paused-sale',
      startDate: new Date(now - 60_000),
      endDate: new Date(now + 3600_000),
      isActive: false,
      items: [{ product: p1._id, discountPercentage: 60 }]
    });

    await SaleEvent.create({
      title: 'Future Sale',
      slug: 'future-sale',
      startDate: new Date(now + 3600_000),
      endDate: new Date(now + 7200_000),
      isActive: true,
      items: [{ product: p1._id, discountPercentage: 70 }]
    });

    const map = await getSaleMap([p1._id]);
    const info = map.get(String(p1._id));
    assert.ok(info);
    assert.equal(info.discount, 25);
    assert.equal(info.title, '11.11 Mega Sale');
    assert.equal(info.remaining, 8);
    assert.equal(info.soldPercent, 20);
  });

  it('highest-discount rule picks winning live event and compares against product/offer discount', async () => {
    const p1 = await Product.create({
      name: 'ThinkPad X1',
      brand: 'Lenovo',
      category: 'Laptop',
      price: 100000,
      discount: 10,
      stock: 15
    });

    const now = Date.now();
    await SaleEvent.create({
      title: 'Weekend Flash',
      slug: 'weekend-flash',
      startDate: new Date(now - 60_000),
      endDate: new Date(now + 3600_000),
      isActive: true,
      items: [{ product: p1._id, discountPercentage: 20 }]
    });

    await SaleEvent.create({
      title: 'Eid Dhamaka',
      slug: 'eid-dhamaka',
      startDate: new Date(now - 60_000),
      endDate: new Date(now + 3600_000),
      isActive: true,
      items: [{ product: p1._id, discountPercentage: 40 }]
    });

    const map = await getSaleMap([p1._id]);
    const info = map.get(String(p1._id));
    assert.equal(info.discount, 40);
    assert.equal(info.title, 'Eid Dhamaka');

    const pricing = getEffectivePricing({ product: p1, activeOfferDiscount: 15, saleInfo: info });
    assert.equal(pricing.effectiveDiscount, 40);
    assert.equal(pricing.finalPrice, 60000);
    assert.equal(pricing.saleWon, true);
  });

  it('sold-out sale item is skipped by getSaleMap and repriced to normal price with notice at checkout', async () => {
    const p1 = await Product.create({
      name: 'Gaming Monitor',
      brand: 'ASUS',
      category: 'Monitor',
      price: 50000,
      discount: 0,
      stock: 10
    });

    const customer = await User.create({
      name: 'Test Buyer',
      email: 'buyer@example.com',
      phone: '03001234567',
      password: 'Password123',
      role: 'customer'
    });

    const now = Date.now();
    const sale = await SaleEvent.create({
      title: 'Black Friday',
      slug: 'black-friday',
      startDate: new Date(now - 60_000),
      endDate: new Date(now + 3600_000),
      isActive: true,
      items: [{ product: p1._id, discountPercentage: 50, saleStock: 2, soldCount: 0 }]
    });

    // Buyer 1 buys all 2 limited sale units
    const order1 = await executeOrderPlacement({
      user: customer,
      shippingAddress: { street: 'Street 1', city: 'Lahore', country: 'Pakistan' },
      requestedItems: [{ productId: String(p1._id), quantity: 2 }]
    });
    assert.equal(order1.totalAmount, 50000); // 2 * 25,000
    assert.equal(order1.items[0].saleTitle, 'Black Friday');
    assert.equal(order1.items[0].saleDiscount, 50);

    // Now getSaleMap skips p1 because soldCount (2) >= saleStock (2)
    const mapAfter = await getSaleMap([p1._id]);
    assert.equal(mapAfter.has(String(p1._id)), false);

    // Reset soldCount to 1 so p1 appears in getSaleMap with 1 remaining, then buy 2 -> triggers oversell fallback
    await SaleEvent.updateOne({ _id: sale._id }, { $set: { 'items.0.soldCount': 1 } });
    const order2 = await executeOrderPlacement({
      user: customer,
      shippingAddress: { street: 'Street 1', city: 'Lahore', country: 'Pakistan' },
      requestedItems: [{ productId: String(p1._id), quantity: 2 }]
    });
    assert.equal(order2.totalAmount, 100000); // Repriced to normal 2 * 50,000
    assert.equal(order2.items[0].saleTitle, '');
    assert.equal(order2.notices.length, 1);
    assert.match(order2.notices[0], /Black Friday/);
  });
});
