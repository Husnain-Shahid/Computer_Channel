const Alert = require('../models/LowStockAlert');
const Notification = require('../models/Notification');
const Movement = require('../models/StockMovement');
const Audit = require('../models/AuditLog');
async function logEntry(session, e) {
  await Audit.create(
    [
      {
        adminEmail: e.actor,
        action: 'shop.' + e.kind,
        targetCollection: 'shopentries',
        details: e.ref,
      },
    ],
    { session },
  );
  const messages = [];
  for (const l of e.lines) {
    if (l.before === l.after || l.before == null) continue;
    await Movement.create(
      [
        {
          productName: l.name,
          type: l.after > l.before ? 'IN' : 'OUT',
          quantity: Math.abs(l.after - l.before),
          reference: e.ref,
        },
      ],
      { session },
    );
    const filter = { productName: l.name, isResolved: false };
    if (l.after <= (l.threshold ?? 5)) {
      await Alert.updateOne(
        filter,
        { $set: { remainingQty: l.after } },
        { session, upsert: true },
      );
      if (l.before > (l.threshold ?? 5) || l.after === 0)
        messages.push({
          type: 'LOW_STOCK',
          message: l.name + ' · ' + l.after + ' available',
          relatedId: l.id,
        });
    } else
      await Alert.updateMany(
        filter,
        { $set: { isResolved: true } },
        { session },
      );
  }
  if (e.kind === 'close' && e.details.difference)
    messages.push({
      message:
        'Cash variance · ' + e.actor + ' · PKR ' + e.details.difference / 100,
    });
  if (e.kind === 'return')
    messages.push({
      message: 'Refund · ' + e.source + ' · PKR ' + -e.total / 100,
    });
  if (
    e.kind === 'sale' &&
    e.lines.some(
      (l) =>
        l.base * l.qty * 0.95 > l.total || (l.cost != null && l.cost > l.total),
    )
  )
    messages.push({ message: 'Review price override · ' + e.ref });
  if (messages.length) await Notification.insertMany(messages, { session });
}
module.exports = logEntry;
