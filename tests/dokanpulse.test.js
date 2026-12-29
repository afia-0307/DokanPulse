import { describe, expect, it } from 'vitest';
import { computeInvoiceStatus, summarizeInvoices, calculateInvoiceTotals } from '../src/services/invoiceMath.js';
import { computeStockStatus, validateStockChange, summarizeInventory } from '../src/services/inventoryMath.js';
import { calculateBreakEven, applySensitivity } from '../src/services/pricingMath.js';
import { computeLeadStatus, summarizeLeads } from '../src/services/leadMath.js';
import { triageMessage } from '../src/services/triageEngine.js';
import { escapeCsvCell, buildSafeCsv, buildSafeMailto, buildSafeWhatsAppUrl } from '../src/services/exportCsv.js';
import { computeBusinessHealth } from '../src/services/healthScore.js';
import { createInitialDemoState } from '../src/services/demoData.js';

describe('Module 1: invoiceMath', () => {
  it('matches exact PRD worked example and keeps partial overdue invoice OVERDUE', () => {
    const today = '2026-12-29';
    const invoices = [
      { invoice_number: 'INV-101', customer_name: 'Amina', due_date: '2026-12-19', total_amount: 5000, amount_paid: 0 },
      { invoice_number: 'INV-102', customer_name: 'Ruposhi', due_date: '2026-11-24', total_amount: 7000, amount_paid: 0 },
      { invoice_number: 'INV-103', customer_name: 'Makers', due_date: '2027-01-05', total_amount: 3000, amount_paid: 3000 },
    ];
    const sum = summarizeInvoices(invoices, { monthly_rent: 18000, monthly_salaries: 22000, monthly_suppliers: 15000, cash_on_hand: 42000 }, today);
    expect(sum.total_owed).toBe(12000);
    expect(sum.overdue_amount).toBe(12000);
    expect(sum.total_paid).toBe(3000);
    expect(sum.cash_shortfall).toBe(13000);

    // Pay ৳2,000 on INV-101
    const afterPay = invoices.map((i) => (i.invoice_number === 'INV-101' ? { ...i, amount_paid: 2000 } : i));
    const sum2 = summarizeInvoices(afterPay, {}, today);
    expect(sum2.total_owed).toBe(10000);
    expect(sum2.total_paid).toBe(5000);
    expect(computeInvoiceStatus(afterPay[0], today).status).toBe('OVERDUE');
  });

  it('calculates VAT and discount accurately', () => {
    const totals = calculateInvoiceTotals({ subtotal: 1000, discount: 100, vatPct: 5 });
    expect(totals.vat_amount).toBe(45);
    expect(totals.total_amount).toBe(945);
  });
});

describe('Module 2: inventoryMath', () => {
  it('matches exact PRD worked example & blocks selling 10 Notebooks when stock is 8', () => {
    const products = [
      { sku: 'MCS-NB-01', name: 'Notebooks', stock_qty: 8, reorder_threshold: 15, target_restock_level: 50, unit_cost: 50, selling_price: 60 },
      { sku: 'MCS-PN-02', name: 'Pens', stock_qty: 64, reorder_threshold: 20, target_restock_level: 100, unit_cost: 12, selling_price: 22 },
      { sku: 'MCS-FD-03', name: 'Folders', stock_qty: 41, reorder_threshold: 15, target_restock_level: 60, unit_cost: 35, selling_price: 65 },
    ];
    const sum = summarizeInventory(products);
    expect(sum.total_tracked).toBe(3);
    expect(sum.needs_reorder_total).toBe(1);
    expect(sum.healthy_count).toBe(2);
    expect(computeStockStatus(products[0]).status).toBe('REORDER');

    const block = validateStockChange(8, -10);
    expect(block.valid).toBe(false);
    expect(block.nextQty).toBe(8);
  });

  it('flags 0 stock as OUT_OF_STOCK', () => {
    expect(computeStockStatus({ stock_qty: 0, reorder_threshold: 5 }).status).toBe('OUT_OF_STOCK');
  });
});

describe('Module 3: pricingMath', () => {
  it('matches exact PRD worked example (50/10000/60/97 and repriced to 100)', () => {
    const lossCase = calculateBreakEven({ unit_cost: 50, fixed_costs: 10000, selling_price: 60, expected_units: 97 });
    expect(lossCase.is_viable).toBe(true);
    expect(lossCase.expected_revenue).toBe(5820);
    expect(lossCase.expected_total_cost).toBe(14850);
    expect(lossCase.expected_profit).toBe(-9030);
    expect(lossCase.break_even_units).toBe(1000);

    const healthyCase = calculateBreakEven({ unit_cost: 50, fixed_costs: 10000, selling_price: 100, expected_units: 200 });
    expect(healthyCase.break_even_units).toBe(200);
    expect(healthyCase.break_even_revenue).toBe(20000);
    expect(healthyCase.expected_profit).toBe(0);
  });

  it('never returns Infinity or NaN when selling_price <= unit_cost', () => {
    const equalCase = calculateBreakEven({ unit_cost: 50, fixed_costs: 10000, selling_price: 50, expected_units: 10 });
    expect(equalCase.is_viable).toBe(false);
    expect(equalCase.break_even_units).toBeNull();

    const lowerCase = calculateBreakEven({ unit_cost: 50, fixed_costs: 10000, selling_price: 40, expected_units: 10 });
    expect(lowerCase.is_viable).toBe(false);
    expect(lowerCase.break_even_units).toBeNull();
  });

  it('applies sensitivity cost spike cleanly', () => {
    const spiked = applySensitivity({ unit_cost: 50, fixed_costs: 10000, selling_price: 100, expected_units: 200 }, { unitCostDeltaPct: 20 });
    expect(spiked.unit_cost).toBe(60);
    expect(spiked.break_even_units).toBe(250);
  });
});

