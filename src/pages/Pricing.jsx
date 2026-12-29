import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowUpRight,
  BookmarkPlus,
  Calculator,
  CheckCircle2,
  Sliders,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useData } from '../context/DataContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { applySensitivity, buildBreakEvenSeries, calculateBreakEven } from '../services/pricingMath.js';
import { KpiCard } from '../components/KpiCard.jsx';

export function Pricing() {
  const { products, pricing_scenarios, savePricingScenario, applyPriceToInventory } = useData();
  const { formatMoney } = useCurrency();
  const { can } = useAuth();

  const initial = pricing_scenarios[0] || {
    name: 'Notebooks Margin Trap (Worked Example)',
    product_id: products[0]?.id || '',
    unit_cost: 50,
    fixed_costs: 10000,
    selling_price: 60,
    expected_units: 97,
    target_profit: 5000,
  };

  const [inputs, setInputs] = useState({
    name: initial.name,
    product_id: initial.product_id || '',
    unit_cost: initial.unit_cost,
    fixed_costs: initial.fixed_costs,
    selling_price: initial.selling_price,
    expected_units: initial.expected_units,
    target_profit: initial.target_profit || 5000,
  });

  // What-If Sensitivity Sliders
  const [unitCostDelta, setUnitCostDelta] = useState(0);
  const [fixedCostDelta, setFixedCostDelta] = useState(0);

  const calc = useMemo(
    () =>
      applySensitivity(inputs, {
        unitCostDeltaPct: unitCostDelta,
        fixedCostDeltaPct: fixedCostDelta,
        targetProfit: inputs.target_profit,
      }),
    [inputs, unitCostDelta, fixedCostDelta],
  );

  const chartData = useMemo(() => buildBreakEvenSeries(calc, 14), [calc]);

  const loadFromProduct = (productId) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    setInputs((prev) => ({
      ...prev,
      name: `${prod.name} Scenario`,
      product_id: prod.id,
      unit_cost: prod.unit_cost,
      selling_price: prod.selling_price,
    }));
    setUnitCostDelta(0);
    setFixedCostDelta(0);
  };

  const loadScenario = (s) => {
    setInputs({
      name: s.name,
      product_id: s.product_id || '',
      unit_cost: s.unit_cost,
      fixed_costs: s.fixed_costs,
      selling_price: s.selling_price,
      expected_units: s.expected_units,
      target_profit: s.target_profit || 0,
    });
    setUnitCostDelta(0);
    setFixedCostDelta(0);
  };

  const handleSave = async () => {
    await savePricingScenario({
      name: inputs.name || 'Custom Scenario',
      product_id: inputs.product_id || null,
      unit_cost: calc.unit_cost,
      fixed_costs: calc.fixed_costs,
      selling_price: calc.selling_price,
      expected_units: calc.expected_units,
      target_profit: calc.target_profit,
      notes: calc.is_viable ? `Break-even at ${calc.break_even_units} units` : 'Non-viable price below/equal to unit cost',
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Pricing &amp; Break-Even Calculator
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Spot margin traps before scaling sales · Interactive Recharts graph &amp; What-If sensitivity sliders
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.editOps && (
            <button type="button" onClick={handleSave} className="dp-btn-secondary">
              <BookmarkPlus className="h-4 w-4" />
              Save Scenario
            </button>
          )}
          {can.manage && inputs.product_id && (
            <button
              type="button"
              onClick={() => applyPriceToInventory(inputs.product_id, calc.selling_price, calc.unit_cost)}
              className="dp-btn-primary"
              disabled={!calc.is_viable}
            >
              <ArrowUpRight className="h-4 w-4" />
              Apply Price to Inventory
            </button>
          )}
        </div>
      </div>

      {/* Saved Scenarios Quick Bar */}
      <div className="flex flex-wrap gap-2">
        {pricing_scenarios.map((s) => {
          const c = calculateBreakEven(s);
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => loadScenario(s)}
              className="rounded-xl border border-border-subtle bg-surface px-3 py-2 text-left text-xs transition hover:border-accent"
            >
              <div className="font-bold text-text-primary">{s.name}</div>
              <div className="mt-0.5 text-[11px] tabular-nums text-text-muted">
                Sell {formatMoney(s.selling_price)} · BE {c.is_viable ? `${c.break_even_units} units` : 'Unviable'}
              </div>
            </button>
          );
        })}
      </div>

      {/* Non-Viable Red Guard Warning */}
      {!calc.is_viable && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-border bg-rose-soft p-4 text-sm text-rose-status">
          <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <div className="font-bold">Unviable Pricing Guard Triggered (Break-Even: N/A)</div>
            <p className="mt-0.5 text-xs">{calc.warning}</p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Break-Even Point"
          value={calc.is_viable ? `${calc.break_even_units.toLocaleString()} units` : 'N/A'}
          subtitle={calc.is_viable ? `Equilibrium ${formatMoney(calc.break_even_revenue)}` : 'Price ≤ unit cost'}
          icon={Calculator}
          tone={calc.is_viable ? 'sky' : 'rose'}
        />
        <KpiCard
          title="Contribution Margin"
          value={formatMoney(calc.contribution_margin, { signed: true })}
          subtitle={`${calc.margin_pct}% gross margin / unit`}
          icon={calc.contribution_margin > 0 ? CheckCircle2 : AlertOctagon}
          tone={calc.contribution_margin <= 0 ? 'rose' : calc.margin_pct < 25 ? 'amber' : 'emerald'}
        />
        <KpiCard
          title="Expected Revenue / Cost"
          value={formatMoney(calc.expected_revenue)}
          subtitle={`Total cost ${formatMoney(calc.expected_total_cost)}`}
          icon={TrendingUp}
        />
        <KpiCard
          title="Projected Net Profit / Loss"
          value={formatMoney(calc.expected_profit, { signed: true })}
          subtitle={`At ${calc.expected_units.toLocaleString()} expected units`}
          icon={calc.expected_profit >= 0 ? TrendingUp : TrendingDown}
          tone={calc.expected_profit >= 0 ? 'emerald' : 'rose'}
        />
      </div>

      {/* Main Split: Inputs & Sliders + Chart */}
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-4">
          <div className="dp-card space-y-3.5 p-5">
            <h2 className="text-sm font-bold text-text-primary">Scenario Inputs</h2>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Load from Inventory Product</label>
              <select
                value={inputs.product_id}
                onChange={(e) => loadFromProduct(e.target.value)}
                className="dp-input"
              >
                <option value="">Custom Product</option>
                {products.filter((p) => !p.archived_at).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Cost ৳{p.unit_cost}, Sell ৳{p.selling_price})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Scenario Name</label>
              <input value={inputs.name} onChange={(e) => setInputs({ ...inputs, name: e.target.value })} className="dp-input" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">Unit Cost (৳)</label>
                <input type="number" min="0" step="1" value={inputs.unit_cost} onChange={(e) => setInputs({ ...inputs, unit_cost: Number(e.target.value) })} className="dp-input tabular-nums" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">Selling Price (৳)</label>
                <input type="number" min="0" step="1" value={inputs.selling_price} onChange={(e) => setInputs({ ...inputs, selling_price: Number(e.target.value) })} className="dp-input tabular-nums" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">Fixed Costs (৳)</label>
                <input type="number" min="0" step="100" value={inputs.fixed_costs} onChange={(e) => setInputs({ ...inputs, fixed_costs: Number(e.target.value) })} className="dp-input tabular-nums" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-text-secondary">Expected Units</label>
                <input type="number" min="0" step="1" value={inputs.expected_units} onChange={(e) => setInputs({ ...inputs, expected_units: Number(e.target.value) })} className="dp-input tabular-nums" />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Target Profit (৳)</label>
              <input type="number" min="0" step="500" value={inputs.target_profit} onChange={(e) => setInputs({ ...inputs, target_profit: Number(e.target.value) })} className="dp-input tabular-nums" />
              {calc.is_viable && calc.target_profit > 0 && (
                <p className="mt-1 text-[11px] text-accent tabular-nums">
                  Units needed for {formatMoney(calc.target_profit)} profit: <strong>{calc.target_profit_units.toLocaleString()} units</strong>
                </p>
              )}
            </div>
          </div>

          {/* What-If Sensitivity Sliders */}
          <div className="dp-card space-y-4 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-accent" />
                <h2 className="text-sm font-bold text-text-primary">What-If Sensitivity Sliders</h2>
              </div>
              {(unitCostDelta !== 0 || fixedCostDelta !== 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setUnitCostDelta(0);
                    setFixedCostDelta(0);
                  }}
                  className="text-[11px] font-semibold text-accent hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs tabular-nums">
                <span className="text-text-secondary">Unit Cost Spike</span>
                <span className={`font-bold ${unitCostDelta > 0 ? 'text-rose-status' : unitCostDelta < 0 ? 'text-emerald-status' : 'text-text-primary'}`}>
                  {unitCostDelta > 0 ? `+${unitCostDelta}%` : `${unitCostDelta}%`} ({formatMoney(calc.unit_cost)})
                </span>
              </div>
              <input
                type="range"
                min="-20"
                max="50"
                step="1"
                value={unitCostDelta}
                onChange={(e) => setUnitCostDelta(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs tabular-nums">
                <span className="text-text-secondary">Fixed Cost Change</span>
                <span className={`font-bold ${fixedCostDelta > 0 ? 'text-rose-status' : fixedCostDelta < 0 ? 'text-emerald-status' : 'text-text-primary'}`}>
                  {fixedCostDelta > 0 ? `+${fixedCostDelta}%` : `${fixedCostDelta}%`} ({formatMoney(calc.fixed_costs)})
                </span>
              </div>
              <input
                type="range"
                min="-30"
                max="50"
                step="5"
                value={fixedCostDelta}
                onChange={(e) => setFixedCostDelta(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </div>
          </div>
        </div>

        {/* Interactive Recharts Break-Even Graph */}
        <div className="dp-card flex flex-col p-5 xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-text-primary">Break-Even Equilibrium Chart</h2>
              <p className="text-xs text-text-secondary">
                Green = Total Revenue · Red = Total Cost · Shaded Loss vs. Profit Zones
              </p>
            </div>
            {calc.is_viable && calc.warning && (
              <span className="rounded-lg border border-amber-border bg-amber-soft px-2.5 py-1 text-[11px] font-semibold text-amber-status">
                {calc.warning}
              </span>
            )}
          </div>

          <div className="h-[380px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 18, right: 20, left: 4, bottom: 12 }}>
                <defs>
                  <linearGradient id="lossZoneGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--status-rose)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--status-rose)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="profitZoneGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--status-emerald)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--status-emerald)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="units"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  stroke="var(--chart-axis)"
                  fontSize={11}
                  label={{ value: 'Units Sold', position: 'insideBottom', offset: -6, fill: 'var(--chart-axis)', fontSize: 11 }}
                />
                <YAxis
                  stroke="var(--chart-axis)"
                  fontSize={11}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--chart-tooltip-bg)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                  }}
                  formatter={(value, name) => [formatMoney(value), name]}
                  labelFormatter={(u) => `${Number(u).toLocaleString()} units`}
                />
                <Area type="monotone" dataKey="lossGap" stroke="none" fill="url(#lossZoneGrad)" name="Loss Zone" connectNulls />
                <Area type="monotone" dataKey="profitGap" stroke="none" fill="url(#profitZoneGrad)" name="Profit Zone" connectNulls />
                <Line type="monotone" dataKey="revenue" stroke="var(--status-emerald)" strokeWidth={2.5} dot={false} name="Total Revenue" />
                <Line type="monotone" dataKey="totalCost" stroke="var(--status-rose)" strokeWidth={2.5} dot={false} name="Total Cost" />
                <ReferenceLine
                  x={calc.expected_units}
                  stroke="var(--status-amber)"
                  strokeDasharray="5 4"
                  label={{ value: `Expected (${calc.expected_units})`, position: 'top', fill: 'var(--status-amber)', fontSize: 10 }}
                />
                {calc.is_viable && calc.break_even_units !== null && (
                  <ReferenceDot
                    x={calc.break_even_units}
                    y={calc.break_even_revenue}
                    r={6}
                    fill="var(--accent)"
                    stroke="var(--bg-surface)"
                    strokeWidth={2}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-text-secondary">
            <span>
              Worked Example Check: Cost ৳50, Fixed ৳10,000, Sell ৳60, Units 97 → Net Loss −৳9,030 (BE 1,000 units)
            </span>
            <button
              type="button"
              onClick={() => setInputs((prev) => ({ ...prev, selling_price: 100 }))}
              className="font-semibold text-accent hover:underline"
            >
              Try Selling Price ৳100 → BE 200 units
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
