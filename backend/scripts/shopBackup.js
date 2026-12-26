// Encrypted logical snapshot for small stores. Use a separate, protected key
// and backup volume. Restore always targets a new database, never production.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const zlib = require('node:zlib');
const mongoose = require('mongoose');
const { EJSON } = mongoose.mongo.BSON;
const header = Buffer.from('CCSHOP01');
const maxBytes = 64 * 1024 * 1024;
function keyFromEnv() {
  const hex = process.env.SHOP_BACKUP_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(hex))
    throw Error('Provide a 32-byte backup key as 64 hex characters');
  return Buffer.from(hex, 'hex');
}
async function snapshot(connection, key) {
  const collections = (
    await connection.db.listCollections({ type: 'collection' }).toArray()
  ).filter((c) => !c.name.startsWith('system.'));
  const result = [];
  let size = 0;
  const session = await connection.startSession();
  try {
    session.startTransaction({ readConcern: { level: 'snapshot' } });
    for (const { name } of collections) {
      const c = connection.db.collection(name);
      const docs = [];
      for await (const d of c.find({}, { session, promoteValues: false })) {
        size += mongoose.mongo.BSON.calculateObjectSize(d);
        if (size > maxBytes)
          throw Error('Use managed snapshots for larger databases');
        docs.push(d);
      }
      const indexes = (await c.indexes()).filter((i) => i.name !== '_id_');
      result.push({ name, docs, indexes });
    }
    await session.commitTransaction();
  } finally {
    await session.endSession();
  }
  const json = Buffer.from(EJSON.stringify(result, { relaxed: false }));
  if (json.length > maxBytes * 2)
    throw Error('Use managed snapshots for larger databases');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(header);
  const body = Buffer.concat([
    cipher.update(zlib.gzipSync(json)),
    cipher.final(),
  ]);
  return Buffer.concat([header, iv, cipher.getAuthTag(), body]);
}
async function restore(connection, buffer, key) {
  if (!buffer.subarray(0, 8).equals(header))
    throw Error('Unexpected archive format');
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    buffer.subarray(8, 20),
  );
  decipher.setAAD(header);
  decipher.setAuthTag(buffer.subarray(20, 36));
  const body = Buffer.concat([
    decipher.update(buffer.subarray(36)),
    decipher.final(),
  ]);
  const data = EJSON.parse(
    zlib.gunzipSync(body, { maxOutputLength: maxBytes * 2 }).toString(),
    { relaxed: false },
  );
  const db = connection
    .getClient()
    .db('shop_restore_' + crypto.randomUUID().replaceAll('-', ''));
  for (const { name, docs, indexes } of data) {
    const c = await db.createCollection(name);
    if (docs.length) await c.insertMany(docs);
    for (const index of indexes) {
      const {
        key,
        name,
        unique,
        sparse,
        partialFilterExpression,
        expireAfterSeconds,
        weights,
      } = index;
      const spec = weights
        ? Object.fromEntries(
            Object.keys(weights).map((field) => [field, 'text']),
          )
        : key;
      const opts = { name };
      for (const [k, v] of Object.entries({
        unique,
        sparse,
        partialFilterExpression,
        expireAfterSeconds,
        weights,
      }))
        if (v != null) opts[k] = v;
      await c.createIndex(spec, opts);
    }
    if ((await c.countDocuments()) !== docs.length)
      throw Error('Count mismatch');
  }
  return db.databaseName;
}
async function main() {
  mongoose.set('autoIndex', false);
  mongoose.set('autoCreate', false);
  const { connectDB } = require('../config/db');
  const key = keyFromEnv();
  const [mode, location] = process.argv.slice(2);
  if (
    !location ||
    !path.isAbsolute(location) ||
    !['save', 'restore-test'].includes(mode)
  )
    throw Error('Specify save or restore-test and an absolute path');
  if (mode === 'save') {
    const connection = await connectDB();
    const file = path.join(location, 'shop-' + Date.now() + '.ccbackup');
    await fs.writeFile(file, await snapshot(connection, key), {
      flag: 'wx',
      mode: 0o600,
    });
    console.log('Created encrypted snapshot', file);
  } else {
    const uri = process.env.SHOP_RESTORE_URI;
    if (!uri || uri === process.env.MONGODB_URI)
      throw Error('Separate restore connection required');
    const connection = await connectDB(uri);
    console.log(
      'Recovered into new database',
      await restore(connection, await fs.readFile(location), key),
    );
  }
}
if (require.main === module)
  main()
    .catch((e) => {
      console.error('Backup operation failed', e.name);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
module.exports = { snapshot, restore };
