const router = require('express').Router();
const { z } = require('zod');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { permissions, roleOf, execute, readable } = require('../services/shop');
const { Entry, Account, Shift, guard, money } = require('../services/books');
const { balances } = require('../utils/availability');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { escapeRegex, objectIdString } = require('../utils/validationSchemas');
const str = z.string().trim().max(150).default('');
const amount = z.number().int().min(0).max(1e10);
const codes = z
  .array(z.string().trim().min(1).max(80).toUpperCase())
  .max(500)
  .default([]);
const input = z
  .object({
    kind: z.enum(permissions.owner),
    key: z.string().uuid(),
    build: z.boolean().default(false),
    assembly: amount.default(0),
    returnIds: z.array(objectIdString).max(100).default([]),
    party: str,
    phone: z
      .string()
      .trim()
      .regex(/^(?:\+?\d{7,15})?$/)
      .default(''),
    note: z.string().trim().max(800).default(''),
    source: str,
    tradeIn: z.boolean().optional(),
    dueDate: z.iso.date().optional(),
    amount: amount.optional(),
    role: z
      .enum([
        'none',
        'cashier',
        'manager',
        'accountant',
        'technician',
        'inventory',
      ])
      .optional(),
    userId: objectIdString.optional(),
    status: str,
    lines: z
      .array(
        z
          .object({
            id: objectIdString,
            version: str,
            qty: z.number().int().min(1).max(1000),
            price: amount.optional(),
            codes,
          })
          .strict(),
      )
      .max(100)
      .default([]),
    payments: z
      .array(
        z.object({
          method: z.enum(['Cash', 'Bank', 'Card', 'Easypaisa', 'JazzCash']),
          amount: amount.positive(),
        }),
      )
      .max(5)
      .default([]),
    discount: z.number().int().min(0).max(9500).default(0),
    channel: z.enum(['pos', 'online', 'shared', 'allocated']).optional(),
    floor: z.number().int().min(0).optional(),
    sku: str.transform((x) => x.toUpperCase()),
    serialized: z.boolean().default(false),
    codes,
    version: str,
    warranty: z.number().int().min(0).max(3650).default(0),
    cost: amount.nullish(),
    posPrice: amount.nullish(),
    minPrice: amount.nullish(),
    remove: z.boolean().optional(),
    damaged: z.boolean().optional(),
  })
  .strict();
