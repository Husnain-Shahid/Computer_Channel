'use client';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { apiClient, formatApiError } from '@/lib/apiClient';
import {
  Cpu,
  FileText,
  ChartColumn,
  Undo2,
  Unlock,
  Lock,
  Boxes,
  SlidersHorizontal,
  Layers,
  ClipboardList,
  PackagePlus,
  PackageMinus,
  BookOpen,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  Wrench,
  ShieldCheck,
  Ticket,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Minus,
  Package,
  Search,
  Printer,
  ArrowRight,
  Download,
  ShoppingCart,
  RefreshCw,
} from 'lucide-react';
import './shop.css';

const base = '/admin/shop';
const labels: Record<string, string> = {
  sale: 'Point of sale',
  quote: 'Quotation',
  history: 'Register & reports',
  bulk: 'Bulk channels',
  configure: 'Stock & pricing',
  adjust: 'Adjust stock',
  order: 'Purchase order',
  purchase: 'Receive stock',
  supplierReturn: 'Supplier return',
  balances: 'Khata',
  receive: 'Collect dues',
  pay: 'Pay supplier',
  expense: 'Expense',
  open: 'Open drawer',
  close: 'Close drawer',
  return: 'Refund',
  repair: 'Repair',
  warranty: 'Warranty claim',
  update: 'Update ticket',
};
const methods = ['Cash', 'Bank', 'Card', 'Easypaisa', 'JazzCash'];
type Item = {
  image?: string;
  id: string;
  name: string;
  category: string;
  price: number;
  pos: number;
  sku?: string;
  codes?: string[];
  warranty?: number;
  stock: number;
  online: number;
  reserved: number;
  floor: number;
  channel: string;
  cost?: number;
  posPrice?: number;
  webPrice: number;
  value?: number;
  minPrice?: number;
  version: string;
  damaged: number;
  low: boolean;
  active: boolean;
};
type Line = { item: Item; qty: number; price: number; codes: string };
type Me = {
  email: string;
  role: string;
  actions: string[];
  shift?: { cash: number };
};
type Entry = {
  ref: string;
  kind: string;
  at: string;
  actor: string;
  party: string;
  phone: string;
  note: string;
  source: string;
  channel: string;
  total: number;
  cost?: number;
  paid?: number;
  due?: number;
  lines: {
    id: string;
    name: string;
    qty: number;
    price?: number;
    total: number;
    units?: { code: string }[];
    warranty?: number;
    before?: number;
    after?: number;
  }[];
  payments: { method: string; amount: number }[];
  details?: {
    build?: string;
    assembly?: number;
    status?: string;
    expected?: number;
    difference?: number;
    balance?: number;
    dueDate?: string;
    tradeIn?: boolean;
  };
};
type Result = {
  items: Entry[];
  total: number;
  totals?: Record<string, number>;
  days?: { _id: string; sales: number }[];
  groups?: Record<string, { _id: string; qty: number; sales: number }[]>;
  products?: { _id: string; name: string; qty: number; revenue: number }[];
};
type Balance = { key: string; party: string; balance: number };
const rs = (n?: number | null) =>
  n == null
    ? '—'
    : 'Rs ' + (n / 100).toLocaleString('en-PK', { maximumFractionDigits: 2 });
const inputPrice = (n?: number | null) => (n == null ? '' : n / 100);
const paisa = (s: string) => Math.round(Number(s) * 100);
const split = (s: string) =>
  s
    .toUpperCase()
    .split(/[,\s]+/)
    .filter(Boolean);
const date = (d: Date) =>
  d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Karachi' });
const stamp = (s: string) =>
  new Date(s).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' });
