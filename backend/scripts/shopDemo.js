// Use only fixture data and bind the demo to this computer.
const { randomBytes } = require('node:crypto');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { spawn } = require('node:child_process');
const path = require('node:path');
const random = () => randomBytes(40).toString('hex');
const frontend = path.resolve(__dirname, '../../frontend');
async function demo() {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  let server, client;
  const close = async () => {
    if (client) client.kill();
    if (server) server.close();
    await require('mongoose').disconnect();
    await db.stop();
  };
  try {
    const uri = db.getUri('counter_demo');
    Object.assign(process.env, {
      SKIP_DOTENV: 'true',
      NODE_ENV: 'development',
      CLIENT_URL: 'http://127.0.0.1:3210',
      MONGODB_URI: uri,
      JWT_ACCESS_SECRET: random(),
      JWT_REFRESH_SECRET: random(),
      CLOUDINARY_CLOUD_NAME: 'demo',
      CLOUDINARY_API_KEY: 'demo',
      CLOUDINARY_API_SECRET: random(),
    });
    const { connectDB } = require('../config/db');
    const conn = await connectDB(uri);
    if (conn.name !== 'counter_demo') throw Error('Unexpected demo database');
    const User = require('../models/User'),
      Product = require('../models/Product');
    const password = 'Demo1!' + random().slice(0, 12);
    await User.create({
      name: 'Demo Owner',
      role: 'admin',
      email: 'owner@example.test',
      password,
    });
    for (const [channel, name, floor] of [
      ['shared', 'Shared laptop', 0],
      ['pos', 'Counter mouse', 0],
      ['online', 'Web headset', 0],
      ['allocated', 'Allocated workstation', 4],
    ]) {
      await Product.create({
        name,
        channel,
        stock: 7,
        floor,
        category: 'Demo',
        brand: 'Demo',
        price: 60000,
        business: { cost: 5000000 },
      });
    }
    const app = require('../app').createApp();
    server = app.listen(0, '127.0.0.1');
    await require('node:events').once(server, 'listening');
    const api = 'http://127.0.0.1:' + server.address().port;
    const env = {
      ...process.env,
      NODE_ENV: 'development',
      NEXT_PUBLIC_API_BASE_URL: '/api',
      BACKEND_ORIGIN: api,
      NEXT_PUBLIC_BACKEND_ORIGIN: api,
      NEXT_TELEMETRY_DISABLED: '1',
    };
    client = spawn(
      process.execPath,
      [
        'node_modules/next/dist/bin/next',
        'dev',
        '--webpack',
        '-H',
        '127.0.0.1',
        '-p',
        '3210',
      ],
      { cwd: frontend, env, stdio: 'inherit' },
    );
    if (process.argv.includes('--smoke')) {
      try {
        for (let i = 0; i < 25; i++) {
          if (client.exitCode != null) throw Error('Demo process ended');
          try {
            const response = await fetch('http://127.0.0.1:3210/api/products', {
              signal: AbortSignal.timeout(15000),
            });
            const catalog = await response.json();
            if (
              !response.ok ||
              catalog.products.length !== 3 ||
              catalog.products.some((p) => p.channel || p.business)
            )
              throw Error('Unexpected catalogue');
            console.log('Disposable catalog verified across Next proxy');
            return;
          } catch (err) {
            if (err.cause?.code !== 'ECONNREFUSED') throw err;
          }
          await new Promise((r) => setTimeout(r, 1000));
        }
        throw Error('Demo unavailable');
      } finally {
        client.kill();
      }
    }
    console.log('Disposable demo at http://127.0.0.1:3210/admin/login');
    console.log('owner@example.test · temporary local password', password);
    console.log('Open Point of Sale after login. Ctrl+C discards this demo.');
    process.once('SIGINT', () => client.kill());
    await require('node:events').once(client, 'exit');
  } finally {
    await close();
  }
}
demo().catch((err) => {
  console.error(err.name);
  process.exitCode = 1;
});
