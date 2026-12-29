import { useMemo } from 'react';
import { Printer } from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { computeBusinessHealth } from '../services/healthScore.js';
import { computeInvoiceStatus, getTodayISO } from '../services/invoiceMath.js';
import { computeLeadStatus } from '../services/leadMath.js';
import { StatusBadge } from '../components/Badges.jsx';

export function Briefing() {
  const { invoices, products, pricing_scenarios, leads, messages, settings } = useData();
  const { formatMoney } = useCurrency();

  const health = useMemo(
    () =>
      computeBusinessHealth({
        invoices,
        products,
        pricingScenarios: pricing_scenarios,
        leads,
        messages,
        settings,
      }),
    [invoices, products, pricing_scenarios, leads, messages, settings],
  );

  const overdueInvoices = invoices
    .filter((i) => !i.archived_at)
    .map((i) => ({ ...i, ...computeInvoiceStatus(i) }))
    .filter((i) => i.status === 'OVERDUE');

  const dueLeads = leads
    .filter((l) => !l.archived_at)
    .map((l) => ({ ...l, ...computeLeadStatus(l) }))
    .filter((l) => l.is_follow_up_due);

  const openComplaints = messages.filter(
    (m) => !m.archived_at && m.is_complaint && m.resolution_status !== 'RESOLVED' && m.resolution_status !== 'CREDIT_ISSUED',
  );

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">Daily Executive Briefing</h1>
          <p className="mt-0.5 text-sm text-text-secondary">Dedicated A4 print-ready morning briefing for store owners</p>
        </div>
        <button type="button" onClick={() => window.print()} className="dp-btn-primary">
          <Printer className="h-4 w-4" />
          Print A4 Briefing
        </button>
      </div>

      <article className="dp-card space-y-6 p-6 md:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-accent">DokanPulse · Daily Briefing</div>
            <h2 className="mt-1 text-2xl font-extrabold text-text-primary">{settings.business_name}</h2>
            <p className="text-xs text-text-muted tabular-nums">Date: {getTodayISO()}</p>
          </div>
          <div className="rounded-xl border border-border-subtle bg-elevated px-4 py-2 text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Business Health</div>
            <div className="text-2xl font-extrabold tabular-nums text-text-primary">
              {health.score} <span className="text-xs font-medium text-text-muted">/ 100</span>
            </div>
            <div className="text-[11px] font-semibold text-accent">{health.grade}</div>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border-subtle bg-elevated p-3">
            <div className="text-[10px] font-bold uppercase text-text-muted">Overdue Receivables</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums text-rose-status">{formatMoney(health.summaries.invoices.overdue_amount)}</div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-elevated p-3">
            <div className="text-[10px] font-bold uppercase text-text-muted">Cash Shortfall</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums text-amber-status">{formatMoney(health.summaries.invoices.cash_shortfall)}</div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-elevated p-3">
            <div className="text-[10px] font-bold uppercase text-text-muted">Items to Reorder</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums text-text-primary">{health.summaries.inventory.needs_reorder_total}</div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-elevated p-3">
            <div className="text-[10px] font-bold uppercase text-text-muted">Open Complaints</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums text-rose-status">{openComplaints.length}</div>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">1. Overdue Invoices to Collect</h3>
          {overdueInvoices.length === 0 ? (
            <p className="text-xs text-emerald-status">Zero overdue invoices.</p>
          ) : (
            <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
              {overdueInvoices.map((i) => (
                <li key={i.id} className="flex items-center justify-between px-3 py-2">
                  <span className="font-semibold text-text-primary">{i.invoice_number} — {i.customer_name}</span>
                  <span className="tabular-nums text-rose-status font-bold">{formatMoney(i.balance_due)} ({i.days_overdue}d overdue)</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">2. Reorder Queue</h3>
          <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
            {health.summaries.inventory.items_needing_reorder.map((p) => (
              <li key={p.id} className="flex items-center justify-between px-3 py-2">
                <span className="font-semibold text-text-primary">{p.name} ({p.stock_qty}/{p.reorder_threshold})</span>
                <span className="tabular-nums text-amber-status font-bold">Order {p.suggested_reorder_qty} · {formatMoney(p.estimated_restock_cost)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">3. Sales Follow-Ups Due Today</h3>
          <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
            {dueLeads.map((l) => (
              <li key={l.id} className="flex items-center justify-between px-3 py-2">
                <span className="font-semibold text-text-primary">{l.name} — {l.interest_note}</span>
                <span className="tabular-nums text-text-secondary">{formatMoney(l.estimated_value)} · {l.due_reason}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">4. Urgent Complaints</h3>
          <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle text-xs">
            {openComplaints.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="font-semibold text-text-primary">{m.customer_label}: {m.message_text}</span>
                <StatusBadge status={m.priority} />
              </li>
            ))}
          </ul>
        </section>
      </article>
    </div>
  );
}