router.use(authenticate, (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  req.shop = roleOf(req.user);
  if (!permissions[req.shop])
    return res.status(403).json({ error: 'Shop access required' });
  next();
});
router.get('/me', async (req, res) => {
  const shift = await Shift.findOne({ actor: req.user.email }).lean();
  res.json({
    role: req.shop,
    actions: permissions[req.shop],
    shift,
    email: req.user.email,
  });
});
router.post('/entries', validate(input), async (req, res) =>
  res.json(await execute(req.body, req.user)),
);
const query = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  q: str,
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  kind: str,
  channel: str,
  method: str,
  actor: str,
  export: z.literal('excel').optional(),
  category: str,
});
router.get('/stock', validate(query, 'query'), async (req, res) => {
  const { page, q } = req.validatedQuery;
  const manage = permissions[req.shop].includes('configure');
  const stock = manage || req.shop === 'inventory';
  guard(stock || req.shop === 'cashier', 'Inventory access required', 403);
  const filter =
    stock && req.query.counter !== 'true' && req.query.counter !== '1'
      ? {}
      : { channel: { $in: ['shared', 'allocated', 'pos'] }, isActive: true };
  const regex = new RegExp(escapeRegex(q), 'i');
  if (q)
    filter.$or = [
      'name',
      'brand',
      'category',
      'business.sku',
      'business.units.code',
    ].map((k) => ({ [k]: regex }));
  const [list, total] = await Promise.all([
    Product.find(filter)
      .select('+business')
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * 24)
      .limit(24)
      .lean(),
    Product.countDocuments(filter),
  ]);
  const pending = stock
    ? await Order.aggregate([
        {
          $match: {
            status: { $in: ['Pending', 'Confirmed', 'Processing'] },
            'items.product': { $in: list.map((p) => p._id) },
          },
        },
        { $unwind: '$items' },
        {
          $group: { _id: '$items.product', count: { $sum: '$items.quantity' } },
        },
      ])
    : [];
  res.json({
    total,
    items: list.map((p) => {
      const b = p.business || {};
      const reserved =
        pending.find((r) => String(r._id) === String(p._id))?.count || 0;
      return {
        id: p._id,
        name: p.name,
        category: p.category,
        image: p.images?.[0]?.url,
        sku: b.sku,
        price: b.posPrice ?? money(p.price),
        pos: balances(p).pos,
        codes: b.units?.map((u) => u.code),
        warranty: b.warranty,
        ...(stock
          ? {
              channel: p.channel || 'online',
              active: p.isActive,
              stock: p.stock,
              reserved,
              damaged: b.damaged || 0,
              floor: p.floor || 0,
              online: balances(p).online,
              version: p.updatedAt,
              webPrice: money(p.price),
              low: p.stock <= p.lowStockThreshold,
            }
          : {}),
        ...(manage
          ? {
              cost: b.cost,
              minPrice: b.minPrice,
              posPrice: b.posPrice,
              value: b.units
                ? b.units.some((u) => u.cost == null)
                  ? null
                  : b.units.reduce((a, u) => a + u.cost, 0)
                : b.cost == null
                  ? null
                  : b.cost * p.stock,
            }
          : {}),
      };
    }),
  });
});
router.get('/balances', validate(query, 'query'), async (req, res) => {
  guard(
    permissions[req.shop].includes('reports'),
    'Finance access required',
    403,
  );
  const { q, page } = req.validatedQuery;
  const regex = new RegExp(escapeRegex(q), 'i');
  const filter = {
    key: /^(customer|supplier):/,
    $or: [{ key: regex }, { party: regex }],
  };
  if (req.validatedQuery.export)
    return require('../services/sheet')(
      res,
      Account.find(filter).sort({ balance: -1 }).lean().cursor(),
      ['Account', 'Name', 'Due PKR'],
      (r) => [r.key, r.party, r.balance / 100],
    );
  res.json({
    items: await Account.find(filter)
      .sort({ balance: -1, _id: 1 })
      .skip((page - 1) * 50)
      .limit(50),
    total: await Account.countDocuments(filter),
  });
});
router.get(
  '/statement',
  validate(
    z.object({
      account: z.string().regex(/^(customer|supplier):\+?\d{7,15}$/),
    }),
    'query',
  ),
  async (req, res) => {
    guard(
      permissions[req.shop].includes('reports'),
      'Finance access required',
      403,
    );
    const { account } = req.validatedQuery;
    const [type, phone] = account.split(':');
    const [invoice, payment] =
      type === 'customer' ? ['sale', 'receive'] : ['purchase', 'pay'];
    const rows = [];
    let balance = 0,
      first = 0;
    const items = Entry.find({
      channel: 'pos',
      phone,
      kind: { $in: [invoice, payment] },
    })
      .sort({ at: 1, _id: 1 })
      .select('ref at party kind paid total due details.dueDate')
      .lean()
      .cursor();
    for await (const entry of items) {
      const charge = entry.kind === invoice ? entry.due : 0;
      const credit = entry.kind === payment ? entry.paid : 0;
      balance += charge - credit;
      let remaining = credit;
      while (remaining > 0 && first < rows.length) {
        const line = rows[first];
        const used = Math.min(line.open, remaining);
        remaining -= used;
        line.open -= used;
        if (!line.open) first++;
      }
      rows.push({
        ref: entry.ref,
        party: entry.party,
        at: entry.at,
        kind: entry.kind,
        total: entry.total,
        paid: entry.paid,
        charge,
        credit,
        balance,
        open: charge,
        dueDate: entry.details?.dueDate,
      });
    }
    const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
    const overdue = rows
      .filter((r) => r.dueDate && r.dueDate < today)
      .reduce((sum, r) => sum + r.open, 0);
    res.json({ account, balance, overdue, rows });
  },
);
const User = require('../models/User');
const {
  normalizePhone,
  isValidPhone,
  validatePasswordStrength,
} = require('../utils/password');
const newStaff = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.string().trim().toLowerCase().email(),
    phone: z
      .string()
      .transform(normalizePhone)
      .refine(isValidPhone, 'Enter a valid phone number'),
    password: z.string().superRefine((value, ctx) => {
      const message = validatePasswordStrength(value);
      if (message) ctx.addIssue({ code: 'custom', message });
    }),
    shopRole: z.enum([
      'cashier',
      'manager',
      'inventory',
      'technician',
      'accountant',
    ]),
  })
  .strict();