describe('Module 4: leadMath', () => {
  it('matches exact PRD worked example & flips count on Mark Contacted Today', () => {
    const today = '2026-12-29';
    const leads = [
      { id: 'A', stage: 'FOLLOW_UP_NEEDED', estimated_value: 4500, last_contact_date: '2026-12-27', next_follow_up_date: '2026-12-29' },
      { id: 'B', stage: 'INTERESTED', estimated_value: 7800, last_contact_date: '2026-12-24', next_follow_up_date: '2026-12-27' },
      { id: 'C', stage: 'CONTACTED', estimated_value: 2200, last_contact_date: '2026-12-29', next_follow_up_date: '2027-01-02' },
    ];
    const before = summarizeLeads(leads, today);
    expect(before.total_leads).toBe(3);
    expect(before.follow_up_due_count).toBe(2);
    expect(before.contacted_count).toBe(1);

    const updated = leads.map((l) =>
      l.id === 'A' ? { ...l, stage: 'CONTACTED', last_contact_date: today, next_follow_up_date: '2027-01-02' } : l,
    );
    const after = summarizeLeads(updated, today);
    expect(after.follow_up_due_count).toBe(1);
    expect(after.contacted_count).toBe(2);
    expect(computeLeadStatus(updated[0], today).is_follow_up_due).toBe(false);
  });
});

describe('Module 5: triageEngine (EN + BN + Banglish)', () => {
  it('classifies all 4 exact PRD worked examples accurately', () => {
    expect(triageMessage('What time do you open?').classification).toBe('QUESTION');

    const broken = triageMessage('My order arrived broken.');
    expect(broken.classification).toBe('COMPLAINT');
    expect(broken.category).toBe('Damaged Item');

    expect(triageMessage('Great service, thanks!').classification).toBe('PRAISE');

    const bnCrit = triageMessage('আমার অর্ডারটা ভাঙা এসেছে, কেউ রিপ্লাই দেয় না কেন?');
    expect(bnCrit.classification).toBe('COMPLAINT');
    expect(bnCrit.priority).toBe('CRITICAL');
  });

  it('handles Banglish keywords and negation cleanly', () => {
    const banglish = triageMessage('Amar parcel bhanga ar delivery onek deri hoyeche');
    expect(banglish.classification).toBe('COMPLAINT');
    expect(banglish.matched_signals_json.keywords).toContain('bhanga');

    const negated = triageMessage('Not broken at all, great service!');
    expect(negated.classification).toBe('PRAISE');
    expect(negated.matched_signals_json.negations.length).toBeGreaterThan(0);
  });
});

describe('CSV formula-injection escaping & sanitized links', () => {
  it('prefixes spreadsheet formula triggers with single quote', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+1234')).toBe("'+1234");
    expect(escapeCsvCell('-10')).toBe("'-10");
    expect(escapeCsvCell('@cmd')).toBe("'@cmd");
    expect(escapeCsvCell('Safe, "text"')).toBe('"Safe, ""text"""');

    const csv = buildSafeCsv([{ a: '=HYPERLINK("bad")' }], [{ label: 'Col', key: 'a' }]);
    expect(csv).toContain("'=HYPERLINK");
  });

  it('builds sanitized mailto and wa.me links', () => {
    expect(buildSafeMailto('test@example.test', 'Hi', 'Body')).toContain('mailto:test@example.test?');
    expect(buildSafeWhatsAppUrl('+880 1700-000000', 'Hello')).toContain('https://wa.me/8801700000000?text=Hello');
  });
});

describe('Business Health Score', () => {
  it('returns 0-100 score and prioritized action queue for initial demo state', () => {
    const demo = createInitialDemoState();
    const health = computeBusinessHealth({
      invoices: demo.invoices,
      products: demo.products,
      pricingScenarios: demo.pricing_scenarios,
      leads: demo.leads,
      messages: demo.messages,
      settings: demo.settings,
    });
    expect(health.score).toBeGreaterThanOrEqual(0);
    expect(health.score).toBeLessThanOrEqual(100);
    expect(health.action_queue.length).toBeGreaterThanOrEqual(4);
  });
});
