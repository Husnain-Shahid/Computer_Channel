const mongoose = require('mongoose');
const crypto = require('node:crypto');
const Product = require('../models/Product');
const AppError = require('../utils/AppError');
const { supportsTransactions } = require('../config/db');
const { Schema } = mongoose;
// Append-only journal. Monetary fields are integer paisa, including snapshots.
const schema = new Schema({
  key: { type: String, unique: true },
  hash: String,
  ref: { type: String, unique: true },
  kind: { type: String, index: true },
  actor: String,
  party: String,
  phone: String,
  source: String,
  note: String,
  channel: String,
  lines: [Schema.Types.Mixed],
  payments: [Schema.Types.Mixed],
  total: Number,
  cost: Number,
  paid: Number,
  due: Number,
  cash: Number,
  details: Schema.Types.Mixed,
  at: { type: Date, default: Date.now, index: true },
});
schema.index({ kind: 1, at: -1 });
schema.index({ source: 1 });
schema.index({ phone: 1, at: -1 });
schema.index({ 'lines.id': 1, at: -1 });
const Entry = mongoose.model('ShopEntry', schema);
const Serial = mongoose.model(
  'ShopSerial',
  new Schema({ code: { type: String, unique: true }, product: String }),
);
const Account = mongoose.model(
  'ShopAccount',
  new Schema({
    key: { type: String, unique: true },
    party: String,
    balance: Number,
  }),
);
const Shift = mongoose.model(
  'ShopShift',
  new Schema({
    actor: { type: String, unique: true },
    ref: String,
    cash: Number,
  }),
);
const guard = (ok, msg, status = 409) => {
  if (!ok) throw new AppError(msg, status);
};
const sum = (list, fn) => list.reduce((s, l) => s + fn(l), 0);
const money = (n) => Math.round(n * 100);
async function atomic(fn) {
  guard(
    supportsTransactions(),
    'Shop operations require a MongoDB replica set',
    503,
  );
  return mongoose.connection.transaction(fn);
}
async function record(session, data) {
  const entry = new Entry({
    ref:
      data.kind.toUpperCase() +
      '-' +
      crypto.randomUUID().slice(0, 13).toUpperCase(),
    ...data,
  });
  for (const field of ['total', 'paid', 'due', 'cash', 'cost']) {
    if (entry[field] != null)
      guard(Number.isSafeInteger(entry[field]), 'Invalid money total', 400);
  }
  await entry.save({ session });
  return entry.toObject();
}
function take(p, qty, codes = []) {
  const info = p.business || {};
  const units = info.units;
  if (!units)
    return { cost: info.cost == null ? null : info.cost * qty, units: [] };
  const chosen = codes.length
    ? units.filter((u) => codes.includes(u.code))
    : units.slice(0, qty);
  guard(
    chosen.length === qty && (!codes.length || codes.length === qty),
    'Check serial numbers for ' + p.name,
  );
  info.units = units.filter((u) => !chosen.includes(u));
  p.markModified('business');
  return {
    cost: chosen.some((u) => u.cost == null)
      ? null
      : sum(chosen, (u) => u.cost),
    units: chosen,
  };
}
async function reserve(session, order, products) {
  const lines = [];
  for (const item of order.items) {
    const id = String(item.product),
      p = products.get(id);
    const picked = take(p, item.quantity);
    if (p.business?.units)
      await Product.updateOne(
        { _id: id },
        { $set: { 'business.units': p.business.units } },
        { session },
      );
    lines.push({
      id,
      name: p.name,
      category: p.category,
      brand: p.brand,
      sku: p.business?.sku,
      qty: item.quantity,
      total: money(item.lineTotal),
      ...picked,
      warranty: p.business?.warranty || 0,
    });
  }
  await record(session, {
    key: 'reserve:' + order._id,
    ref: order.orderNumber,
    kind: 'reserve',
    actor: 'Website',
    channel: 'online',
    lines,
    total: money(order.totalAmount),
  });
}
async function transition(order, status, user) {
  const run = async (session) => {
    const prior = order.status;
    const updated = await order.constructor.findOneAndUpdate(
      { _id: order._id, status: prior },
      { $set: { status } },
      { session, returnDocument: 'after' },
    );
    guard(updated, 'Order changed. Refresh and retry.');
    const saved = await Entry.findOne({ key: 'reserve:' + order._id })
      .session(session)
      .lean();
    const lines =
      saved?.lines ||
      order.items.map((i) => ({
        id: String(i.product),
        name: i.productName,
        qty: i.quantity,
        total: money(i.lineTotal),
        cost: null,
      }));
    if (status === 'Cancelled') {
      guard(prior !== 'Shipped', 'Use the return workflow for shipments');
      for (const l of lines) {
        const changes = { $inc: { stock: l.qty } };
        if (l.units?.length)
          changes.$push = { 'business.units': { $each: l.units } };
        const result = await Product.updateOne({ _id: l.id }, changes, {
          session,
        });
        guard(result.matchedCount, 'Missing product for cancellation');
      }
      for (const i of order.items.filter((i) => i.saleEventId)) {
        await require('../models/SaleEvent').updateOne(
          {
            _id: i.saleEventId,
            items: {
              $elemMatch: {
                product: i.product,
                soldCount: { $gte: i.quantity },
              },
            },
          },
          { $inc: { 'items.$.soldCount': -i.quantity } },
          { session },
        );
      }
    }
    if (['Delivered', 'Cancelled', 'Shipped'].includes(status)) {
      await record(session, {
        kind: status === 'Delivered' ? 'sale' : status.toLowerCase(),
        key: status + ':' + order._id,
        source: order.orderNumber,
        actor: user.email,
        party: order.customerName,
        phone: order.shippingAddress.phone,
        channel: 'online',
        lines,
        total: money(order.totalAmount),
        cost: lines.some((l) => l.cost == null)
          ? null
          : sum(lines, (l) => l.cost),
      });
    }
    return updated;
  };
  if (supportsTransactions()) return atomic(run);
  guard(
    process.env.NODE_ENV === 'test',
    'Order transitions require a replica set',
    503,
  );
  return run(null);
}
module.exports = {
  Entry,
  Account,
  Shift,
  Serial,
  atomic,
  record,
  sum,
  money,
  guard,
  take,
  reserve,
  transition,
};
