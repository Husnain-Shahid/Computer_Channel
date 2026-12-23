'use client';

import { Printer, X } from 'lucide-react';
import type { Invoice } from '@/types';

interface PrintableInvoiceModalProps {
  invoice: Invoice | null;
  onClose: () => void;
}

export function PrintableInvoiceModal({ invoice, onClose }: PrintableInvoiceModalProps) {
  if (!invoice) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 print:hidden">
          <h3 className="text-lg font-bold text-slate-900">
            Invoice {invoice.invoiceNumber}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
              aria-label="Close invoice"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap justify-between gap-4">
            <div>
              <div className="text-xl font-bold text-[#0B1220]">Computer Channel</div>
              <div className="text-xs text-slate-500">
                Smart Computer Store &amp; Inventory Management System
              </div>
            </div>
            <div className="text-right text-sm">
              <div>
                <span className="text-slate-500">Invoice #:</span>{' '}
                <strong className="text-slate-900">{invoice.invoiceNumber}</strong>
              </div>
              <div>
                <span className="text-slate-500">Order #:</span>{' '}
                <strong className="text-slate-900">{invoice.orderNumber}</strong>
              </div>
              <div className="text-xs text-slate-500">
                Generated: {new Date(invoice.generatedAt).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 text-sm">
            <span className="text-slate-500">Billed To:</span>{' '}
            <strong className="text-slate-900">{invoice.customerName}</strong>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2">Product</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Discount</th>
                  <th className="py-2 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody>
                {(invoice.items || []).map((item, idx) => (
                  <tr key={idx} className="border-b border-slate-100">
                    <td className="py-2.5 font-medium text-slate-900">{item.productName}</td>
                    <td className="py-2.5 text-right">{item.quantity}</td>
                    <td className="py-2.5 text-right">Rs. {(item.unitPrice ?? 0).toLocaleString()}</td>
                    <td className="py-2.5 text-right">{item.discountPercent ?? 0}%</td>
                    <td className="py-2.5 text-right font-semibold">
                      Rs. {(item.lineTotal ?? 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end border-t border-slate-200 pt-3">
            <div className="text-right">
              <div className="text-xs text-slate-500">Grand Total</div>
              <div className="text-xl font-bold text-blue-700">
                Rs. {(invoice.grandTotal ?? 0).toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
