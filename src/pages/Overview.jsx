import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calculator,
  FileSpreadsheet,
  MessageSquareWarning,
  Package,
  Printer,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useData } from '../context/DataContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { computeBusinessHealth } from '../services/healthScore.js';
import { KpiCard } from '../components/KpiCard.jsx';
import { StatusBadge } from '../components/Badges.jsx';

export function Overview() {
  const navigate = useNavigate();
  const { invoices, products, pricing_scenarios, leads, messages, settings } = useData();
  const { formatMoney } = useCurrency();
  const { t } = useI18n();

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

  const { invoices: invSum, inventory: stockSum, leads: leadSum } = health.summaries;

  // Cash flow trend visual combining baseline seeded history + live totals
  const cashTrend = [
    { month: 'Aug', collected: 28000, obligations: 52000 },
    { month: 'Sep', collected: 35000, obligations: 52000 },
    { month: 'Oct', collected: 41000, obligations: 54000 },
    { month: 'Nov', collected: 39000, obligations: 55000 },
    { month: 'Dec', collected: invSum.cash_on_hand, obligations: invSum.total_obligations },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Operations Command Center
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            {settings.business_name} · Live 30-second health snapshot across cash, stock, pricing, leads &amp; complaints
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate('/briefing')} className="dp-btn-secondary">
            <Printer className="h-4 w-4" />
            {t('printBriefing')}
          </button>
          <button type="button" onClick={() => navigate('/invoices?add=1')} className="dp-btn-primary">
            <FileSpreadsheet className="h-4 w-4" />
            New Invoice
          </button>
        </div>
      </div>

      {/* Top Strip: Business Health Score + 4 Quick KPIs */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Weighted Health Score */}
        <div className="dp-card flex flex-col justify-between p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                {t('healthScore')}
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-4xl font-extrabold tracking-tight tabular-nums text-text-primary">
                  {health.score}
                </span>
                <span className="text-sm font-medium text-text-muted">/ 100</span>
              </div>
            </div>
            <StatusBadge
              status={health.status === 'critical' ? 'CRITICAL' : health.status === 'warning' ? 'REORDER' : 'OK'}
              labelOverride={health.grade}
            />
          </div>

          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-elevated">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                health.status === 'critical'
                  ? 'bg-rose-status'
                  : health.status === 'warning'
                    ? 'bg-amber-status'
                    : 'bg-emerald-status'
              }`}
              style={{ width: `${health.score}%` }}
            />
          </div>

          <div className="mt-4 grid grid-cols-5 gap-1.5 text-center">
            {health.breakdown.map((b) => (
              <button
                key={b.key}
                type="button"
                onClick={() => navigate(b.route)}
                className="rounded-lg border border-border-subtle bg-elevated p-1.5 transition hover:border-border-strong"
                title={`${b.label}: ${b.score}/100 (weight ${b.weight}%)`}
              >
                <div className="text-[11px] font-bold tabular-nums text-text-primary">{b.score}</div>
                <div className="text-[9px] font-medium text-text-muted">
                  {{ cash: 'Cash', inventory: 'Stock', pricing: 'Price', leads: 'Leads', complaints: 'Desk' }[b.key] || b.label}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 4 Core Module KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8 lg:grid-cols-4">
          <KpiCard
            title={t('overdueAmount')}
            value={formatMoney(invSum.overdue_amount)}
            subtitle={`${invSum.overdue_count} overdue · Paid ${formatMoney(invSum.total_paid)}`}
            icon={Wallet}
            tone={invSum.overdue_amount > 0 ? 'rose' : 'emerald'}
            action={
              <button type="button" onClick={() => navigate('/invoices')} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                View invoices <ArrowRight className="h-3 w-3" />
              </button>
            }
          />
          <KpiCard
            title="Inventory Alerts"
            value={`${stockSum.needs_reorder_total} / ${stockSum.total_tracked}`}
            subtitle={`${stockSum.out_of_stock_count} out · ${stockSum.reorder_count} low · ${stockSum.healthy_count} OK`}
            icon={Package}
            tone={stockSum.out_of_stock_count > 0 ? 'rose' : stockSum.reorder_count > 0 ? 'amber' : 'emerald'}
            action={
              <button type="button" onClick={() => navigate('/inventory')} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                Restock items <ArrowRight className="h-3 w-3" />
              </button>
            }
          />
          <KpiCard
            title="Follow-Ups Due"
            value={leadSum.follow_up_due_count}
            subtitle={`${formatMoney(leadSum.revenue_at_risk)} revenue at risk`}
            icon={Users}
            tone={leadSum.follow_up_due_count > 0 ? 'amber' : 'emerald'}
            action={
              <button type="button" onClick={() => navigate('/leads')} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                Call buyers <ArrowRight className="h-3 w-3" />
              </button>
            }
          />
          <KpiCard
            title="Open Complaints"
            value={health.summaries.open_complaints_count}
            subtitle={`${health.summaries.critical_complaints_count} CRITICAL requiring action`}
            icon={MessageSquareWarning}
            tone={health.summaries.critical_complaints_count > 0 ? 'rose' : health.summaries.open_complaints_count > 0 ? 'amber' : 'emerald'}
            action={
              <button type="button" onClick={() => navigate('/complaints')} className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                Open desk <ArrowRight className="h-3 w-3" />
              </button>
            }
          />
        </div>
      </div>

      {/* Cash Runway Bar */}
      <div className="dp-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-text-primary">{t('cashRunway')}</h2>
            <p className="text-xs text-text-secondary tabular-nums">
              Cash on Hand {formatMoney(invSum.cash_on_hand)} vs Monthly Obligations {formatMoney(invSum.total_obligations)} (Rent + Salaries + Suppliers)
            </p>
          </div>
          {invSum.cash_shortfall > 0 ? (
            <StatusBadge status="OVERDUE" labelOverride={`${t('shortfall')}: ${formatMoney(invSum.cash_shortfall)}`} />
          ) : (
            <StatusBadge status="OK" labelOverride="Obligations Covered" />
          )}
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-elevated">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              invSum.cash_shortfall > 0 ? 'bg-rose-status' : 'bg-emerald-status'
            }`}
            style={{ width: `${invSum.runway_coverage_pct}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-text-muted tabular-nums">
          <span>Coverage: {invSum.runway_coverage_pct}%</span>
          <span>
            Rent {formatMoney(settings.monthly_rent)} · Salaries {formatMoney(settings.monthly_salaries)} · Suppliers {formatMoney(settings.monthly_suppliers)}
          </span>
        </div>
      </div>

      {/* Main Grid: Action Queue + Charts */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Prioritized "Do This Today" Queue */}
        <section className="dp-card flex flex-col p-5 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-status" />
              <h2 className="text-sm font-bold text-text-primary">{t('doThisToday')}</h2>
            </div>
            <span className="rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold tabular-nums text-text-secondary">
              {health.action_queue.length} priority
            </span>
          </div>

          <div className="flex-1 space-y-2.5">
            {health.action_queue.length === 0 ? (
              <div className="rounded-xl border border-emerald-border bg-emerald-soft p-5 text-center text-sm font-medium text-emerald-status">
                All systems healthy — zero urgent blockers today!
              </div>
            ) : (
              health.action_queue.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-elevated p-3 transition hover:border-border-strong"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={item.severity === 'critical' ? 'CRITICAL' : item.severity === 'warning' ? 'REORDER' : 'LOW'}
                        labelOverride={item.module}
                      />
                    </div>
                    <div className="mt-1.5 text-[13px] font-semibold text-text-primary">{item.title}</div>
                    <div className="mt-0.5 text-xs text-text-secondary">{item.impact}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(item.route)}
                    className="dp-btn-secondary shrink-0 px-3 py-1.5 text-xs"
                  >
                    {item.cta}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Cash Trend Chart + Module Breakdown Bar */}
        <div className="grid gap-5 xl:col-span-7">
          <section className="dp-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-accent" />
                <h2 className="text-sm font-bold text-text-primary">Cash vs. Monthly Obligations Trend</h2>
              </div>
              <span className="text-[11px] text-text-muted">5-month view</span>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cashTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dpCashFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" stroke="var(--chart-axis)" fontSize={11} />
                  <YAxis stroke="var(--chart-axis)" fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                    }}
                    formatter={(val) => formatMoney(val)}
                  />
                  <Area type="monotone" dataKey="obligations" name="Monthly Obligations" stroke="var(--status-rose)" strokeWidth={2} fill="none" strokeDasharray="4 4" />
                  <Area type="monotone" dataKey="collected" name="Cash on Hand" stroke="var(--accent)" strokeWidth={2.5} fill="url(#dpCashFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="dp-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-accent" />
                <h2 className="text-sm font-bold text-text-primary">Health Score Breakdown by Module</h2>
              </div>
              <span className="text-[11px] text-text-muted">Weighted 0–100</span>
            </div>
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={health.breakdown} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="var(--chart-axis)" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                    }}
                    formatter={(val) => [`${val}/100`, 'Score']}
                  />
                  <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                    {health.breakdown.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={
                          entry.score < 45
                            ? 'var(--status-rose)'
                            : entry.score < 70
                              ? 'var(--status-amber)'
                              : 'var(--status-emerald)'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
