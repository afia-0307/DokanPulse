export function KpiCard({ title, value, subtitle, icon: Icon, tone = 'default', action }) {
  const toneIconClass = {
    default: 'bg-accent-soft text-accent',
    emerald: 'bg-emerald-soft text-emerald-status',
    rose: 'bg-rose-soft text-rose-status',
    amber: 'bg-amber-soft text-amber-status',
    sky: 'bg-sky-soft text-sky-status',
  };
  const toneValueClass = {
    default: 'text-text-primary',
    emerald: 'text-emerald-status',
    rose: 'text-rose-status',
    amber: 'text-amber-status',
    sky: 'text-sky-status',
  };

  return (
    <div className="dp-card flex flex-col justify-between gap-3 p-4 transition-colors hover:border-border-strong">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">{title}</span>
        {Icon && (
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${toneIconClass[tone] || toneIconClass.default}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
      </div>
      <div>
        <div className={`text-2xl font-bold tracking-tight tabular-nums ${toneValueClass[tone] || toneValueClass.default}`}>
          {value}
        </div>
        {subtitle && <p className="mt-1 text-xs text-text-secondary tabular-nums">{subtitle}</p>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
