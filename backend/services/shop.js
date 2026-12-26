const crypto = require('node:crypto');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const { balances } = require('../utils/availability');
const {
  Entry,
  Account,
  Shift,
  Serial,
  guard,
  take,
  record,
  atomic,
  money,
  sum,
} = require('./books');
const { clearSaleCache } = require('../utils/saleService');

const permissions = {
  owner: [
    'staff',
    'bulk',
    'configure',
    'adjust',
    'order',
    'supplierReturn',
    'purchase',
    'sale',
    'quote',
    'return',
    'expense',
    'receive',
    'pay',
    'open',
    'close',
    'reports',
    'repair',
    'warranty',
    'update',
  ],
  manager: [
    'bulk',
    'configure',
    'adjust',
    'order',
    'supplierReturn',
    'purchase',
    'sale',
    'quote',
    'return',
    'expense',
    'receive',
    'pay',
    'open',
    'close',
    'reports',
    'repair',
    'warranty',
    'update',
  ],
  cashier: ['sale', 'quote', 'open', 'close'],
  inventory: ['adjust'],
  accountant: ['expense', 'receive', 'pay', 'reports', 'open', 'close'],
  technician: ['repair', 'warranty', 'update'],
};
const roleOf = (user) => (user.role === 'admin' ? 'owner' : user.shopRole);
function readable(e, role) {
  if (permissions[role].includes('reports')) return e;
  if (e.kind === 'adjust')
    return {
      ref: e.ref,
      at: e.at,
      kind: e.kind,
      note: e.note,
      lines: e.lines.map(({ name, qty, before, after }) => ({
        name,
        qty,
        before,
        after,
      })),
    };
  const {
    ref,
    at,
    kind,
    party,
    phone,
    total,
    paid,
    due,
    payments,
    note,
    source,
    lines,
  } = e;
  return {
    ref,
    at,
    kind,
    party,
    phone,
    total,
    paid,
    due,
    payments,
    note,
    source,
    details: {
      status: e.details?.status,
      build: e.details?.build,
      assembly: e.details?.assembly,
      expected: e.details?.expected,
      difference: e.details?.difference,
    },
    lines: lines.map(({ name, qty, price, total, units, warranty }) => ({
      price,
      name,
      qty,
      total,
      warranty,
      units: units?.map(({ code }) => ({ code })),
    })),
  };
}

