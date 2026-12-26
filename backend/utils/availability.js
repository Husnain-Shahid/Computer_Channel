// Stock is available after reservations. Floor is the remaining POS allocation
// or a safety buffer that physical sales may consume in shared mode.
const webFilter = { channel: { $ne: 'pos' }, isActive: { $ne: false } };
const onlineMinimum = (qty) => ({
  $expr: { $gte: ['$stock', { $add: [qty, { $ifNull: ['$floor', 0] }] }] },
});
function balances(p) {
  const floor = p.floor || 0;
  return {
    pos:
      p.isActive === false || !p.channel || p.channel === 'online'
        ? 0
        : p.channel === 'allocated'
          ? Math.min(floor, p.stock)
          : p.stock,
    online:
      p.isActive === false || p.channel === 'pos'
        ? 0
        : Math.max(0, p.stock - floor),
  };
}
function publicProduct(doc) {
  if (!doc) return doc;
  const p = doc.toObject ? doc.toObject() : doc;
  const { floor, channel, business, ...safe } = p;
  return { ...safe, stock: balances(p).online };
}
module.exports = { webFilter, onlineMinimum, balances, publicProduct };
