import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  Banknote,
  Download,
  Heart,
  MessageSquare,
  Plus,
  Receipt,
  Wallet,
} from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { calculateInvoiceTotals, computeInvoiceStatus, getTodayISO, summarizeInvoices } from '../services/invoiceMath.js';
import { downloadCsv } from '../services/exportCsv.js';
import { KpiCard } from '../components/KpiCard.jsx';
import { StatusBadge } from '../components/Badges.jsx';
import { Modal } from '../components/Modal.jsx';
import { ToneComposer } from '../components/ToneComposer.jsx';

export function Invoices() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { invoices, products, invoice_payments, settings, createInvoice, recordPayment, toggleFavorite, archiveRecord } = useData();
  const { formatMoney } = useCurrency();
  const { can } = useAuth();

  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [createOpenManual, setCreateOpenManual] = useState(false);
  const createOpen = createOpenManual || (searchParams.get('add') === '1' && can.editOps);
  const setCreateOpen = (open) => {
    setCreateOpenManual(open);
    if (!open && searchParams.get('add') === '1') setSearchParams({}, { replace: true });
  };
  const [payTarget, setPayTarget] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('bKash');
  const [payNote, setPayNote] = useState('');
  const [composerInv, setComposerInv] = useState(null);

  const [form, setForm] = useState(() => ({
    invoice_number: `INV-${Math.floor(110 + Math.random() * 800)}`,
    customer_name: '',
    contact_label: '',
    product_id: '',
    quantity: 1,
    issue_date: getTodayISO(),
    due_date: getTodayISO(),
    subtotal_amount: 0,
    discount_amount: 0,
    vat_pct: 0,
    payment_method: 'bKash',
    notes: '',
    deduct_stock: true,
  }));

  const summary = useMemo(() => summarizeInvoices(invoices, settings), [invoices, settings]);

  const enriched = useMemo(() => {
    return invoices
      .filter((inv) => !inv.archived_at)
      .map((inv) => ({ ...inv, ...computeInvoiceStatus(inv) }))
      .filter((inv) => {
        if (filter !== 'ALL' && inv.status !== filter) return false;
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return `${inv.invoice_number} ${inv.customer_name} ${inv.contact_label || ''}`.toLowerCase().includes(q);
      });
  }, [invoices, filter, query]);

  const previewTotals = calculateInvoiceTotals({
    subtotal: form.subtotal_amount,
    discount: form.discount_amount,
    vatPct: form.vat_pct,
  });

  const handleProductPick = (productId) => {
    const prod = products.find((p) => p.id === productId);
    setForm((prev) => ({
      ...prev,
      product_id: productId,
      subtotal_amount: prod ? Number(prod.selling_price) * Number(prev.quantity || 1) : prev.subtotal_amount,
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.customer_name.trim() || previewTotals.total_amount <= 0) return;
    const ok = await createInvoice(form);
    if (ok) {
      setCreateOpen(false);
      setForm({
        invoice_number: `INV-${Math.floor(110 + Math.random() * 800)}`,
        customer_name: '',
        contact_label: '',
        product_id: '',
        quantity: 1,
        issue_date: getTodayISO(),
        due_date: getTodayISO(),
        subtotal_amount: 0,
        discount_amount: 0,
        vat_pct: 0,
        payment_method: 'bKash',
        notes: '',
        deduct_stock: true,
      });
    }
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    const ok = await recordPayment(payTarget.id, Number(payAmount), payMethod, payNote);
    if (ok) {
      setPayTarget(null);
      setPayAmount('');
      setPayNote('');
    }
  };

  const handleExport = () => {
    downloadCsv('dokanpulse-invoices.csv', enriched, [
      { label: 'Invoice #', key: 'invoice_number' },
      { label: 'Customer', key: 'customer_name' },
      { label: 'Status', key: 'status' },
      { label: 'Aging', key: 'aging_bucket' },
      { label: 'Due Date', key: 'due_date' },
      { label: 'Total (BDT)', key: 'total_amount' },
      { label: 'Paid (BDT)', key: 'amount_paid' },
      { label: 'Balance Due (BDT)', key: 'balance_due' },
      { label: 'Method', key: 'payment_method' },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Cash Flow &amp; Invoice Tracker
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Auto-overdue engine, aging buckets, VAT/discount line items &amp; atomic stock deduction
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.exportCsv && (
            <button type="button" onClick={handleExport} className="dp-btn-secondary">
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          )}
          {can.editOps && (
            <button type="button" onClick={() => setCreateOpen(true)} className="dp-btn-primary">
              <Plus className="h-4 w-4" />
              New Invoice
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total Owed"
          value={formatMoney(summary.total_owed)}
          subtitle={`${summary.overdue_count + summary.partial_count + summary.pending_count} unpaid invoices`}
          icon={Receipt}
          tone={summary.total_owed > 0 ? 'amber' : 'emerald'}
        />
        <KpiCard
          title="Overdue Amount"
          value={formatMoney(summary.overdue_amount)}
          subtitle={`${summary.overdue_count} overdue (includes partial)`}
          icon={AlertTriangle}
          tone={summary.overdue_amount > 0 ? 'rose' : 'emerald'}
        />
        <KpiCard
          title="Total Paid"
          value={formatMoney(summary.total_paid)}
          subtitle={`${summary.paid_count} fully paid invoices`}
          icon={Banknote}
          tone="emerald"
        />
        <KpiCard
          title="Cash Shortfall vs Obligations"
          value={summary.cash_shortfall > 0 ? formatMoney(summary.cash_shortfall) : 'Covered'}
          subtitle={`Cash ${formatMoney(summary.cash_on_hand)} / Need ${formatMoney(summary.total_obligations)}`}
          icon={Wallet}
          tone={summary.cash_shortfall > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Aging Buckets + Credit Limit Warnings */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="dp-card p-4 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">Invoice Aging Buckets</h2>
            <span className="text-xs text-text-secondary tabular-nums">Coverage: {summary.runway_coverage_pct}%</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries(summary.aging).map(([bucket, amt]) => (
              <div key={bucket} className="rounded-xl border border-border-subtle bg-elevated p-3">
                <div className="text-[11px] font-semibold text-text-muted">{bucket} days</div>
                <div className={`mt-1 text-lg font-bold tabular-nums ${amt > 0 ? 'text-rose-status' : 'text-text-secondary'}`}>
                  {formatMoney(amt)}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="dp-card p-4 lg:col-span-4">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-text-muted">Credit Limit Alerts</h2>
          {summary.credit_warnings.length === 0 ? (
            <p className="text-xs text-emerald-status">No customers exceed the {formatMoney(summary.credit_limit)} credit limit.</p>
          ) : (
            <div className="space-y-2">
              {summary.credit_warnings.map((w) => (
                <div key={w.customer} className="rounded-lg border border-rose-border bg-rose-soft p-2.5 text-xs">
                  <div className="font-bold text-rose-status">{w.customer}</div>
                  <div className="text-text-secondary tabular-nums">
                    Owed {formatMoney(w.owed)} (limit {formatMoney(w.limit)})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filters & Search */}
      <div className="dp-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle p-4">
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'OVERDUE', 'PARTIAL', 'PENDING', 'PAID'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  filter === tab
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-elevated text-text-secondary hover:border-border-strong'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter customer or INV-..."
            className="dp-input w-full py-1.5 text-xs sm:w-56"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-subtle bg-elevated/60 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {enriched.map((inv) => (
                <tr key={inv.id} className="transition hover:bg-hover">
                  <td className="px-4 py-3 font-mono text-xs font-bold tabular-nums text-text-primary">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleFavorite('invoices', inv.id)}
                        aria-label="Toggle favourite"
                        className={inv.is_favorite ? 'text-rose-status' : 'text-text-muted hover:text-text-primary'}
                      >
                        <Heart className="h-3.5 w-3.5" fill={inv.is_favorite ? 'currentColor' : 'none'} />
                      </button>
                      {inv.invoice_number}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-text-primary">{inv.customer_name}</div>
                    <div className="text-[11px] text-text-muted">{inv.contact_label || inv.payment_method}</div>
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-text-secondary">
                    {inv.due_date}
                    {inv.days_overdue > 0 && (
                      <div className="text-[10px] font-semibold text-rose-status">{inv.days_overdue}d overdue</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-text-primary">
                    {formatMoney(inv.total_amount)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-emerald-status">
                    {formatMoney(inv.amount_paid)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-bold tabular-nums text-text-primary">
                    {formatMoney(inv.balance_due)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inv.status} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {can.editOps && inv.balance_due > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget(inv);
                            setPayAmount(String(inv.balance_due));
                          }}
                          className="dp-btn-primary px-2.5 py-1 text-xs"
                        >
                          Pay
                        </button>
                      )}
                      {inv.balance_due > 0 && (
                        <button
                          type="button"
                          onClick={() => setComposerInv(inv)}
                          className="dp-btn-secondary px-2 py-1 text-xs"
                          title="Draft reminder message"
                          aria-label="Draft payment reminder"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {can.manage && (
                        <button
                          type="button"
                          onClick={() => archiveRecord('invoices', inv.id, inv.invoice_number)}
                          className="rounded-lg p-1.5 text-text-muted hover:bg-rose-soft hover:text-rose-status"
                          title="Archive invoice"
                          aria-label="Archive invoice"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Payment Ledger */}
      <div className="dp-card p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-text-muted">Recent Payment Ledger</h2>
        <div className="space-y-2">
          {invoice_payments.slice(0, 6).map((p) => {
            const inv = invoices.find((i) => i.id === p.invoice_id);
            return (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-text-primary">{inv?.invoice_number || 'INV'}</span>
                  <span className="text-text-secondary">{p.payment_method}</span>
                  {p.reference_note && <span className="text-text-muted">· {p.reference_note}</span>}
                </div>
                <span className="font-bold tabular-nums text-emerald-status">+{formatMoney(p.amount)}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment — ${payTarget?.invoice_number || ''}`}
        subtitle={`Remaining balance: ${formatMoney(payTarget?.balance_due || 0)} (partial payment keeps overdue invoices OVERDUE)`}
        size="sm"
      >
        <form onSubmit={handlePaySubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Payment Amount (BDT)</label>
            <input
              type="number"
              step="0.01"
              min="1"
              max={payTarget?.balance_due || undefined}
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="dp-input tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Method</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="dp-input">
              <option>bKash</option>
              <option>Nagad</option>
              <option>Cash</option>
              <option>Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Reference Note</label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="e.g. TrxID or receipt note"
              className="dp-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayTarget(null)} className="dp-btn-secondary">Cancel</button>
            <button type="submit" className="dp-btn-primary">Confirm Payment</button>
          </div>
        </form>
      </Modal>

      {/* New Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Invoice"
        subtitle="Supports VAT, discount, and atomic one-time linked inventory deduction"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Invoice Number</label>
              <input required value={form.invoice_number} onChange={(e) => setForm({ ...form, invoice_number: e.target.value })} className="dp-input font-mono" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Customer Name</label>
              <input required value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} placeholder="e.g. Meghna Studio" className="dp-input" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Contact Label (email/label)</label>
              <input value={form.contact_label} onChange={(e) => setForm({ ...form, contact_label: e.target.value })} placeholder="name@example.test" className="dp-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Linked Product (Optional)</label>
              <select value={form.product_id} onChange={(e) => handleProductPick(e.target.value)} className="dp-input">
                <option value="">None</option>
                {products.filter((p) => !p.archived_at).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock_qty})</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Qty</label>
              <input type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} className="dp-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Issue Date</label>
              <input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} className="dp-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Due Date</label>
              <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className="dp-input" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Subtotal (৳)</label>
              <input type="number" min="0" step="0.01" value={form.subtotal_amount} onChange={(e) => setForm({ ...form, subtotal_amount: e.target.value })} className="dp-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Discount (৳)</label>
              <input type="number" min="0" step="0.01" value={form.discount_amount} onChange={(e) => setForm({ ...form, discount_amount: e.target.value })} className="dp-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">VAT %</label>
              <input type="number" min="0" max="100" step="0.5" value={form.vat_pct} onChange={(e) => setForm({ ...form, vat_pct: e.target.value })} className="dp-input tabular-nums" />
            </div>
          </div>
          {form.product_id && (
            <label className="flex items-center gap-2 rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={form.deduct_stock}
                onChange={(e) => setForm({ ...form, deduct_stock: e.target.checked })}
                className="accent-accent"
              />
              Atomically deduct linked product stock right now (exact once via <code>stock_deducted</code>)
            </label>
          )}
          <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-elevated px-4 py-2.5 text-sm">
            <span className="font-medium text-text-secondary">Invoice Total</span>
            <span className="text-lg font-extrabold tabular-nums text-accent">{formatMoney(previewTotals.total_amount)}</span>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setCreateOpen(false)} className="dp-btn-secondary">Cancel</button>
            <button type="submit" className="dp-btn-primary">Create Invoice</button>
          </div>
        </form>
      </Modal>

      {/* Tone Composer for Overdue Reminders */}
      <ToneComposer
        open={Boolean(composerInv)}
        onClose={() => setComposerInv(null)}
        type="overdue"
        contactEmail={composerInv?.contact_label || ''}
        context={{
          customer: composerInv?.customer_name || '',
          invoice: composerInv?.invoice_number || '',
          amount: formatMoney(composerInv?.balance_due || 0),
          dueDate: composerInv?.due_date || '',
        }}
      />
    </div>
  );
}
