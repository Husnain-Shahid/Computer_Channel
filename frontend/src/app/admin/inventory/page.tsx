'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { LowStockAlert, Product } from '@/types';

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [customStock, setCustomStock] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadInventory = async () => {
    try {
      const [pRes, nRes] = await Promise.all([
        apiClient.get<{ products: Product[] }>('/admin/products'),
        apiClient.get<{ lowStockAlerts: LowStockAlert[] }>('/admin/notifications'),
      ]);
      setProducts(pRes.data.products || []);
      setAlerts(nRes.data.lowStockAlerts || []);
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  const handleAdjust = async (
    product: Product,
    payload: { delta?: number; stock?: number; reason: string }
  ) => {
    setErr('');
    setMsg('');
    try {
      await apiClient.put(`/admin/products/${product._id}/stock`, payload);
      setMsg(`Updated stock for ${product.name}.`);
      await loadInventory();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory &amp; Low-Stock Alerts</h1>
        <p className="mt-1 text-sm text-slate-500">
          Monitor live stock levels and record audited stock adjustments.
        </p>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      {alerts.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4 text-[#F45E0C]" />
            Unresolved Low-Stock Alerts ({alerts.length})
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {alerts.map((a) => (
              <span
                key={a._id}
                className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium text-amber-900"
              >
                {a.productName} — <strong>{a.remainingQty} remaining</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <th className="py-2.5">Product</th>
              <th className="py-2.5">Stock Status</th>
              <th className="py-2.5">Threshold</th>
              <th className="py-2.5">Quick Adjust</th>
              <th className="py-2.5">Set Exact Stock</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const threshold = p.lowStockThreshold ?? 5;
              const statusLabel =
                p.stock === 0 ? 'Out of Stock' : p.stock <= threshold ? 'Low Stock' : 'In Stock';
              const badgeCls =
                p.stock === 0
                  ? 'bg-red-100 text-red-700'
                  : p.stock <= threshold
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-700';

              return (
                <tr key={p._id} className="border-b border-slate-100">
                  <td className="py-3">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">{p.category}</div>
                  </td>
                  <td className="py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeCls}`}>
                      {p.stock} — {statusLabel}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600">{threshold}</td>
                  <td className="py-3">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAdjust(p, { delta: 5, reason: 'Restock +5' })}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => handleAdjust(p, { delta: -1, reason: 'Manual deduction -1' })}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        -1
                      </button>
                    </div>
                  </td>
                  <td className="py-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        placeholder={String(p.stock)}
                        value={customStock[p._id] ?? ''}
                        onChange={(e) =>
                          setCustomStock((prev) => ({ ...prev, [p._id]: e.target.value }))
                        }
                        className="w-20 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Reason (e.g. Audit)"
                        value={reasons[p._id] ?? ''}
                        onChange={(e) =>
                          setReasons((prev) => ({ ...prev, [p._id]: e.target.value }))
                        }
                        className="w-36 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = Number(customStock[p._id]);
                          if (Number.isNaN(val) || customStock[p._id] === undefined || customStock[p._id] === '') {
                            setErr('Enter a valid stock number.');
                            return;
                          }
                          handleAdjust(p, {
                            stock: val,
                            reason: (reasons[p._id] || 'Manual stock update').trim(),
                          });
                        }}
                        className="rounded-lg bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        Set
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
