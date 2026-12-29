/**
 * Pure invoice & cash flow math helpers (Module 1).
 * Matches Unified Master PRD auto-overdue rule & aging buckets.
 */

export function getTodayISO(refDate = new Date()) {
  const y = refDate.getFullYear();
  const m = String(refDate.getMonth() + 1).padStart(2, '0');
  const d = String(refDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetweenISO(fromISO, toISO) {
  if (!fromISO || !toISO) return 0;
  const [fy, fm, fd] = String(fromISO).slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = String(toISO).slice(0, 10).split('-').map(Number);
  const fromUTC = Date.UTC(fy, fm - 1, fd);
  const toUTC = Date.UTC(ty, tm - 1, td);
  return Math.floor((toUTC - fromUTC) / 86400000);
}

/**
 * Computes invoice status strictly per PRD rule:
 * - amount_paid >= total_amount -> PAID
 * - else if due_date < today -> OVERDUE (even if partially paid)
 * - else if amount_paid > 0 -> PARTIAL
 * - else -> PENDING
 */
export function computeInvoiceStatus(invoice, todayISO = getTodayISO()) {
  const total = Number(invoice.total_amount || 0);
  const paid = Number(invoice.amount_paid || 0);
  const balance = Math.max(0, Number((total - paid).toFixed(2)));
  const dueISO = String(invoice.due_date || todayISO).slice(0, 10);

  let status = 'PENDING';
  if (paid >= total && total >= 0) {
    status = 'PAID';
  } else if (dueISO < todayISO) {
    status = 'OVERDUE';
  } else if (paid > 0) {
    status = 'PARTIAL';
  }

  const daysOverdue = status === 'OVERDUE' ? Math.max(1, daysBetweenISO(dueISO, todayISO)) : 0;

  let agingBucket;
  if (status === 'PAID') agingBucket = 'PAID';
  else if (daysOverdue === 0) agingBucket = 'CURRENT';
  else if (daysOverdue <= 30) agingBucket = '0-30';
  else if (daysOverdue <= 60) agingBucket = '31-60';
  else if (daysOverdue <= 90) agingBucket = '61-90';
  else agingBucket = '90+';

  return {
    status,
    balance_due: balance,
    days_overdue: daysOverdue,
    aging_bucket: agingBucket,
  };
}

/**
 * Calculates invoice line totals with discount and VAT percentage.
 */
export function calculateInvoiceTotals({ subtotal = 0, discount = 0, vatPct = 0 }) {
  const sub = Math.max(0, Number(subtotal) || 0);
  const disc = Math.min(sub, Math.max(0, Number(discount) || 0));
  const taxable = Math.max(0, sub - disc);
  const vatRate = Math.min(100, Math.max(0, Number(vatPct) || 0));
  const vatAmount = Number(((taxable * vatRate) / 100).toFixed(2));
  const total = Number((taxable + vatAmount).toFixed(2));
  return { subtotal_amount: sub, discount_amount: disc, vat_pct: vatRate, vat_amount: vatAmount, total_amount: total };
}

/**
 * Aggregates KPI strip totals, aging buckets, and runway shortfall.
 */
export function summarizeInvoices(invoices = [], settings = {}, todayISO = getTodayISO()) {
  const active = invoices.filter((inv) => !inv.archived_at);
  let totalOwed = 0;
  let overdueAmount = 0;
  let totalPaid = 0;
  let overdueCount = 0;
  let partialCount = 0;
  let pendingCount = 0;
  let paidCount = 0;

  const aging = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  const customerOwed = {};

  for (const inv of active) {
    const meta = computeInvoiceStatus(inv, todayISO);
    const paid = Number(inv.amount_paid || 0);
    totalPaid += paid;

    if (meta.status === 'PAID') {
      paidCount += 1;
    } else {
      totalOwed += meta.balance_due;
      customerOwed[inv.customer_name] = (customerOwed[inv.customer_name] || 0) + meta.balance_due;
      if (meta.status === 'OVERDUE') {
        overdueAmount += meta.balance_due;
        overdueCount += 1;
        if (aging[meta.aging_bucket] !== undefined) {
          aging[meta.aging_bucket] += meta.balance_due;
        }
      } else if (meta.status === 'PARTIAL') {
        partialCount += 1;
      } else {
        pendingCount += 1;
      }
    }
  }

  const rent = Number(settings.monthly_rent || 0);
  const salaries = Number(settings.monthly_salaries || 0);
  const suppliers = Number(settings.monthly_suppliers || 0);
  const totalObligations = rent + salaries + suppliers;
  const cashOnHand = Number(settings.cash_on_hand || 0);
  const cashShortfall = Math.max(0, totalObligations - cashOnHand);
  const runwayCoveragePct = totalObligations > 0 ? Math.min(100, Math.round((cashOnHand / totalObligations) * 100)) : 100;
  const creditLimit = Number(settings.customer_credit_limit || 10000);

  const creditWarnings = Object.entries(customerOwed)
    .filter(([, owed]) => owed > creditLimit)
    .map(([customer, owed]) => ({ customer, owed, limit: creditLimit, excess: owed - creditLimit }));

  return {
    total_count: active.length,
    total_owed: Number(totalOwed.toFixed(2)),
    overdue_amount: Number(overdueAmount.toFixed(2)),
    total_paid: Number(totalPaid.toFixed(2)),
    overdue_count: overdueCount,
    partial_count: partialCount,
    pending_count: pendingCount,
    paid_count: paidCount,
    aging,
    total_obligations: totalObligations,
    cash_on_hand: cashOnHand,
    cash_shortfall: Number(cashShortfall.toFixed(2)),
    runway_coverage_pct: runwayCoveragePct,
    credit_limit: creditLimit,
    credit_warnings: creditWarnings,
  };
}