const pages = (n: number, size: number) => Math.max(1, Math.ceil(n / size));
function Pager({
  page,
  max,
  set,
}: {
  page: number;
  max: number;
  set: (n: number) => void;
}) {
  return (
    <div className="row">
      <button type="button" disabled={page <= 1} onClick={() => set(page - 1)}>
        Previous
      </button>{' '}
      {page} / {max}{' '}
      <button
        type="button"
        disabled={page >= max}
        onClick={() => set(page + 1)}
      >
        Next
      </button>
    </div>
  );
}
function Receipt({ entry: e, close }: { entry: Entry; close: () => void }) {
  const [thermal, setThermal] = useState(false);
  return (
    <div
      className="veil"
      role="dialog"
      aria-modal="true"
      aria-label="Record details"
    >
      <article className={'panel slip ' + (thermal ? 'narrow' : '')}>
        <div className="row noPrint">
          <button onClick={close}>Close</button>
          <button onClick={() => setThermal(!thermal)}>
            {thermal ? 'A4' : '80 mm'}
          </button>
          <button className="primary" onClick={() => window.print()}>
            <Printer size={16} />
            Print / PDF
          </button>
        </div>
        <h2>Computer Channel</h2>
        <b>
          {e.kind === 'sale' ? 'Sales invoice' : labels[e.kind] || e.kind} ·{' '}
          {e.ref}
        </b>
        <p>
          {stamp(e.at)} · {e.channel}
        </p>
        <p>
          {e.party || 'Walk-in'} {e.phone}
        </p>
        <p>
          {e.source} {e.note} {e.details?.status}
        </p>
        {e.lines.map((l) => (
          <div className="receiptLine" key={l.id}>
            <b>{l.name}</b>
            <p>
              {l.qty} units {l.price != null ? ' × ' + rs(l.price) : ''} ·{' '}
              {rs(l.total)}
            </p>
            {l.units?.map((u) => u.code).join(', ')}{' '}
            {l.warranty ? (
              <small>
                {l.warranty} days warranty{' '}
                {e.kind === 'sale'
                  ? ' · expires ' +
                    date(new Date(Date.parse(e.at) + l.warranty * 86400000))
                  : ''}
              </small>
            ) : null}
            {e.kind === 'adjust' && (
              <p>
                {l.before} → {l.after}
              </p>
            )}
          </div>
        ))}
        {e.details?.build && (
          <p>Custom build · Assembly {rs(e.details.assembly)}</p>
        )}
        {e.details?.dueDate && <p>Payment due {e.details.dueDate}</p>}
        {e.details?.tradeIn && <p>Used device intake</p>}
        <h3>Total {rs(e.total)}</h3>
        {e.payments?.map((p) => (
          <p key={p.method}>
            {p.method} {rs(p.amount)}
          </p>
        ))}
        {e.due != null && <b>Due at issue {rs(e.due)}</b>}
        {e.details?.difference != null && (
          <p>
            Expected {rs(e.details.expected)} · Difference{' '}
            {rs(e.details.difference)}
          </p>
        )}
        {e.details?.balance != null && (
          <p>Balance after entry {rs(e.details.balance)}</p>
        )}
      </article>
    </div>
  );
}
const sections = [
  ['Counter', 'sale', 'quote', 'return', 'history', 'open', 'close'],
  [
    'Inventory',
    'configure',
    'adjust',
    'bulk',
    'order',
    'purchase',
    'supplierReturn',
  ],
  ['Accounts', 'balances', 'receive', 'pay', 'expense'],
  ['Service', 'repair', 'warranty', 'update'],
];
const icons: Record<string, typeof Search> = {
  sale: ShoppingCart,
  quote: FileText,
  history: ChartColumn,
  return: Undo2,
  open: Unlock,
  close: Lock,
  configure: Boxes,
  adjust: SlidersHorizontal,
  bulk: Layers,
  order: ClipboardList,
  purchase: PackagePlus,
  supplierReturn: PackageMinus,
  balances: BookOpen,
  receive: ArrowDownLeft,
  pay: ArrowUpRight,
  expense: Wallet,
  repair: Wrench,
  warranty: ShieldCheck,
  update: Ticket,
};
function Brand() {
  return (
    <div className="counterBrand">
      <span>
        <Cpu size={23} />
      </span>
      <div>
        Computer Channel<small>Point of sale</small>
      </div>
    </div>
  );
}
function StaffLogin() {
  const { login } = useAuth();
  const [error, set] = useState(''),
    [busy, lock] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    lock(true);
    try {
      await login(
        String(data.get('email')).trim(),
        String(data.get('password')),
      );
    } catch (err) {
      set(formatApiError(err, 'Sign-in failed.'));
      lock(false);
    }
  }
  return (
    <div className="shop staffLogin">
      <form className="panel" onSubmit={submit}>
        <Brand />
        <h1>Staff sign in</h1>
        <p>Use the account assigned by your shop owner.</p>
        <label>
          Email address
          <input required name="email" type="email" autoComplete="username" />
        </label>
        <label>
          Password
          <input
            name="password"
            required
            type="password"
            autoComplete="current-password"
          />
        </label>
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <button disabled={busy} className="primary submit">
          {busy ? 'Signing in…' : 'Open counter'} <ArrowRight size={17} />
        </button>
        <Link href="/">Return to store</Link>
      </form>
    </div>
  );
}
export default function Shop({ start = 'sale' }: { start?: string }) {
  const { user, loading } = useAuth();
  if (loading) return <p>Loading account…</p>;
  if (!user) return <StaffLogin />;
  return <Workspace key={user.email} start={start} />;
}
function Workspace({ start }: { start: string }) {
  const { logout } = useAuth();
  const [menu, toggle] = useState(false);
  const [me, setMe] = useState<Me>(),
    [mode, setMode] = useState(() =>
      typeof window !== 'undefined'
        ? new URLSearchParams(location.search).get('view') || start
        : start,
    ),
    [error, fail] = useState(''),
    [rev, refresh] = useState(0),
    [receipt, show] = useState<Entry>(),
    [busy, setBusy] = useState(false);
  const [online, setOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine,
  );
  useEffect(() => {
    const connection = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) refresh((n) => n + 1);
    };
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    if (location.pathname === '/shop' && 'serviceWorker' in navigator)
      void navigator.serviceWorker
        .register('/shop-worker.js', { scope: '/shop' })
        .catch(() => {});
    return () => {
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
    };
  }, []);
  const actions = me?.actions || [];
  const views = Object.keys(labels).filter(
    (k) =>
      k === 'history' ||
      actions.includes(k) ||
      (k === 'balances' && actions.includes('reports')),
  );
  useEffect(() => {
    apiClient
      .get(base + '/me')
      .then((r) => setMe(r.data))
      .catch((err) => {
        if (err.response?.status === 403) setMe(undefined);
        fail(formatApiError(err, 'Shop access required'));
      });
  }, [rev]);
  const view = views.includes(mode) ? mode : views[0];

  const pending = useRef<{ body: string; key: string } | null>(null);
  async function save(data: Record<string, unknown>) {
    if (!navigator.onLine) {
      fail('Offline. Keep this tab open and retry after reconnecting.');
      return;
    }
    if (busy) return;
    const body = JSON.stringify(data);
    if (pending.current && pending.current.body !== body) {
      fail(
        'Check the register for the previous request before changing the bill. Retry the original bill to confirm its result.',
      );
      return;
    }
    pending.current ??= { body, key: crypto.randomUUID() };
    setBusy(true);
    fail('');
    try {
      const r = await apiClient.post<Entry>(base + '/entries', {
        ...data,
        key: pending.current.key,
      });
      pending.current = null;
      show(r.data);
      refresh((n) => n + 1);
      return true;
    } catch (err) {
      const status = (err as { response?: { status: number } }).response
        ?.status;
      if (status && status < 500) pending.current = null;
      fail(formatApiError(err, 'No confirmation. Retry the same bill.'));
      return false;
    } finally {
      setBusy(false);
    }
  }
  function navigate(k: string) {
    if (
      k !== view &&
      document.querySelector('.ticket .receiptLine') &&
      !window.confirm(
        view === 'sale'
          ? 'Leave this bill and discard the items? Hold items first to keep them.'
          : 'Discard the selected products?',
      )
    )
      return;
    setMode(k);
    toggle(false);
    fail('');
    window.history.replaceState(
      null,
      '',
      k === 'sale' ? '/shop' : '/shop?view=' + k,
    );
    window.scrollTo(0, 0);
  }
  if (!me)
    return (
      <div className="shop staffLogin">
        <div className="panel">
          <Brand />
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button onClick={() => logout()}>
                Sign out and switch account
              </button>{' '}
              <Link href="/">Store</Link>
            </>
          ) : (
            <p>Checking staff access…</p>
          )}
        </div>
      </div>
    );
  return (
    <div className={'shop terminal' + (menu ? ' menuOpen' : '')}>
      {menu && (
        <button
          aria-label="Close navigation"
          className="shade"
          onClick={() => toggle(false)}
        />
      )}
      <aside className="rail noPrint">
        <Brand />
        <nav aria-label="Shop navigation">
          {sections.map(([title, ...keys]) => {
            const allowed = keys.filter((k) => views.includes(k));
            return allowed.length ? (
              <div key={title}>
                <small>{title}</small>
                {allowed.map((k) => {
                  const Icon = icons[k];
                  return (
                    <button
                      key={k}
                      disabled={busy}
                      aria-current={view === k ? 'page' : undefined}
                      onClick={() => navigate(k)}
                    >
                      <Icon size={17} />
                      {labels[k]}
                    </button>
                  );
                })}
              </div>
            ) : null;
          })}
        </nav>
        <div className="identity">
          {me.role === 'owner' && (
            <Link href="/admin/dashboard">
              <LayoutDashboard size={17} />
              Admin console
            </Link>
          )}
          <strong>{me.role}</strong>
          <span title={me.email}>{me.email}</span>
          <button disabled={busy} onClick={() => logout()}>
            <LogOut size={17} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="desk">
        <header className="noPrint">
          <button
            className="menuBtn"
            aria-label="Open navigation"
            onClick={() => toggle(true)}
          >
            <Menu size={21} />
          </button>
          <h1>{labels[view]}</h1>
          <div className="row">
            <span className="connection">{online ? 'Online' : 'Offline'}</span>
            {actions.includes('open') && (
              <button
                disabled={busy}
                onClick={() => navigate(me.shift ? 'close' : 'open')}
              >
                <Wallet size={16} />
                {me.shift ? 'Drawer · ' + rs(me.shift.cash) : 'Drawer closed'}
              </button>
            )}
            <button
              aria-label="Refresh shop"
              onClick={() => refresh((n) => n + 1)}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </header>
        <div className="deskBody">
          {!online && (
            <p className="problem">
              Offline · Hold items here. Checkout requires a connection.
            </p>
          )}
          {error && (
            <p className="problem" role="alert">
              {error}
            </p>
          )}
          {me &&
            (view === 'history' || view === 'balances' ? (
              <Reports
                key={view}
                balances={view === 'balances'}
                rev={rev}
                show={show}
              />
            ) : (
              <Operation
                navigate={navigate}
                key={view}
                {...{ view, me, busy, rev, save }}
              />
            ))}
        </div>
      </div>
      {receipt && <Receipt entry={receipt} close={() => show(undefined)} />}
    </div>
  );
}
function Operation({
  navigate,
  view,
  me,
  rev,
  busy,
  save,
}: {
  navigate: (k: string) => void;
  view: string;
  me: Me;
  rev: number;
  busy: boolean;
  save: (data: Record<string, unknown>) => Promise<boolean | undefined>;
}) {
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [items, setItems] = useState<Item[]>([]),
    [count, setCount] = useState(0),
    [issue, setIssue] = useState('');
  const [cart, setCart] = useState<Line[]>([]),
    [discount, setDiscount] = useState('0'),
    [payments, setPayments] = useState<Record<string, string>>({}),
    [amount, setAmount] = useState('');
  const [tender, setTender] = useState('');
  const [channel, setChannel] = useState(''),
    [remove, setRemove] = useState(false),
    [cost, setCost] = useState(''),
    [markup, setMarkup] = useState('20'),
    [pos, setPos] = useState('');
  const storage = 'cc.drafts.' + me.email;
  const [held, setHeld] = useState<Line[][]>(() => {
    try {
      return view === 'sale'
        ? JSON.parse(sessionStorage.getItem(storage) || '[]')
        : [];
    } catch {
      return [];
    }
  });
  const select = ['configure', 'adjust'].includes(view),
    stock =
      view === 'bulk' ||
      select ||
      ['order', 'supplierReturn', 'purchase', 'quote', 'sale'].includes(view),
    financial = [
      'supplierReturn',
      'purchase',
      'sale',
      'expense',
      'return',
      'receive',
      'pay',
    ].includes(view);
  const selected = cart[0]?.item;
  const focus = useRef<HTMLInputElement>(null);
  const billForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (busy || document.querySelector('.shop [role=dialog]')) return;
      if (e.key === 'F2' && focus.current) {
        e.preventDefault();
        focus.current.select();
      }
      const fields: Record<string, string> = {
        F4: 'party',
        F6: 'discount',
        F9: 'Cash',
      };
      const el = billForm.current?.elements.namedItem(fields[e.key]);
      if (el instanceof HTMLInputElement) {
        e.preventDefault();
        const details = el.closest('details');
        if (details) details.open = true;
        el.focus();
        el.select();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [busy]);
  const [build, setBuild] = useState(false),
    [assembly, setAssembly] = useState(''),
    [invoice, setInvoice] = useState<Entry>(),
    [returnIds, selectReturns] = useState<string[]>([]);
  const total = stock
    ? cart.reduce(
        (a, l) =>
          a + Math.round((l.qty * l.price * (10000 - paisa(discount))) / 10000),
        build ? paisa(assembly) : 0,
      )
    : paisa(amount);
  const paid = methods.reduce((a, m) => a + paisa(payments[m] || ''), 0);

  function keep(rows: Line[][]) {
    try {
      sessionStorage.setItem(storage, JSON.stringify(rows));
      setHeld(rows);
    } catch {
      setIssue('Draft storage unavailable');
      return false;
    }
    return true;
  }
  function hold() {
    const snapshot = cart.map((l) => ({
      ...l,
      item: {
        id: l.item.id,
        name: l.item.name,
        price: l.item.price,
        category: l.item.category,
        codes: l.item.codes ? [] : undefined,
      } as Item,
    }));
    if (cart.length && keep([...held, snapshot])) {
      setCart([]);
      setBuild(false);
      setAssembly('');
      setPayments({});
      setDiscount('0');
    }
  }
  useEffect(() => {
    if (!stock) return;
    const controller = new AbortController();
    const load = () =>
      apiClient
        .get(base + '/stock', {
          params: {
            q: search,
            page,
            counter: ['sale', 'quote'].includes(view),
          },
          signal: controller.signal,
        })
        .then((r) => {
          setItems(r.data.items);
          setCount(r.data.total);
          setIssue('');
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setIssue('Could not refresh inventory');
        });
    const t = setTimeout(load, 200);
    const interval = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      controller.abort();
      clearTimeout(t);
      clearInterval(interval);
    };
  }, [rev, stock, page, search, view]);
  function patch(i: number, values: Partial<Line>) {
    setCart((old) => old.map((l, j) => (i === j ? { ...l, ...values } : l)));
  }
  function add(item: Item) {
    const scanned = item.codes?.includes(search.toUpperCase())
      ? search.toUpperCase()
      : '';
    const i = cart.findIndex((l) => l.item.id === item.id);
    if (view === 'bulk' && i >= 0) return;
    if (i >= 0 && !select) {
      if (scanned && split(cart[i].codes).includes(scanned)) {
        setIssue('Serial already selected');
        return;
      }
      patch(i, {
        qty: cart[i].qty + 1,
        codes: [cart[i].codes, scanned].filter(Boolean).join(' '),
      });
      return;
    }
    const line = {
      item,
      qty: 1,
      price: ['purchase', 'supplierReturn', 'order'].includes(view)
        ? (item.cost ?? 0)
        : item.price,
      codes: scanned,
    };
    setCart(select ? [line] : [...cart, line]);
    if (view !== 'bulk') setChannel(item.channel);
    setCost(String(inputPrice(item.cost)));
    setPos(String(inputPrice(item.posPrice)));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const val = (key: string) => String(data.get(key) || '').trim();
    const optional = (v: string) => (v ? paisa(v) : null);
    const payload = {
      kind: view,
      build,
      assembly: build ? paisa(assembly) : 0,
      returnIds,
      ...(view === 'bulk' ? { channel, floor: Number(val('floor')) } : {}),
      party: val('party'),
      phone: val('phone'),
      note: val('note'),
      source: val('source'),
      status: val('status'),
      ...(view === 'configure' && selected
        ? {
            channel,
            version: selected.version,
            sku: val('sku'),
            floor: Number(val('floor')),
            cost: optional(cost),
            posPrice: optional(pos),
            minPrice: optional(val('minPrice')),
            warranty: Number(val('warranty')),
            serialized: val('serialized') === 'on',
            codes: split(val('initial')),
          }
        : {}),
      lines: cart.map((l) => ({
        id: l.item.id,
        version: l.item.version,
        qty: l.qty,
        price: l.price,
        codes: split(l.codes),
      })),
      discount: paisa(discount),
      amount: total,
      tradeIn: val('tradeIn') === 'on',
      dueDate: val('dueDate') || undefined,
      remove,
      damaged: val('damaged') === 'on',
      payments: methods
        .filter((m) => paisa(payments[m] || '') > 0)
        .map((method) => ({ method, amount: paisa(payments[method]) })),
    };
    if (await save(payload)) {
      form.reset();
      setAmount('');
      setCart([]);
      setPayments({});
      setDiscount('0');
      setRemove(false);
      setTender('');
      setBuild(false);
      setAssembly('');
      setInvoice(undefined);
      selectReturns([]);
    }
  }
  return (
    <div className={stock ? 'split' : ''}>
      {stock && (
        <section>
          <div className="row search">
            <Search size={18} />
            <input
              aria-label="Search products"
              ref={focus}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onKeyDown={async (e) => {
                if (e.key !== 'Enter' || !search.trim() || busy) return;
                e.preventDefault();
                const input = e.currentTarget;
                try {
                  const { data } = await apiClient.get<{
                    items: Item[];
                    total: number;
                  }>(base + '/stock', {
                    params: {
                      q: search,
                      counter: ['sale', 'quote'].includes(view),
                    },
                  });
                  if (input.value !== search) return;
                  const match =
                    data.items.find(
                      (x) =>
                        x.sku === search.toUpperCase() ||
                        x.codes?.includes(search.toUpperCase()),
                    ) ?? (data.total === 1 ? data.items[0] : undefined);
                  if (
                    match &&
                    (!['sale', 'quote'].includes(view) || match.pos > 0)
                  ) {
                    add(match);
                    setSearch('');
                    setPage(1);
                  } else
                    setIssue('Select an available product from the results.');
                } catch {
                  setIssue('Could not verify barcode');
                }
              }}
              placeholder="Search name, SKU or barcode"
            />
            <kbd>F2</kbd>
          </div>
          <div className="row spread">
            <h3>
              Products <small>{count}</small>
            </h3>
            {me.role === 'owner' && (
              <Link href="/admin/products">+ Add product</Link>
            )}
          </div>
          {issue && <p className="problem">{issue}</p>}
          <div className="tiles catalog">
            {items.map((p) => (
              <button
                className="tile"
                key={p.id}
                disabled={busy || (['sale', 'quote'].includes(view) && !p.pos)}
                onClick={() => add(p)}
              >
                <div className="thumb">
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.image}
                      alt=""
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                  ) : (
                    <Package size={36} strokeWidth={1.4} />
                  )}
                  <em className={!p.pos ? 'empty' : ''}>
                    {p.pos ? p.pos + ' available' : 'Sold out'}
                  </em>
                </div>
                <small>
                  {p.category} {p.sku}
                </small>
                <b>{p.name}</b>
                <div className="tilePrice">
                  {rs(p.price)}
                  <Plus size={19} />
                </div>
                {p.channel && !['sale', 'quote'].includes(view) && (
                  <>
                    <span>
                      {p.channel} · {p.online} web · {p.reserved} held
                    </span>
                    <span>
                      {p.stock} free · {p.damaged} damaged{' '}
                      {!p.active ? '· Inactive' : p.low ? '· Low stock' : ''}
                    </span>
                  </>
                )}
                {!['sale', 'quote'].includes(view) && p.value != null && (
                  <span>Free stock cost {rs(p.value)}</span>
                )}
              </button>
            ))}
          </div>
          {!items.length && (
            <div className="placeholder">
              <Boxes />
              <b>{search ? 'No matches' : 'No counter products'}</b>
              {search ? (
                <button
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                >
                  Clear search
                </button>
              ) : me.role === 'owner' ? (
                <button onClick={() => navigate('configure')}>
                  Set product channels
                </button>
              ) : (
                <span>Ask your manager to enable POS stock.</span>
              )}
            </div>
          )}
          {count > 24 && (
            <Pager page={page} set={setPage} max={pages(count, 24)} />
          )}
        </section>
      )}
      <form
        onInvalid={(e) => {
          const details = (e.target as HTMLElement).closest('details');
          if (details) details.open = true;
        }}
        ref={billForm}
        className={stock ? 'panel ticket' : 'panel standalone'}
        onSubmit={submit}
      >
        <fieldset disabled={busy}>
          <h3 className="row">
            <ShoppingCart size={19} />
            {view === 'sale' ? 'Current bill' : labels[view]}
          </h3>
          {view === 'sale' && (
            <div className="row">
              <button type="button" onClick={hold} disabled={!cart.length}>
                Hold items
              </button>
              {held.map((h, i) => (
                <button
                  key={i}
                  disabled={!!cart.length}
                  type="button"
                  onClick={() => {
                    if (keep(held.filter((_, j) => i !== j))) setCart(h);
                  }}
                >
                  Resume #{i + 1}
                </button>
              ))}
            </div>
          )}
          {!stock && issue && <p role="alert">{issue}</p>}
          {stock && !cart.length && (
            <div className="placeholder">
              <ShoppingCart size={30} />
              <b>Select a product</b>
              <span>Tap a card or scan a barcode to begin.</span>
            </div>
          )}
          {cart.map((l, i) => (
            <div className="receiptLine" key={l.item.id}>
              <div className="row spread">
                <b>{l.item.name}</b>
                <button
                  type="button"
                  onClick={() => setCart(cart.filter((_, j) => i !== j))}
                >
                  Remove
                </button>
              </div>
              {!['bulk', 'configure'].includes(view) && (
                <div className="row">
                  <label>
                    Qty
                    <div className="qty">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={l.qty <= 1}
                        onClick={() => patch(i, { qty: l.qty - 1 })}
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        min="1"
                        max="1000"
                        required
                        value={l.qty || ''}
                        onChange={(e) =>
                          patch(i, { qty: Number(e.target.value) })
                        }
                      />
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={l.qty >= 1000}
                        onClick={() => patch(i, { qty: l.qty + 1 })}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </label>
                  {!select && (
                    <label>
                      Unit PKR
                      <input
                        required
                        type="number"
                        min="0"
                        step=".01"
                        readOnly={me.role === 'cashier'}
                        value={l.price / 100}
                        onChange={(e) =>
                          patch(i, { price: paisa(e.target.value) })
                        }
                      />
                    </label>
                  )}
                </div>
              )}
              {l.item.codes &&
                !['bulk', 'configure', 'order', 'quote'].includes(view) && (
                  <label>
                    Serial numbers, separated by spaces
                    <input
                      required
                      value={l.codes}
                      onChange={(e) => patch(i, { codes: e.target.value })}
                    />
                    <small>{l.item.codes.join(' · ')}</small>
                  </label>
                )}
            </div>
          ))}

          {view === 'bulk' && (
            <>
              <label>
                Apply to {cart.length} selected products
                <select
                  required
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                >
                  <option value="">Choose channel</option>
                  <option value="online">Online only</option>
                  <option value="pos">POS only</option>
                  <option value="shared">Shared</option>
                  <option value="allocated">Allocated</option>
                </select>
              </label>
              {['shared', 'allocated'].includes(channel) && (
                <label>
                  {channel === 'shared' ? 'Safety stock' : 'POS allocation'} per
                  product
                  <input
                    name="floor"
                    type="number"
                    min="0"
                    defaultValue="0"
                    required
                  />
                </label>
              )}
              <p>Replaces existing allocations. Record the reason below.</p>
            </>
          )}
          <details className="billOptions" open={view !== 'sale'}>
            <summary>
              {['sale', 'quote'].includes(view)
                ? 'Customer, discount & build'
                : 'Details & notes'}
            </summary>
            {['sale', 'quote'].includes(view) && (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={build}
                    onChange={(e) => setBuild(e.target.checked)}
                  />{' '}
                  Assemble as one custom PC
                </label>
                {build && (
                  <label>
                    Assembly fee · enter PC name in notes
                    <input
                      type="number"
                      step=".01"
                      min="0"
                      value={assembly}
                      onChange={(e) => setAssembly(e.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            {view === 'configure' && selected && (
              <div key={selected.id}>
                <label>
                  Sales channels
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                  >
                    <option value="online">Online only</option>
                    <option value="pos">POS only</option>
                    <option value="shared">Both · shared</option>
                    <option value="allocated">Both · allocated</option>
                  </select>
                </label>
                {['allocated', 'shared'].includes(channel) && (
                  <label key={channel}>
                    {channel === 'shared'
                      ? 'Online safety stock'
                      : 'Remaining POS allocation'}
                    <input
                      name="floor"
                      type="number"
                      min="0"
                      max={channel === 'allocated' ? selected.stock : undefined}
                      required
                      defaultValue={
                        selected.channel === channel ? selected.floor : 0
                      }
                    />
                  </label>
                )}
                <label>
                  SKU or barcode
                  <input name="sku" defaultValue={selected.sku} />
                </label>
                <div className="row">
                  <label>
                    Unit cost (PKR)
                    <input
                      type="number"
                      step=".01"
                      min="0"
                      value={cost}
                      readOnly={!!selected.codes}
                      onChange={(e) => setCost(e.target.value)}
                    />
                  </label>
                  <label>
                    Markup %
                    <input
                      type="number"
                      step=".01"
                      value={markup}
                      onChange={(e) => setMarkup(e.target.value)}
                    />
                  </label>
                </div>
                {cost && (
                  <button
                    type="button"
                    onClick={() =>
                      setPos(
                        String(
                          Math.round(Number(cost) * (100 + Number(markup))) /
                            100,
                        ),
                      )
                    }
                  >
                    Apply suggested{' '}
                    {rs(Math.round(Number(cost) * (100 + Number(markup))))}
                  </button>
                )}
                <label>
                  POS price · blank follows web price {rs(selected.webPrice)}
                  <input
                    type="number"
                    step=".01"
                    min="0"
                    value={pos}
                    onChange={(e) => setPos(e.target.value)}
                  />
                </label>
                {cost && (
                  <p>
                    Unit profit{' '}
                    {rs((pos ? paisa(pos) : selected.webPrice) - paisa(cost))}
                  </p>
                )}
                <label>
                  Minimum POS price
                  <input
                    type="number"
                    step=".01"
                    min="0"
                    name="minPrice"
                    defaultValue={inputPrice(selected.minPrice)}
                  />
                </label>
                <label>
                  Warranty days
                  <input
                    type="number"
                    name="warranty"
                    min="0"
                    defaultValue={selected.warranty || 0}
                  />
                </label>
                {!selected.codes ? (
                  <>
                    <label>
                      <input type="checkbox" name="serialized" /> Enable
                      permanent serial tracking
                    </label>
                    <textarea
                      name="initial"
                      placeholder="One serial per free unit"
                    />
                  </>
                ) : (
                  <p>Serial tracking enabled · {selected.codes.join(', ')}</p>
                )}
              </div>
            )}
            {view === 'adjust' && (
              <label>
                <input
                  type="checkbox"
                  checked={remove}
                  onChange={(e) => setRemove(e.target.checked)}
                />{' '}
                Deduct instead of adding
              </label>
            )}
            {['sale', 'quote'].includes(view) && (
              <label>
                Bill discount %
                <input
                  type="number"
                  min="0"
                  max={me.role === 'cashier' ? 5 : 95}
                  step=".01"
                  name="discount"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </label>
            )}
            {[
              'sale',
              'quote',
              'order',
              'supplierReturn',
              'purchase',
              'pay',
              'receive',
              'repair',
              'warranty',
            ].includes(view) && (
              <div className="row">
                <label>
                  {['pay', 'order', 'supplierReturn', 'purchase'].includes(view)
                    ? 'Supplier'
                    : 'Customer'}
                  <input
                    name="party"
                    placeholder={view === 'sale' ? 'Walk-in' : 'Name'}
                  />
                </label>
                <label>
                  Phone
                  <input type="tel" name="phone" placeholder="03001234567" />
                </label>
              </div>
            )}
            {[
              'sale',
              'supplierReturn',
              'purchase',
              'return',
              'warranty',
              'update',
            ].includes(view) && (
              <label>
                {view === 'return'
                  ? 'Original POS invoice · enter full reference'
                  : 'Related invoice, quote or ticket'}
                <input
                  name="source"
                  onChange={(e) => {
                    if (view === 'return') {
                      setInvoice(undefined);
                      selectReturns([]);
                      setAmount('');
                      setPayments({});
                      const ref = e.target.value.trim();
                      const target = e.target;
                      if (ref.length > 8)
                        apiClient
                          .get<Result>(base + '/entries', {
                            params: { kind: 'sale', q: ref },
                          })
                          .then((r) => {
                            if (target.value.trim() !== ref) return;
                            const found = r.data.items.find(
                              (x) => x.ref === ref && x.channel === 'pos',
                            );
                            if (found) {
                              setInvoice(found);
                              setAmount(String(found.total / 100));
                            }
                          })
                          .catch(() => setIssue('Invoice lookup failed'));
                    }
                  }}
                  required={['return', 'update'].includes(view)}
                />
              </label>
            )}
            {invoice && (
              <>
                <p>
                  Refund all remaining lines or choose whole lines. Adjust the
                  amount after earlier refunds.
                </p>
                {!invoice.details?.build &&
                  invoice.lines.map((l) => (
                    <label key={l.id}>
                      <input
                        type="checkbox"
                        checked={returnIds.includes(l.id)}
                        onChange={(e) => {
                          const ids = e.target.checked
                            ? [...returnIds, l.id]
                            : returnIds.filter((id) => id !== l.id);
                          selectReturns(ids);
                          setPayments({});
                          setAmount(
                            String(
                              (ids.length
                                ? invoice.lines
                                    .filter((x) => ids.includes(x.id))
                                    .reduce((a, x) => a + x.total, 0)
                                : invoice.total) / 100,
                            ),
                          );
                        }}
                      />{' '}
                      {l.name} × {l.qty} · {rs(l.total)}
                    </label>
                  ))}
              </>
            )}
            {view === 'purchase' && (
              <label>
                <input name="tradeIn" type="checkbox" /> Used device intake ·
                record condition and related sale in notes
              </label>
            )}
            {view === 'supplierReturn' && (
              <p>
                Use the PURCHASE reference, matching supplier phone and original
                unit costs. Record the reimbursement received.
              </p>
            )}
            {['purchase', 'sale'].includes(view) && total > paid && (
              <label>
                Due date
                <input name="dueDate" type="date" />
              </label>
            )}
            {view === 'update' && (
              <label>
                Ticket status
                <select name="status">
                  {[
                    'Inspection',
                    'Approval',
                    'Under repair',
                    'Testing',
                    'Ready',
                    'Delivered',
                    'Closed',
                  ].map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            )}
            {view === 'return' && (
              <label>
                <input type="checkbox" name="damaged" /> Damaged · keep out of
                available stock
              </label>
            )}
            <label>
              {view === 'expense'
                ? 'Expense category and details'
                : 'Notes / reason'}
              <textarea
                name="note"
                maxLength={800}
                required={[
                  'expense',
                  'adjust',
                  'return',
                  'repair',
                  'warranty',
                  'update',
                ].includes(view)}
              />
            </label>
          </details>
          {!stock && (financial || view === 'open' || view === 'close') && (
            <label>
              {view === 'close' ? 'Counted cash' : 'Amount'} (PKR)
              <input
                type="number"
                min="0"
                step=".01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          {(financial || view === 'order' || view === 'quote') && (
            <div className="row spread due">
              <b>Total</b>
              <h2>{rs(total)}</h2>
            </div>
          )}
          {financial && (
            <>
              <details open={view !== 'sale'} className="billOptions">
                <summary>Split payment & other methods</summary>
                <div className="money">
                  {methods.map((m) => (
                    <label key={m}>
                      {m}
                      <input
                        type="number"
                        min="0"
                        step=".01"
                        placeholder="0"
                        name={m}
                        value={payments[m] || ''}
                        onChange={(e) =>
                          setPayments({ ...payments, [m]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                </div>
              </details>
              <div className="row">
                {['Cash', 'Bank', 'Card'].map((method) => (
                  <button
                    key={method}
                    type="button"
                    disabled={!total}
                    aria-pressed={
                      total > 0 &&
                      paid === total &&
                      paisa(payments[method] || '') === total
                    }
                    onClick={() => {
                      setTender('');
                      setPayments({ [method]: String(total / 100) });
                    }}
                  >
                    All {method.toLowerCase()}
                  </button>
                ))}
              </div>
              <p>
                {view === 'sale' && paisa(payments.Cash || '') > 0 && (
                  <>
                    <span>Cash tendered </span>
                    <input
                      aria-label="Cash tendered"
                      type="number"
                      step=".01"
                      min={payments.Cash}
                      value={tender}
                      onChange={(e) => setTender(e.target.value)}
                    />
                    {tender && (
                      <span>
                        Change {rs(paisa(tender) - paisa(payments.Cash))} ·{' '}
                      </span>
                    )}
                  </>
                )}
                {paid > total ? 'Overpayment' : 'Remaining'}{' '}
                <b>{rs(Math.abs(total - paid))}</b>
              </p>
            </>
          )}
          {!busy && stock && cart.length > 0 && (
            <small>Prices and stock are checked at confirmation.</small>
          )}
          <button
            className="primary submit"
            disabled={
              busy ||
              (stock && !cart.length) ||
              (financial &&
                (paid > total ||
                  (!['sale', 'purchase'].includes(view) && paid !== total)))
            }
          >
            {busy
              ? 'Saving…'
              : view === 'sale'
                ? 'Complete sale'
                : view === 'configure'
                  ? 'Save settings'
                  : 'Confirm ' + labels[view].toLowerCase()}{' '}
            <ArrowRight size={16} />
          </button>
        </fieldset>
      </form>
    </div>
  );
}
type StatementData = {
  account: string;
  balance: number;
  overdue: number;
  rows: {
    ref: string;
    party: string;
    at: string;
    kind: string;
    total: number;
    paid: number;
    balance: number;
    open: number;
    dueDate?: string;
  }[];
};
function Statement({
  data,
  close,
}: {
  data: StatementData;
  close: () => void;
}) {
  return (
    <div className="panel scroll">
      <div className="row spread">
        <h2>
          {data.rows.at(-1)?.party} · {data.account}
        </h2>
        <button onClick={close}>Back to Khata</button>
        <button onClick={() => window.print()}>Print / PDF</button>
      </div>
      <p>
        Outstanding {rs(data.balance)} · Overdue {rs(data.overdue)}
      </p>
      <small>
        Collections apply to the oldest outstanding bill first. Paid includes
        payments at checkout.
      </small>
      <table>
        <thead>
          <tr>
            {[
              'Date',
              'Reference',
              'Kind',
              'Invoice',
              'Paid',
              'Running balance',
              'Due date',
              'Still open',
            ].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.ref}>
              <td>{stamp(r.at)}</td>
              <td>{r.ref}</td>
              <td>{r.kind}</td>
              <td>{['pay', 'receive'].includes(r.kind) ? '—' : rs(r.total)}</td>
              <td>{rs(r.paid)}</td>
              <td>{rs(r.balance)}</td>
              <td>{r.dueDate || '—'}</td>
              <td>{rs(r.open)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Reports({
  balances,
  rev,
  show,
}: {
  balances: boolean;
  rev: number;
  show: (entry: Entry) => void;
}) {
  const [page, setPage] = useState(1),
    [filters, set] = useState<Record<string, string>>({}),
    [data, update] = useState<Result>(),
    [accounts, accountsSet] = useState<Balance[]>([]),
    [err, fail] = useState('');
  const change = (patch: Record<string, string>) => {
    update(undefined);
    accountsSet([]);
    set({ ...filters, ...patch });
    setPage(1);
  };
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v),
      );
      apiClient
        .get(base + (balances ? '/balances' : '/entries'), {
          params: { ...params, page },
          signal: ctrl.signal,
        })
        .then((r) => {
          fail('');
          update(r.data);
          if (balances) accountsSet(r.data.items);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) fail('Unable to load report');
        });
    }, 220);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [page, filters, balances, rev]);
  const [statement, setStatement] = useState<StatementData>();
  if (statement)
    return <Statement data={statement} close={() => setStatement(undefined)} />;
  const t = data?.totals;
  const rows = data?.items || [];
  async function excel() {
    try {
      const params = {
        ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
        export: 'excel',
      };
      const r = await apiClient.get(
        base + (balances ? '/balances' : '/entries'),
        { params, responseType: 'blob' },
      );
      const url = URL.createObjectURL(r.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'computer-channel.xml';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      fail('Spreadsheet export failed');
    }
  }
  function csv() {
    const values = balances
      ? [
          ['Account', 'Name', 'PKR'],
          ...accounts.map((a) => [a.key, a.party, a.balance / 100]),
        ]
      : [
          [
            'Date',
            'Reference',
            'Type',
            'Channel',
            'Party',
            'Amount PKR',
            'Paid PKR',
            'Due PKR',
          ],
          ...rows.map((e) => [
            stamp(e.at),
            e.ref,
            e.kind,
            e.channel,
            e.party,
            inputPrice(e.total),
            inputPrice(e.paid),
            inputPrice(e.due),
          ]),
        ];
    const text = values
      .map((row) =>
        row
          .map((v) => {
            let s = String(v ?? '');
            if (typeof v === 'string' && /^[\s=+@-]/.test(s)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(','),
      )
      .join('\r\n');
    const url = URL.createObjectURL(
      new Blob(['\ufeff' + text], { type: 'text/csv' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shop-page-' + page + '.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section>
      <div className="panel">
        <div className="row">
          <label>
            Search
            <input
              placeholder="Invoice, product, phone or serial"
              value={filters.q || ''}
              onChange={(e) => change({ q: e.target.value })}
            />
          </label>
          {!balances && (
            <>
              <label>
                Employee email
                <input
                  onChange={(e) => change({ actor: e.target.value })}
                  value={filters.actor || ''}
                />
              </label>
              <label>
                Category
                <input
                  onChange={(e) => change({ category: e.target.value })}
                  value={filters.category || ''}
                />
              </label>
              {['from', 'to'].map((k) => (
                <label key={k}>
                  {k === 'from' ? 'From' : 'Through'}
                  <input
                    type="date"
                    value={filters[k] || ''}
                    onChange={(e) => change({ [k]: e.target.value })}
                  />
                </label>
              ))}
              {Object.entries({
                kind: [
                  ...Object.keys(labels).filter(
                    (k) => !['history', 'balances'].includes(k),
                  ),
                  'reserve',
                  'shipped',
                  'cancelled',
                ],
                channel: ['pos', 'online'],
                method: methods,
              }).map(([k, list]) => (
                <label key={k}>
                  {k}
                  <select
                    value={filters[k] || ''}
                    onChange={(e) => change({ [k]: e.target.value })}
                  >
                    <option value="">All</option>
                    {list.map((v) => (
                      <option value={v} key={v}>
                        {v === 'sale' ? 'Sales' : labels[v] || v}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </>
          )}
        </div>
        <div className="row noPrint">
          {!balances &&
            ['Today', 'Last 7 days', 'This month', 'This year'].map((s, i) => (
              <button
                key={s}
                onClick={() => {
                  const today = date(new Date());
                  change({
                    from: [
                      today,
                      date(new Date(Date.now() - 6 * 86400000)),
                      today.slice(0, 8) + '01',
                      today.slice(0, 4) + '-01-01',
                    ][i],
                    to: today,
                  });
                }}
              >
                {s}
              </button>
            ))}
          <button
            onClick={() => {
              set({});
              setPage(1);
            }}
          >
            Reset
          </button>
          {(balances || data?.totals) && (
            <button onClick={excel}>
              <Download size={14} />
              Excel XML · all results
            </button>
          )}
          <button onClick={csv}>
            <Download size={14} />
            Page CSV
          </button>
          <button onClick={() => window.print()}>
            <Printer size={14} />
            Print / PDF
          </button>
        </div>
      </div>
      {err && <p role="alert">{err}</p>}
      {t && (
        <>
          <div className="tiles">
            {Object.entries({
              'Net sales': rs(t.revenue || 0),
              'Units sold': t.units || 0,
              'Cash movement': rs(t.cash || 0),
              Purchases: rs(t.purchases || 0),
              Expenses: rs(t.expenses || 0),
              'Gross profit': t.unknown
                ? 'Missing costs'
                : rs((t.revenue || 0) - (t.cost || 0)),
              'Operating profit': t.unknown
                ? 'Missing costs'
                : rs((t.revenue || 0) - (t.cost || 0) - (t.expenses || 0)),
            }).map(([k, v]) => (
              <div key={k} className="panel">
                <small>{k}</small>
                <h3>{v}</h3>
              </div>
            ))}
          </div>
          <small>
            Filtered journal entries · PKT · product search includes entire
            matching bills
          </small>
          {!!data?.days?.length && (
            <div className="panel">
              <h3>Daily net sales</h3>
              <div className="spark">
                {data.days
                  .slice()
                  .reverse()
                  .map((d) => (
                    <div
                      key={d._id}
                      className="bar"
                      title={d._id + ' · ' + rs(d.sales)}
                    >
                      <span
                        style={{
                          height: Math.max(
                            2,
                            (Math.abs(d.sales) /
                              Math.max(
                                1,
                                ...data.days!.map((x) => Math.abs(x.sales)),
                              )) *
                              110,
                          ),
                          background: d.sales < 0 ? '#ba4545' : '#225bcb',
                        }}
                      />
                      <small>{d._id.slice(5)}</small>
                    </div>
                  ))}
              </div>
            </div>
          )}
          <div className="tiles">
            {Object.entries(data?.groups || {}).map(([k, group]) => (
              <div className="panel" key={k}>
                <h3>{k}</h3>
                {group.map((row) => (
                  <div className="row spread" key={row._id || 'other'}>
                    <b>
                      {row._id || 'Other'} · {row.qty}
                    </b>{' '}
                    {rs(row.sales)}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {data?.products?.length ? (
            <details className="panel">
              <summary>Top products & daily net sales</summary>
              {data.products.map((p) => (
                <p key={p._id}>
                  {p.name} · {p.qty} units · {rs(p.revenue)}
                </p>
              ))}
              {data.days?.map((d) => (
                <p key={d._id}>
                  {d._id} · {rs(d.sales)}
                </p>
              ))}
            </details>
          ) : null}
        </>
      )}
      <div className="panel scroll">
        <table>
          <thead>
            <tr>
              {(balances
                ? ['Account', 'Name', 'Due']
                : [
                    'Reference',
                    'Date',
                    'Type',
                    'Channel',
                    'Customer / supplier',
                    'Total',
                    'Detail',
                  ]
              ).map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {balances
              ? accounts.map((a) => (
                  <tr key={a.key}>
                    <td>
                      <button
                        onClick={() =>
                          apiClient
                            .get(base + '/statement', {
                              params: { account: a.key },
                            })
                            .then((r) => setStatement(r.data))
                            .catch(() => fail('Statement unavailable'))
                        }
                      >
                        {a.key}
                      </button>
                    </td>
                    <td>{a.party}</td>
                    <td>{rs(a.balance)}</td>
                  </tr>
                ))
              : rows.map((e) => (
                  <tr key={e.ref}>
                    <td>{e.ref}</td>
                    <td>{stamp(e.at)}</td>
                    <td>{e.kind}</td>
                    <td>{e.channel}</td>
                    <td>{e.party || '—'}</td>
                    <td>{rs(e.total)}</td>
                    <td>
                      <button onClick={() => show(e)}>View</button>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
        {!data?.total && <p>No entries for these filters.</p>}
      </div>
      <Pager page={page} max={pages(data?.total || 0, 50)} set={setPage} />
    </section>
  );
}