async function updateAccount(session, e, type, change) {
  if (!change) return;
  guard(
    e.party && e.phone,
    'Name and phone required for credit or payments',
    400,
  );
  const key = type + ':' + e.phone;
  const account = await Account.findOneAndUpdate(
    { key, ...(change < 0 ? { balance: { $gte: -change } } : {}) },
    { $inc: { balance: change }, $set: { party: e.party } },
    { session, upsert: change > 0, returnDocument: 'after' },
  );
  guard(account, 'Payment exceeds balance');
  e.details = { ...e.details, balance: account.balance };
}
async function register(session, e) {
  const { actor, kind } = e;
  if (kind === 'open') {
    const shift = await Shift.create([{ actor, ref: e.key, cash: e.total }], {
      session,
    });
    e.details = { session: shift[0].ref };
    return;
  }
  if (kind === 'close') {
    const shift = await Shift.findOneAndDelete({ actor }, { session });
    guard(shift, 'No open register');
    const difference = e.total - shift.cash;
    guard(!difference || e.note, 'Explain the cash difference', 400);
    e.details = { session: shift.ref, expected: shift.cash, difference };
    return;
  }
  if (!e.cash) return;
  const shift = await Shift.findOneAndUpdate(
    { actor },
    { $inc: { cash: e.cash } },
    { session, returnDocument: 'after' },
  );
  guard(shift, 'Open a cash register first');
  guard(shift.cash >= 0, 'Not enough cash in register');
  e.details = { ...e.details, session: shift.ref };
}
async function configure(session, p, c, e) {
  const b = p.business || {};
  guard(
    c.version === p.updatedAt.toISOString(),
    'Stock or settings changed. Refresh first.',
  );
  guard(c.channel && c.floor != null, 'Select a channel and buffer', 400);
  guard(
    c.channel !== 'allocated' || c.floor <= p.stock,
    'POS allocation exceeds free stock',
  );
  if (c.serialized && !b.units)
    guard(
      c.cost != null || p.stock === 0,
      'Set unit cost before tracking existing serials',
      400,
    );
  const next = {
    ...b,
    sku: c.sku,
    posPrice: c.posPrice,
    minPrice: c.minPrice,
    cost: c.cost,
    warranty: c.warranty,
  };
  if (b.units) guard(c.cost === b.cost, 'Serialized costs are set on receipt');
  if (!b.units && c.serialized) {
    const reserved = await Order.exists({
      status: { $in: ['Pending', 'Confirmed', 'Processing'] },
      'items.product': p._id,
    }).session(session);
    guard(!reserved, 'Resolve open orders before enabling serials');
    guard(
      c.codes.length === p.stock,
      'Enter one unique serial per available unit',
    );
    next.units = c.codes.map((code) => ({ code, cost: c.cost }));
    for (const code of c.codes)
      await Serial.create([{ code, product: String(p._id) }], { session });
  }
  if (c.sku)
    guard(
      !(await Product.exists({
        _id: { $ne: p._id },
        'business.sku': c.sku,
      }).session(session)),
      'SKU already in use',
    );
  const before = { channel: p.channel, floor: p.floor, ...b };
  p.channel = c.channel;
  p.floor = ['allocated', 'shared'].includes(c.channel) ? c.floor : 0;
  p.business = next;
  e.details = {
    before,
    after: { channel: p.channel, floor: p.floor, ...next },
  };
}
async function products(session, c, e, role) {
  const ids = c.lines.map((l) => l.id);
  guard(
    ids.length && new Set(ids).size === ids.length,
    'Select unique products',
    400,
  );
  for (const line of c.lines) {
    const { id, qty, codes } = line;
    const p = await Product.findById(id).select('+business').session(session);
    guard(p, 'Product unavailable', 404);
    const b = p.business || {};
    const row = {
      id,
      name: p.name,
      category: p.category,
      brand: p.brand,
      sku: b.sku,
      qty,
      before: p.stock,
      threshold: p.lowStockThreshold,
      warranty: b.warranty || 0,
    };
    if (c.kind === 'order') {
      guard(line.price != null, 'Enter agreed unit cost', 400);
      row.price = line.price;
      row.total = line.price * qty;
    } else if (c.kind === 'supplierReturn') {
      guard(p.stock >= qty, 'Insufficient stock to return');
      guard(!b.units || codes.length === qty, 'Specify serials');
      Object.assign(row, take(p, qty, codes));
      p.stock -= qty;
      if (p.channel === 'allocated') p.floor = Math.min(p.floor, p.stock);
      row.qty = -qty;
      row.total = -line.price * qty;
      if (!b.units && p.stock && b.cost != null) {
        const remaining = b.cost * (p.stock + qty) + row.total;
        guard(
          remaining >= 0,
          'Review the original batch cost before returning',
        );
        b.cost = Math.round(remaining / p.stock);
        p.markModified('business');
      }
    } else if (c.kind === 'bulk') {
      guard(
        c.channel && c.floor != null && c.note,
        'Choose channel, quantity and reason',
        400,
      );
      guard(
        line.version === p.updatedAt.toISOString(),
        'Refresh changed stock before applying',
      );
      guard(
        c.channel !== 'allocated' || c.floor <= p.stock,
        'Insufficient stock to allocate ' + p.name,
      );
      row.previousChannel = p.channel;
      row.previousFloor = p.floor;
      p.channel = c.channel;
      p.floor = ['shared', 'allocated'].includes(c.channel) ? c.floor : 0;
      row.channel = p.channel;
      row.floor = p.floor;
    } else if (c.kind === 'configure') {
      await configure(session, p, c, e);
    } else if (c.kind === 'purchase' || c.kind === 'adjust') {
      guard(c.kind !== 'adjust' || c.note, 'Enter adjustment reason', 400);
      if (c.kind === 'adjust' && c.remove) {
        guard(p.stock >= qty, 'Not enough available stock');
        guard(!b.units || codes.length === qty, 'Select serials');
        Object.assign(row, take(p, qty, codes));
        p.stock -= qty;
        if (p.channel === 'allocated') p.floor = Math.min(p.stock, p.floor);
      } else {
        const cost = c.kind === 'purchase' ? line.price : b.cost;
        guard(
          c.kind !== 'purchase' || cost != null,
          'Provide purchase price',
          400,
        );
        if (b.units) {
          guard(cost != null, 'Use stock receipt to specify cost');
          guard(codes.length === qty, 'One new serial per unit required');
          for (const code of codes) {
            await Serial.create([{ code, product: id }], { session });
            b.units.push({ code, cost });
          }
        } else if (!p.stock || b.cost != null) {
          b.cost =
            cost == null
              ? null
              : Math.round(
                  ((b.cost || 0) * p.stock + qty * cost) / (p.stock + qty),
                );
        }
        p.business = b;
        p.markModified('business');
        p.stock += qty;
        Object.assign(row, { codes, total: cost == null ? null : qty * cost });
      }
    } else {
      const base = b.posPrice ?? money(p.price);
      const price = line.price ?? base;
      guard(
        p.isActive && p.channel !== 'online',
        'Unavailable at counter: ' + p.name,
      );
      guard(Number.isSafeInteger(price * qty), 'Price exceeds safe range', 400);
      const total = Number(
        (BigInt(price * qty) * BigInt(10000 - c.discount) + 5000n) / 10000n,
      );
      guard(total >= qty * (b.minPrice || 0), 'Minimum price for ' + p.name);
      if (role === 'cashier')
        guard(
          price === base && c.discount <= 500,
          'Manager approval required',
          403,
        );
      Object.assign(row, { base, price, total });
      if (c.kind === 'sale') {
        guard(balances(p).pos >= qty, 'Insufficient POS stock: ' + p.name);
        guard(!b.units || codes.length === qty, 'Select serials for ' + p.name);
        Object.assign(row, take(p, qty, codes));
        if (role === 'cashier')
          guard(
            row.cost == null || total >= row.cost,
            'Manager approval required',
            403,
          );
        p.stock -= qty;
        if (p.channel === 'allocated') p.floor -= qty;
      }
    }
    row.after = p.stock;
    if (!['quote', 'order'].includes(c.kind)) await p.save({ session });
    e.lines.push(row);
  }
  e.total = sum(e.lines, (l) => l.total || 0);
  e.cost = e.lines.some((l) => l.cost == null)
    ? null
    : sum(e.lines, (l) => l.cost);
  e.details = { ...e.details, discount: c.discount };
  if (c.build && ['sale', 'quote'].includes(c.kind)) {
    guard(c.note, 'Enter a name for the assembled PC', 400);
    e.details.build = c.note;
    e.details.assembly = c.assembly;
    e.total += c.assembly;
  }
}
async function refund(session, c, e) {
  const sale = await Entry.findOne({ ref: c.source, kind: 'sale' }).session(
    session,
  );
  guard(sale && sale.channel === 'pos', 'Select a POS invoice');
  guard(c.note, 'Provide return reason', 400);
  // Writing the source-specific claim serializes concurrent return attempts.
  await Account.findOneAndUpdate(
    { key: 'return:' + sale.ref },
    { $inc: { balance: 1 } },
    { upsert: true, session, returnDocument: 'after' },
  );
  const prior = await Entry.find({ kind: 'return', source: sale.ref })
    .session(session)
    .lean();
  const returned = new Set(prior.flatMap((r) => r.lines.map((l) => l.id)));
  guard(
    !sale.details?.build || !c.returnIds.length,
    'Return the entire assembled PC',
  );
  const selected = sale.lines.filter(
    (l) =>
      !returned.has(l.id) &&
      (!c.returnIds.length || c.returnIds.includes(l.id)),
  );
  guard(
    selected.length &&
      (!c.returnIds.length || selected.length === c.returnIds.length),
    'Unknown or already refunded item',
  );
  guard(!sale.due, 'Settle credit returns with an owner before refunding');
  e.party = sale.party;
  e.phone = sale.phone;
  e.total = -(sum(selected, (l) => l.total) + (sale.details?.assembly || 0));
  e.cost = selected.some((l) => l.cost == null)
    ? null
    : -sum(selected, (l) => l.cost);
  for (const l of selected) {
    const p = await Product.findById(l.id).select('+business').session(session);
    guard(p, 'Missing product');
    const before = p.stock;
    if (!c.damaged) {
      const b = p.business || {};
      if (b.units) {
        guard(l.units?.length === l.qty, 'Serial history missing');
        b.units.push(...l.units);
      } else
        b.cost =
          l.cost == null || (p.stock && b.cost == null)
            ? null
            : Math.round(
                ((b.cost || 0) * p.stock + l.cost) / (p.stock + l.qty),
              );
      p.business = b;
      p.markModified('business');
      p.stock += l.qty;
      if (p.channel === 'allocated') p.floor += l.qty;
    } else {
      p.set('business.damaged', (p.business?.damaged || 0) + l.qty);
      p.markModified('business');
    }
    await p.save({ session });
    e.lines.push({
      ...l,
      before,
      after: p.stock,
      total: -l.total,
      qty: -l.qty,
      cost: l.cost == null ? null : -l.cost,
    });
  }
  e.details = { damaged: c.damaged, build: sale.details?.build };
}

