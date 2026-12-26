// Read-only by default. No credentials or customer details in the report.
const mongoose = require('mongoose');
if (require.main === module) {
  mongoose.set('autoIndex', false);
  mongoose.set('autoCreate', false);
}
const Product = require('../models/Product');
const Order = require('../models/Order');
const History = require('../models/OrderStatusHistory');
const Inventory = require('../models/Inventory');
const { Entry, atomic, record, money } = require('../services/books');
const {
  connectDB,
  disconnectDB,
  supportsTransactions,
} = require('../config/db');
async function audit(apply = false) {
  const stats = {
    transactionSupport: supportsTransactions(),
    legacyProducts: 0,
    unpriced: 0,
    stockConflicts: [],
    pendingOrders: 0,
    missingReferences: 0,
    deliveredWithoutDate: 0,
    eligibleSales: 0,
    imported: 0,
  };
  for await (const p of Product.find().select('+business').lean().cursor()) {
    if (!p.channel) stats.legacyProducts++;
    if (p.business?.cost == null) stats.unpriced++;
    const old = await Inventory.findOne({ productName: p.name }).lean();
    if (
      (old && old.currentStock !== p.stock) ||
      !Number.isSafeInteger(p.stock) ||
      p.stock < 0 ||
      (p.business?.units && p.business.units.length !== p.stock) ||
      (p.channel === 'allocated' && p.floor > p.stock)
    )
      stats.stockConflicts.push(String(p._id));
  }
  for await (const order of Order.find({
    status: { $nin: ['Delivered', 'Cancelled', 'Shipped'] },
  })
    .lean()
    .cursor()) {
    stats.pendingOrders++;
    for (const item of order.items)
      if (!(await Product.exists({ _id: item.product })))
        stats.missingReferences++;
  }
  if (
    apply &&
    (!stats.transactionSupport ||
      stats.stockConflicts.length ||
      stats.missingReferences)
  )
    throw Error('Resolve conflicts before importing');
  for await (const order of Order.find({ status: 'Delivered' })
    .lean()
    .cursor()) {
    const key = 'Delivered:' + order._id;
    if (await Entry.exists({ key })) continue;
    const delivery = await History.findOne({
      orderId: order.orderNumber,
      newStatus: 'Delivered',
    })
      .sort({ timestamp: 1 })
      .lean();
    if (!delivery?.timestamp) {
      stats.deliveredWithoutDate++;
      continue;
    }
    stats.eligibleSales++;
    if (!apply) continue;
    await atomic(async (session) => {
      if (await Entry.exists({ key }).session(session)) return;
      const lines = order.items.map((l) => ({
        id: String(l.product),
        name: l.productName,
        qty: l.quantity,
        total: money(l.lineTotal),
        cost: null,
      }));
      await record(session, {
        key,
        kind: 'sale',
        source: order.orderNumber,
        channel: 'online',
        party: order.customerName,
        at: delivery.timestamp,
        actor: delivery.updatedBy,
        lines,
        total: money(order.totalAmount),
        cost: null,
        note: 'Historical delivery. Cost unknown.',
      });
    });
    stats.imported++;
  }
  return stats;
}
if (require.main === module)
  connectDB()
    .then(() => audit(process.argv.includes('--import-delivered')))
    .then(console.log)
    .catch((e) => {
      console.error('Shop audit failed', e.name);
      process.exitCode = 1;
    })
    .finally(disconnectDB);
module.exports = audit;
