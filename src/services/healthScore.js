/**
 * Business Health Score (0–100) & Prioritized "Do This Today" Action Queue.
 * PRD Weights: Cash Flow 25% | Inventory 20% | Pricing 20% | Leads 15% | Complaints 20%
 */

import { summarizeInvoices } from './invoiceMath.js';
import { summarizeInventory } from './inventoryMath.js';
import { calculateBreakEven } from './pricingMath.js';
import { summarizeLeads } from './leadMath.js';

export function computeBusinessHealth({
  invoices = [],
  products = [],
  pricingScenarios = [],
  leads = [],
  messages = [],
  settings = {},
  todayISO,
}) {
  const invSum = summarizeInvoices(invoices, settings, todayISO);
  const stockSum = summarizeInventory(products);
  const leadSum = summarizeLeads(leads, todayISO);

  // 1. Cash Flow (25%)
  const totalInvoiced = invSum.total_owed + invSum.total_paid;
  const overdueRatio = totalInvoiced > 0 ? invSum.overdue_amount / totalInvoiced : 0;
  const cashScoreRaw = Math.max(
    0,
    Math.min(100, Math.round((1 - overdueRatio) * 55 + invSum.runway_coverage_pct * 0.45)),
  );

  // 2. Inventory (20%)
  const invHealthyRatio = stockSum.total_tracked > 0 ? stockSum.healthy_count / stockSum.total_tracked : 1;
  const stockPenalty = stockSum.out_of_stock_count * 25 + stockSum.reorder_count * 10;
  const inventoryScoreRaw = Math.max(0, Math.min(100, Math.round(invHealthyRatio * 100 - stockPenalty * 0.4)));

  // 3. Pricing (20%)
  const primaryScenario = pricingScenarios[0];
  let pricingScoreRaw = 80;
  let primaryCalc = null;
  if (primaryScenario) {
    primaryCalc = calculateBreakEven(primaryScenario);
    if (!primaryCalc.is_viable) pricingScoreRaw = 10;
    else if (primaryCalc.expected_profit < 0) pricingScoreRaw = 35;
    else if (primaryCalc.margin_pct < 20) pricingScoreRaw = 65;
    else pricingScoreRaw = 95;
  }

  // 4. Leads (15%)
  const dueRatio = leadSum.total_leads > 0 ? leadSum.follow_up_due_count / leadSum.total_leads : 0;
  const leadsScoreRaw = Math.max(0, Math.min(100, Math.round((1 - dueRatio) * 100)));

  // 5. Complaints (20%)
  const openComplaints = messages.filter(
    (m) => !m.archived_at && m.is_complaint && m.resolution_status !== 'RESOLVED' && m.resolution_status !== 'CREDIT_ISSUED',
  );
  const criticalCount = openComplaints.filter((m) => m.priority === 'CRITICAL').length;
  const highCount = openComplaints.filter((m) => m.priority === 'HIGH').length;
  const otherComplaintCount = Math.max(0, openComplaints.length - criticalCount - highCount);
  const complaintsScoreRaw = Math.max(0, 100 - criticalCount * 35 - highCount * 20 - otherComplaintCount * 10);

  const weighted = Math.round(
    cashScoreRaw * 0.25 +
      inventoryScoreRaw * 0.2 +
      pricingScoreRaw * 0.2 +
      leadsScoreRaw * 0.15 +
      complaintsScoreRaw * 0.2,
  );

  let grade = 'Strong';
  let status = 'ok';
  if (weighted < 45) {
    grade = 'Critical';
    status = 'critical';
  } else if (weighted < 70) {
    grade = 'Needs Attention';
    status = 'warning';
  }

  // Prioritized "Do This Today" Action Queue
  const actionQueue = [];

  if (criticalCount > 0) {
    const crit = openComplaints.find((m) => m.priority === 'CRITICAL');
    actionQueue.push({
      id: 'act-complaint-crit',
      severity: 'critical',
      module: 'Complaints',
      title: `Reply to CRITICAL complaint (${crit.customer_label})`,
      impact: 'Prevents public churn & lost repeat orders',
      route: '/complaints',
      cta: 'Open Desk',
    });
  }

  if (invSum.overdue_amount > 0) {
    actionQueue.push({
      id: 'act-cash-overdue',
      severity: invSum.cash_shortfall > 0 ? 'critical' : 'warning',
      module: 'Cash Flow',
      title: `Collect ৳${invSum.overdue_amount.toLocaleString()} overdue (${invSum.overdue_count} invoices)`,
      impact:
        invSum.cash_shortfall > 0
          ? `Cash shortfall of ৳${invSum.cash_shortfall.toLocaleString()} against monthly obligations`
          : 'Improves working capital runway',
      route: '/invoices',
      cta: 'Collect Now',
    });
  }

  if (stockSum.needs_reorder_total > 0) {
    const firstItem = stockSum.items_needing_reorder[0];
    actionQueue.push({
      id: 'act-stock-reorder',
      severity: stockSum.out_of_stock_count > 0 ? 'critical' : 'warning',
      module: 'Inventory',
      title: `Reorder ${firstItem.name} (${firstItem.stock_qty}/${firstItem.reorder_threshold} units)`,
      impact: `Suggested ${firstItem.suggested_reorder_qty} units · Est. ৳${firstItem.estimated_restock_cost.toLocaleString()}`,
      route: '/inventory',
      cta: 'Restock',
    });
  }

  if (primaryCalc && (!primaryCalc.is_viable || primaryCalc.expected_profit < 0)) {
    actionQueue.push({
      id: 'act-pricing-loss',
      severity: 'warning',
      module: 'Pricing',
      title: `Fix margin trap in "${primaryScenario.name}"`,
      impact: `Projected net loss ৳${Math.abs(primaryCalc.expected_profit).toLocaleString()} at current price`,
      route: '/pricing',
      cta: 'Simulate Price',
    });
  }

  if (leadSum.follow_up_due_count > 0) {
    actionQueue.push({
      id: 'act-leads-due',
      severity: 'info',
      module: 'Leads',
      title: `Follow up ${leadSum.follow_up_due_count} interested buyer(s)`,
      impact: `৳${leadSum.revenue_at_risk.toLocaleString()} pipeline revenue at risk`,
      route: '/leads',
      cta: 'Follow Up',
    });
  }

  return {
    score: weighted,
    grade,
    status,
    breakdown: [
      { key: 'cash', label: 'Cash Flow', weight: 25, score: cashScoreRaw, route: '/invoices' },
      { key: 'inventory', label: 'Inventory', weight: 20, score: inventoryScoreRaw, route: '/inventory' },
      { key: 'pricing', label: 'Pricing', weight: 20, score: pricingScoreRaw, route: '/pricing' },
      { key: 'leads', label: 'Leads', weight: 15, score: leadsScoreRaw, route: '/leads' },
      { key: 'complaints', label: 'Complaints', weight: 20, score: complaintsScoreRaw, route: '/complaints' },
    ],
    summaries: {
      invoices: invSum,
      inventory: stockSum,
      leads: leadSum,
      open_complaints_count: openComplaints.length,
      critical_complaints_count: criticalCount,
    },
    action_queue: actionQueue,
  };
}