async function execute(c, user) {
  const role = roleOf(user);
  guard(permissions[role]?.includes(c.kind), 'Permission denied', 403);
  guard(
    new Set(c.payments.map((p) => p.method)).size === c.payments.length,
    'Duplicate payment method',
    400,
  );
  const actor = user.email,
    key = String(user._id) + ':' + c.key;
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(c))
    .digest('hex');
  const existing = async (session) => {
    const old = await Entry.findOne({ key }).session(session).lean();
    if (old)
      guard(
        old.hash === hash,
        'Request already used for a different operation',
      );
    return old;
  };
  const run = async (session) => {
    const old = await existing(session);
    if (old) return old;
    const { kind, party, phone, note, source, payments } = c;
    const e = {
      kind,
      key,
      hash,
      actor,
      party,
      phone,
      note,
      source,
      lines: [],
      payments,
      channel: 'pos',
      total: 0,
    };
    if (
      kind === 'supplierReturn' ||
      (kind === 'purchase' && source.startsWith('ORDER-'))
    ) {
      const receipt = kind === 'supplierReturn';
      const original = await Entry.findOne({
        ref: source,
        kind: receipt ? 'purchase' : 'order',
      }).session(session);
      guard(
        original && original.phone === phone,
        'Check supplier phone and original reference',
      );
      if (receipt)
        guard(
          !original.due && note,
          'Use a fully paid purchase and record the reason',
        );
      await Account.findOneAndUpdate(
        { key: 'linked:' + source },
        { $inc: { balance: 1 } },
        { upsert: true, session },
      );
      const previous = await Entry.find({ source, kind })
        .session(session)
        .lean();
      for (const line of c.lines) {
        const row = original.lines.find((l) => l.id === line.id);
        guard(
          row && row.total === line.price * row.qty,
          'Use original items and unit costs',
        );
        const history = previous
          .flatMap((x) => x.lines)
          .filter((l) => l.id === line.id);
        guard(
          sum(history, (l) => Math.abs(l.qty)) + line.qty <= row.qty,
          'Quantity exceeds remaining units',
        );
        if (receipt && row.codes?.length) {
          const used = new Set(
            history.flatMap((l) => l.units?.map((u) => u.code) || []),
          );
          guard(
            line.codes.every(
              (code) => row.codes.includes(code) && !used.has(code),
            ),
            'Check original serials',
          );
        }
      }
    }
    if (kind === 'sale' && source.startsWith('QUOTE-')) {
      guard(
        await Entry.exists({ ref: source, kind: 'quote' }).session(session),
        'Unknown quotation',
      );
      const claim = await Account.findOneAndUpdate(
        { key: 'converted:' + source },
        { $inc: { balance: 1 } },
        { upsert: true, session, returnDocument: 'after' },
      );
      guard(claim.balance === 1, 'Quotation already converted');
    }
    if (
      [
        'sale',
        'quote',
        'adjust',
        'configure',
        'bulk',
        'order',
        'supplierReturn',
        'purchase',
      ].includes(kind)
    ) {
      if (['configure', 'adjust'].includes(kind))
        guard(c.lines.length === 1, 'Select one product', 400);
      if (['purchase', 'supplierReturn', 'order'].includes(kind))
        guard(party && phone, 'Enter supplier name and phone', 400);
      await products(session, c, e, role);
    } else if (kind === 'return') await refund(session, c, e);
    else if (kind === 'staff') {
      const target = await User.findOne({
        _id: c.userId,
        role: 'customer',
        isActive: true,
      }).session(session);
      guard(target && c.role, 'Select an active non-admin account and role');
      e.details = {
        user: target.email,
        previous: target.shopRole,
        role: c.role,
      };
      target.shopRole = c.role === 'none' ? undefined : c.role;
      await target.save({ session });
    } else if (['repair', 'warranty', 'update'].includes(kind)) {
      guard(note, 'Provide device and service details', 400);
      if (kind === 'update')
        guard(
          await Entry.exists({
            kind: { $in: ['repair', 'warranty'] },
            ref: source,
          }).session(session),
          'Unknown ticket',
        );
      else guard(party && phone, 'Enter customer details', 400);
      e.details = { status: c.status || 'Received' };
    } else {
      guard(
        c.amount != null && (c.amount > 0 || ['open', 'close'].includes(kind)),
        'Enter amount',
        400,
      );
      e.total = c.amount;
      if (kind === 'expense') guard(note, 'Enter expense category', 400);
    }
    const financial = [
      'sale',
      'purchase',
      'supplierReturn',
      'return',
      'expense',
      'receive',
      'pay',
    ].includes(kind);
    guard(financial || !payments.length, 'Unexpected payments', 400);
    const paid = sum(payments, (l) => l.amount);
    if (financial) {
      guard(paid <= Math.abs(e.total), 'Payment exceeds total', 400);
      if (!['sale', 'purchase'].includes(kind))
        guard(paid === Math.abs(e.total), 'Exact payment required', 400);
      e.paid = paid;
      e.due = Math.abs(e.total) - paid;
      e.cash =
        (['purchase', 'pay', 'expense', 'return'].includes(kind) ? -1 : 1) *
        sum(payments, (l) => (l.method === 'Cash' ? l.amount : 0));
      if (['sale', 'receive'].includes(kind))
        await updateAccount(
          session,
          e,
          'customer',
          kind === 'sale' ? e.due : -paid,
        );
      if (['purchase', 'pay'].includes(kind))
        await updateAccount(
          session,
          e,
          'supplier',
          kind === 'purchase' ? e.due : -paid,
        );
    }
    if (kind === 'purchase' && c.tradeIn) {
      guard(
        note && e.paid === e.total,
        'Document the used device and record its full payment',
      );
      e.details.tradeIn = true;
    }
    if (c.dueDate && e.due) e.details = { ...e.details, dueDate: c.dueDate };
    await register(session, e);
    const stored = await record(session, e);
    await require('./shopAlerts')(session, stored);
    return stored;
  };
  let result;
  try {
    result = await atomic(run);
  } catch (err) {
    if (err.code !== 11000) throw err;
    result = await existing(null);
    guard(result, 'Duplicate SKU, serial or open register');
  }
  clearSaleCache();
  return readable(result, role);
}
module.exports = { permissions, roleOf, execute, readable };
