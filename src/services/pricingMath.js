/**
 * Pure pricing & break-even calculator (Module 3).
 * Strictly guards against selling_price <= unit_cost (never returns Infinity or NaN).
 */

export function calculateBreakEven({
  unit_cost = 0,
  fixed_costs = 0,
  selling_price = 0,
  expected_units = 0,
  target_profit = 0,
}) {
  const unitCost = Math.max(0, Number(unit_cost) || 0);
  const fixedCosts = Math.max(0, Number(fixed_costs) || 0);
  const sellingPrice = Math.max(0, Number(selling_price) || 0);
  const expectedUnits = Math.max(0, Math.round(Number(expected_units) || 0));
  const targetProfit = Math.max(0, Number(target_profit) || 0);

  const contributionMargin = Number((sellingPrice - unitCost).toFixed(2));
  const marginPct = sellingPrice > 0 ? Number(((contributionMargin / sellingPrice) * 100).toFixed(1)) : 0;
  const expectedRevenue = Number((expectedUnits * sellingPrice).toFixed(2));
  const expectedTotalCost = Number((fixedCosts + expectedUnits * unitCost).toFixed(2));
  const expectedProfit = Number((expectedRevenue - expectedTotalCost).toFixed(2));

  if (sellingPrice <= unitCost) {
    return {
      is_viable: false,
      warning:
        sellingPrice === unitCost
          ? 'Selling price equals unit cost — contribution margin is 0, so fixed costs can never be recovered.'
          : 'Selling price is below unit cost — every unit sold deepens the loss.',
      unit_cost: unitCost,
      fixed_costs: fixedCosts,
      selling_price: sellingPrice,
      expected_units: expectedUnits,
      target_profit: targetProfit,
      contribution_margin: contributionMargin,
      margin_pct: marginPct,
      break_even_units: null,
      break_even_revenue: null,
      target_profit_units: null,
      expected_revenue: expectedRevenue,
      expected_total_cost: expectedTotalCost,
      expected_profit: expectedProfit,
      units_gap: null,
    };
  }

  const breakEvenUnits = fixedCosts === 0 ? 0 : Math.ceil(fixedCosts / contributionMargin);
  const breakEvenRevenue = Number((breakEvenUnits * sellingPrice).toFixed(2));
  const targetProfitUnits = Math.ceil((fixedCosts + targetProfit) / contributionMargin);
  const unitsGap = expectedUnits - breakEvenUnits;

  return {
    is_viable: true,
    warning: expectedProfit < 0
      ? `Expected volume (${expectedUnits.toLocaleString()}) is ${Math.abs(unitsGap).toLocaleString()} units below break-even (${breakEvenUnits.toLocaleString()}).`
      : null,
    unit_cost: unitCost,
    fixed_costs: fixedCosts,
    selling_price: sellingPrice,
    expected_units: expectedUnits,
    target_profit: targetProfit,
    contribution_margin: contributionMargin,
    margin_pct: marginPct,
    break_even_units: breakEvenUnits,
    break_even_revenue: breakEvenRevenue,
    target_profit_units: targetProfitUnits,
    expected_revenue: expectedRevenue,
    expected_total_cost: expectedTotalCost,
    expected_profit: expectedProfit,
    units_gap: unitsGap,
  };
}

/**
 * Generates chart points for the Recharts break-even visualization.
 */
export function buildBreakEvenSeries(calc, pointCount = 12) {
  const maxRef = calc.is_viable && calc.break_even_units !== null
    ? Math.max(calc.break_even_units * 1.6, calc.expected_units * 1.4, 100)
    : Math.max(calc.expected_units * 2, 200);
  const step = Math.max(1, Math.ceil(maxRef / pointCount));
  const points = [];
  const seen = new Set();

  const rawUnits = [];
  for (let i = 0; i <= pointCount; i += 1) {
    rawUnits.push(i * step);
  }
  rawUnits.push(calc.expected_units);
  if (calc.is_viable && calc.break_even_units !== null) {
    rawUnits.push(calc.break_even_units);
  }

  rawUnits.sort((a, b) => a - b);

  for (const units of rawUnits) {
    if (seen.has(units)) continue;
    seen.add(units);
    const revenue = Number((units * calc.selling_price).toFixed(2));
    const totalCost = Number((calc.fixed_costs + units * calc.unit_cost).toFixed(2));
    points.push({
      units,
      revenue,
      totalCost,
      profit: Number((revenue - totalCost).toFixed(2)),
      lossGap: totalCost > revenue ? totalCost : null,
      profitGap: revenue >= totalCost ? revenue : null,
    });
  }

  return points;
}

/**
 * Applies What-If sensitivity sliders on top of baseline pricing inputs.
 */
export function applySensitivity(base, { unitCostDeltaPct = 0, fixedCostDeltaPct = 0, targetProfit = 0 }) {
  const adjUnitCost = Number((Number(base.unit_cost || 0) * (1 + unitCostDeltaPct / 100)).toFixed(2));
  const adjFixedCosts = Number((Number(base.fixed_costs || 0) * (1 + fixedCostDeltaPct / 100)).toFixed(2));
  return calculateBreakEven({
    unit_cost: Math.max(0, adjUnitCost),
    fixed_costs: Math.max(0, adjFixedCosts),
    selling_price: Number(base.selling_price || 0),
    expected_units: Number(base.expected_units || 0),
    target_profit: Number(targetProfit || base.target_profit || 0),
  });
}
