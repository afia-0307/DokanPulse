import { Award, CheckCircle2, TrendingUp } from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { RoleBadge } from '../components/Badges.jsx';

export function Team() {
  const { team = [] } = useData();
  const { formatMoney } = useCurrency();
  const sorted = [...team].sort((a, b) => b.actions - a.actions);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">Team &amp; Leaderboard</h1>
        <p className="mt-0.5 text-sm text-text-secondary">
          Operational activity, collections &amp; complaint resolutions (fictional Meghna Craft &amp; Supply staff)
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {sorted.map((member, idx) => (
          <div key={member.id} className="dp-card flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-sm font-extrabold text-accent tabular-nums">
                #{idx + 1}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-text-primary">{member.name}</h2>
                  <RoleBadge role={member.role} />
                </div>
                <p className="text-xs text-text-muted">{member.title}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 text-right text-xs tabular-nums">
              <div>
                <div className="flex items-center justify-end gap-1 text-[10px] text-text-muted"><Award className="h-3 w-3" /> Actions</div>
                <div className="font-bold text-text-primary">{member.actions}</div>
              </div>
              <div>
                <div className="flex items-center justify-end gap-1 text-[10px] text-text-muted"><CheckCircle2 className="h-3 w-3" /> Closed</div>
                <div className="font-bold text-emerald-status">{member.resolved}</div>
              </div>
              <div>
                <div className="flex items-center justify-end gap-1 text-[10px] text-text-muted"><TrendingUp className="h-3 w-3" /> Cash</div>
                <div className="font-bold text-accent">{formatMoney(member.collected, { compact: true })}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
