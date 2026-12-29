import { useState } from 'react';
import { ChevronDown, ChevronUp, Lock } from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleBadge } from '../components/Badges.jsx';

export function History() {
  const { activity_logs = [] } = useData();
  const { can } = useAuth();
  const [openId, setOpenId] = useState(null);

  if (!can.viewAudit) {
    return (
      <div className="dp-card mx-auto max-w-lg p-8 text-center">
        <Lock className="mx-auto h-8 w-8 text-rose-status" />
        <h1 className="mt-3 text-lg font-bold text-text-primary">Audit Logs Restricted</h1>
        <p className="mt-1 text-xs text-text-secondary">
          Only <strong>admin</strong> and <strong>manager</strong> roles may inspect before/after JSON audit history.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">Audit History &amp; Diffs</h1>
        <p className="mt-0.5 text-sm text-text-secondary">Immutable activity log with expandable before/after JSON payloads</p>
      </div>

      <div className="space-y-2.5">
        {activity_logs.map((log) => {
          const isOpen = openId === log.id;
          const hasDiff = Boolean(log.before_json || log.after_json);
          return (
            <div key={log.id} className="dp-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent">
                      {log.action}
                    </span>
                    <span className="text-xs font-bold text-text-primary">{log.summary}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-text-muted tabular-nums">
                    <span>{log.actor_name || 'System'}</span>
                    <RoleBadge role={log.actor_role || 'viewer'} />
                    <span>· {new Date(log.created_at).toLocaleString()}</span>
                  </div>
                </div>
                {hasDiff && (
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : log.id)}
                    className="dp-btn-secondary px-2.5 py-1 text-xs"
                  >
                    JSON Diff
                    {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                )}
              </div>

              {isOpen && hasDiff && (
                <div className="mt-3 grid gap-3 border-t border-border-subtle pt-3 md:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase text-text-muted">Before</div>
                    <pre className="max-h-40 overflow-auto rounded-lg bg-elevated p-2.5 font-mono text-[11px] text-text-secondary">
                      {JSON.stringify(log.before_json || {}, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase text-text-muted">After</div>
                    <pre className="max-h-40 overflow-auto rounded-lg bg-elevated p-2.5 font-mono text-[11px] text-emerald-status">
                      {JSON.stringify(log.after_json || {}, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
