'use client';

import { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import { PrintableInvoiceModal } from '@/components/invoice/PrintableInvoiceModal';
import type { Invoice, Order, OrderStatus } from '@/types';

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  Pending: 'Confirmed',
  Confirmed: 'Processing',
  Processing: 'Shipped',
  Shipped: 'Delivered',
};

const STATUS_BADGE: Record<OrderStatus, string> = {
  Pending: 'bg-amber-100 text-amber-800',
  Confirmed: 'bg-blue-100 text-blue-800',
  Processing: 'bg-indigo-100 text-indigo-800',
  Shipped: 'bg-purple-100 text-purple-800',
  Delivered: 'bg-emerald-100 text-emerald-700',
  Cancelled: 'bg-red-100 text-red-700',
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadOrders = async (status = statusFilter) => {
    try {
      const res = await apiClient.get<{ orders: Order[] }>('/admin/orders', {
        params: status ? { status } : undefined,
      });
      setOrders(res.data.orders || []);
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  useEffect(() => {
    loadOrders(statusFilter);
  }, [statusFilter]);

  const handleAdvanceStatus = async (order: Order) => {
    const next = NEXT_STATUS[order.status];
    if (!next) return;
    setErr('');
    setMsg('');
    try {
      await apiClient.put(`/admin/orders/${order._id}/status`, { status: next });
      setMsg(`Order ${order.orderNumber} updated to ${next}.`);
      await loadOrders();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  const handleCancelOrder = async (order: Order) => {
    setErr('');
    setMsg('');
    try {
      await apiClient.put(`/orders/${order._id}/cancel`, {
        reason: 'Cancelled by administrator',
      });
      setMsg(`Order ${order.orderNumber} cancelled and stock restored.`);
      await loadOrders();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  const handleGenerateInvoice = async (orderId: string) => {
    setErr('');
    setMsg('');
    try {
      const res = await apiClient.post<{ invoice: Invoice }>(`/admin/invoices/${orderId}`);
      setInvoice(res.data.invoice);
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Orders &amp; Invoices</h1>
          <p className="mt-1 text-sm text-slate-500">
            Progress orders through Confirmed → Processing → Shipped → Delivered and issue formal invoices.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700"
        >
          <option value="">All Statuses</option>
          {['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm overflow-x-auto">
        {orders.length === 0 ? (
          <p className="text-sm text-slate-500">No orders match this filter.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5">Order #</th>
                <th className="py-2.5">Customer</th>
                <th className="py-2.5">Items</th>
                <th className="py-2.5">Total</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const next = NEXT_STATUS[order.status];
                const userObj = typeof order.user === 'object' ? order.user : null;

                return (
                  <tr key={order._id} className="border-b border-slate-100">
                    <td className="py-3 font-semibold text-slate-900">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="text-blue-700 hover:underline"
                      >
                        {order.orderNumber || order._id}
                      </button>
                    </td>
                    <td className="py-3">
                      <div className="font-medium text-slate-900">
                        {userObj?.name || order.customerName || 'Customer'}
                      </div>
                      <div className="text-xs text-slate-500">{userObj?.email}</div>
                    </td>
                    <td className="py-3 text-slate-600">{order.items?.length ?? 0} item(s)</td>
                    <td className="py-3 font-semibold">
                      Rs. {(order.totalAmount ?? 0).toLocaleString()}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          STATUS_BADGE[order.status]
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        {next && (
                          <button
                            type="button"
                            onClick={() => handleAdvanceStatus(order)}
                            className="rounded-lg bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800"
                          >
                            Mark {next}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleGenerateInvoice(order._id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <FileText className="h-3.5 w-3.5" /> Invoice
                        </button>
                        {!['Delivered', 'Cancelled'].includes(order.status) && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order)}
                            className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Order {selectedOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="text-sm text-slate-600">
              <strong>Shipping Address:</strong>{' '}
              {typeof selectedOrder.shippingAddress === 'string'
                ? selectedOrder.shippingAddress
                : `${selectedOrder.shippingAddress?.street || ''}, ${selectedOrder.shippingAddress?.city || ''} ${selectedOrder.shippingAddress?.postalCode || ''} (${selectedOrder.shippingAddress?.country || ''})`}
              {typeof selectedOrder.shippingAddress === 'object' && selectedOrder.shippingAddress?.phone
                ? ` • ${selectedOrder.shippingAddress.phone}`
                : ''}
            </div>
            <div className="space-y-2">
              {(selectedOrder.items || []).map((item, idx) => (
                <div
                  key={idx}
                  className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                >
                  <span>
                    {item.productName} × {item.quantity}
                  </span>
                  <strong>Rs. {(item.lineTotal ?? 0).toLocaleString()}</strong>
                </div>
              ))}
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
              <span>Total</span>
              <span className="text-blue-700">
                Rs. {(selectedOrder.totalAmount ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}

      <PrintableInvoiceModal invoice={invoice} onClose={() => setInvoice(null)} />
    </div>
  );
}