router.post(
  '/staff',
  (req, res, next) => {
    guard(req.shop === 'owner', 'Owner only', 403);
    next();
  },
  validate(newStaff),
  async (req, res) => {
    try {
      const user = await User.create({ ...req.body, role: 'customer' });
      res
        .status(201)
        .json({
          _id: user.id,
          name: user.name,
          email: user.email,
          shopRole: user.shopRole,
        });
    } catch (error) {
      if (error.code === 11000)
        return res
          .status(409)
          .json({
            error:
              'Account already exists. Search for the account to assign access.',
          });
      throw error;
    }
  },
);
router.get('/staff', validate(query, 'query'), async (req, res) => {
  guard(req.shop === 'owner', 'Owner only', 403);
  const q = req.validatedQuery.q;
  const users = await User.find({
    role: 'customer',
    isActive: true,
    ...(q
      ? { email: new RegExp(escapeRegex(q), 'i') }
      : { shopRole: { $exists: true } }),
  })
    .select('name email shopRole')
    .limit(25)
    .lean();
  res.json(users);
});
router.get('/entries', validate(query, 'query'), async (req, res) => {
  const { from, to, kind, channel, method, actor, category, q, page } =
    req.validatedQuery;
  const full = permissions[req.shop].includes('reports');
  const match = {};
  if (from || to) {
    match.at = {};
    if (from) match.at.$gte = new Date(from + 'T00:00:00+05:00');
    if (to)
      match.at.$lt = new Date(Date.parse(to + 'T00:00:00+05:00') + 86400000);
  }
  if (kind) match.kind = kind;
  if (channel) match.channel = channel;
  if (actor) match.actor = actor;
  if (method) match['payments.method'] = method;
  if (category) match['lines.category'] = category;
  if (!full) {
    match.actor = req.user.email;
    match.kind = {
      $in: permissions[req.shop].filter((k) => !kind || k === kind),
    };
    if (req.shop === 'technician') delete match.actor;
  }
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    match.$or = [
      'ref',
      'phone',
      'party',
      'note',
      'source',
      'lines.name',
      'lines.sku',
      'lines.brand',
      'lines.units.code',
      'lines.codes',
    ].map((k) => ({ [k]: regex }));
  }
  if (req.validatedQuery.export) {
    guard(full, 'Finance access required', 403);
    const unit = (n) => (n == null ? '' : n / 100);
    return require('../services/sheet')(
      res,
      Entry.find(match).sort({ at: -1, _id: -1 }).lean().cursor(),
      [
        'Date PKT',
        'Reference',
        'Kind',
        'Channel',
        'Party',
        'Phone',
        'Staff',
        'Items',
        'Amount PKR',
        'Cost PKR',
        'Paid PKR',
        'Due at issue PKR',
        'Notes',
      ],
      (e) => [
        e.at.toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }),
        e.ref,
        e.kind,
        e.channel,
        e.party,
        e.phone,
        e.actor,
        e.lines.map((l) => l.name + ' × ' + l.qty).join(', '),
        unit(e.total),
        unit(e.cost),
        unit(e.paid),
        unit(e.due),
        e.note,
      ],
    );
  }
  const sales = { $in: ['$kind', ['sale', 'return']] };
  const when = (condition, value) => ({
    $sum: { $cond: [condition, value, 0] },
  });
  const summary = (field, lines = false) => [
    { $match: { kind: { $in: ['sale', 'return'] } } },
    ...(lines
      ? [
          { $unwind: '$lines' },
          ...(category ? [{ $match: { 'lines.category': category } }] : []),
        ]
      : []),
    {
      $group: {
        _id: field,
        sales: { $sum: lines ? '$lines.total' : '$total' },
        qty: {
          $sum: lines
            ? '$lines.qty'
            : { $cond: [{ $eq: ['$kind', 'sale'] }, 1, -1] },
        },
      },
    },
    { $sort: { sales: -1 } },
    { $limit: 50 },
  ];
  const [result] = await Entry.aggregate([
    { $match: match },
    { $sort: { at: -1, _id: -1 } },
    {
      $facet: {
        items: [{ $skip: (page - 1) * 50 }, { $limit: 50 }],
        totals: [
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              revenue: when(sales, '$total'),
              cost: when(sales, '$cost'),
              unknown: when(
                {
                  $and: [sales, { $eq: [{ $ifNull: ['$cost', null] }, null] }],
                },
                1,
              ),
              expenses: when({ $eq: ['$kind', 'expense'] }, '$total'),
              purchases: when(
                { $in: ['$kind', ['purchase', 'supplierReturn']] },
                '$total',
              ),
              cash: { $sum: '$cash' },
              units: when(sales, {
                $cond: [
                  '$details.build',
                  { $cond: [{ $eq: ['$kind', 'sale'] }, 1, -1] },
                  { $sum: '$lines.qty' },
                ],
              }),
            },
          },
        ],
        products: [
          { $match: { kind: { $in: ['sale', 'return'] } } },
          { $unwind: '$lines' },
          ...(category ? [{ $match: { 'lines.category': category } }] : []),
          {
            $group: {
              _id: '$lines.id',
              name: { $first: '$lines.name' },
              qty: { $sum: '$lines.qty' },
              revenue: { $sum: '$lines.total' },
            },
          },
          { $sort: { qty: -1 } },
          { $limit: 20 },
        ],
        channels: summary('$channel'),
        staff: summary('$actor'),
        categories: summary('$lines.category', true),
        brands: summary('$lines.brand', true),
        payments: [
          { $unwind: '$payments' },
          {
            $group: {
              _id: '$payments.method',
              sales: {
                $sum: {
                  $cond: [
                    {
                      $in: ['$kind', ['pay', 'return', 'expense', 'purchase']],
                    },
                    { $multiply: [-1, '$payments.amount'] },
                    '$payments.amount',
                  ],
                },
              },
              qty: { $sum: 1 },
            },
          },
        ],
        days: [
          { $match: { kind: { $in: ['sale', 'return'] } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  date: '$at',
                  format: '%Y-%m-%d',
                  timezone: 'Asia/Karachi',
                },
              },
              sales: { $sum: '$total' },
            },
          },
          { $sort: { _id: -1 } },
          { $limit: 31 },
        ],
      },
    },
  ]);
  const totals = result.totals[0] || { count: 0 };
  res.json({
    items: result.items.map((e) => readable(e, req.shop)),
    total: totals.count,
    ...(full
      ? {
          totals,
          days: result.days,
          products: result.products,
          groups: {
            'Net sales by channel': result.channels,
            'Recorded by': result.staff,
            Categories: result.categories,
            Brands: result.brands,
            'Net payment flow': result.payments,
          },
        }
      : {}),
  });
});
module.exports = router;
