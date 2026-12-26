'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { UserPlus, Users, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import '@/components/shop/shop.css';
const roles = ['cashier', 'manager', 'inventory', 'technician', 'accountant'];
type Staff = { _id: string; name: string; email: string; shopRole?: string };
const base = '/admin/shop';
function Role({ current }: { current?: string }) {
  return (
    <select
      aria-label="Shop role"
      name="shopRole"
      defaultValue={current || 'cashier'}
      required
    >
      {!current && <option value="">Select role</option>}
      {roles.map((r) => (
        <option key={r} value={r}>
          {r}
        </option>
      ))}
      {current && <option value="none">Revoke access</option>}
    </select>
  );
}
export default function StaffPage() {
  const [q, search] = useState(''),
    [rows, set] = useState<Staff[]>([]),
    [rev, reload] = useState(0),
    [busy, lock] = useState(false),
    [status, say] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      apiClient
        .get(base + '/staff', {
          params: { q: q.trim() },
          signal: controller.signal,
        })
        .then((r) => set(r.data))
        .catch(() => {
          if (!controller.signal.aborted) say('Unable to load accounts.');
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, rev]);
  async function save(e: FormEvent<HTMLFormElement>, person?: Staff) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    if (busy) return;
    if (
      person &&
      !window.confirm(
        'Change access for ' + person.email + ' to ' + data.shopRole + '?',
      )
    )
      return;
    lock(true);
    say('');
    try {
      if (person)
        await apiClient.post(base + '/entries', {
          kind: 'staff',
          key: crypto.randomUUID(),
          userId: person._id,
          role: data.shopRole,
        });
      else await apiClient.post(base + '/staff', data);
      form.reset();
      search('');
      reload((n) => n + 1);
      say(
        person
          ? 'Access updated for ' + person.email
          : 'Login created for ' +
              data.email +
              '. Share the password privately.',
      );
    } catch (err) {
      say(formatApiError(err, 'Could not save access.'));
    } finally {
      lock(false);
    }
  }
  return (
    <div className="shop team">
      <div className="row spread">
        <h1>POS staff</h1>
        <Link href="/shop">
          Open counter <ArrowUpRight size={16} />
        </Link>
      </div>
      <p>
        Give each employee their own login at <strong>/shop</strong>. These
        roles do not grant admin access.
      </p>
      {status && (
        <p className="panel" role="status">
          {status}
        </p>
      )}
      <div className="teamGrid">
        <form className="panel" onSubmit={(e) => save(e)}>
          <h3 className="row">
            <UserPlus size={20} /> Create login
          </h3>
          <label>
            Full name
            <input name="name" required minLength={2} maxLength={60} />
          </label>
          <label>
            Email
            <input name="email" type="email" autoComplete="off" required />
          </label>
          <label>
            Phone
            <input name="phone" type="tel" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <p>
            Use 8+ characters with upper and lowercase letters and a number.
          </p>
          <label>
            Shop role
            <Role />
          </label>
          <button disabled={busy} className="primary submit">
            Create staff account
          </button>
        </form>
        <section className="panel">
          <h3 className="row">
            <Users size={20} /> Manage access
          </h3>
          <label>
            Search by email to assign an existing account
            <input
              type="search"
              placeholder="Showing assigned staff"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                set([]);
              }}
            />
          </label>
          {!rows.length && <p>No accounts to display.</p>}
          {rows.map((person) => (
            <form
              className="receiptLine"
              key={person._id + person.shopRole}
              onSubmit={(e) => save(e, person)}
            >
              <b>{person.name}</b> · {person.email}
              <div className="row">
                <Role current={person.shopRole} />
                <button disabled={busy}>Save</button>
              </div>
            </form>
          ))}
          {rows.length === 25 && (
            <p>Showing 25 accounts. Search by email to narrow the list.</p>
          )}
        </section>
      </div>
    </div>
  );
}
