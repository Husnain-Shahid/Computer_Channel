'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Bell, CheckCheck } from 'lucide-react';
import { apiClient, formatApiError } from '@/lib/apiClient';
import type { AdminNotification, LowStockAlert } from '@/types';

export default function AdminNotificationsPage() {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [alerts, setAlerts] = useState<LowStockAlert[]>([]);
  const [err, setErr] = useState('');

  const loadData = async () => {
    try {
      const res = await apiClient.get<{
        notifications: AdminNotification[];
        lowStockAlerts: LowStockAlert[];
      }>('/admin/notifications');
      setNotifications(res.data.notifications || []);
      setAlerts(res.data.lowStockAlerts || []);
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const markRead = async (id: string) => {
    try {
      await apiClient.put(`/admin/notifications/${id}/read`);
      await loadData();
    } catch (error) {
      setErr(formatApiError(error));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Notifications &amp; Alerts</h1>
        <p className="mt-1 text-sm text-slate-500">
          Real-time new-order notifications and low-stock threshold alerts.
        </p>
      </div>

      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-[#F45E0C]" />
            Low-Stock Alerts ({alerts.length})
          </h2>
          {alerts.length === 0 ? (
            <p className="text-sm text-slate-500">No unresolved low-stock alerts.</p>
          ) : (
            <ul className="space-y-2.5">
              {alerts.map((a) => (
                <li
                  key={a._id}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm"
                >
                  <span className="font-semibold text-amber-950">{a.productName}</span>
                  <span className="font-bold text-[#F45E0C]">{a.remainingQty} remaining</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
            <Bell className="h-4 w-4 text-blue-700" />
            System Notifications ({notifications.length})
          </h2>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {notifications.map((n) => (
                <li
                  key={n._id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                    n.isRead
                      ? 'border-slate-100 bg-slate-50 text-slate-500'
                      : 'border-blue-100 bg-blue-50/50 text-slate-900'
                  }`}
                >
                  <div>
                    <span className="mr-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                      {n.type}
                    </span>
                    <span>{n.message}</span>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead(n._id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <CheckCheck className="h-3.5 w-3.5" /> Read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
