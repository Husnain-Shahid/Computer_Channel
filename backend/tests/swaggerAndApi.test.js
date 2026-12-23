const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../app');
const Product = require('../models/Product');

let mongod;
let app;

describe('API Documentation (Swagger) & Public Edge Cases', () => {
  before(async () => {
    process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_key_1234567890';
    process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_key_1234567890';
    process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    app = createApp();

    await Product.create({
      name: 'Dell Latitude 5540',
      brand: 'Dell',
      category: 'Laptops',
      price: 185000,
      discount: 5,
      stock: 3,
      isActive: true,
    });
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it('serves OpenAPI JSON spec and Swagger UI HTML', async () => {
    const jsonRes = await request(app).get('/api/docs.json');
    assert.equal(jsonRes.status, 200);
    assert.equal(jsonRes.body.openapi, '3.0.3');
    assert.ok(jsonRes.body.paths['/api/products']);

    const uiRes = await request(app).get('/api/docs/');
    assert.equal(uiRes.status, 200);
    assert.match(uiRes.text, /Swagger UI/i);
  });

  it('filters products by search and handles invalid ObjectId / missing product edge cases', async () => {
    const searchRes = await request(app).get('/api/products?search=Latitude');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.products.length, 1);

    const invalidIdRes = await request(app).get('/api/products/not-a-valid-id');
    assert.equal(invalidIdRes.status, 404);

    const missingId = new mongoose.Types.ObjectId().toString();
    const notFoundRes = await request(app).get(`/api/products/${missingId}`);
    assert.equal(notFoundRes.status, 404);
  });
});
