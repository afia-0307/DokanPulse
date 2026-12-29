import { ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { RoleBadge } from '../components/Badges.jsx';

export function Profile() {
  const { profile, role, isLiveSupabase, switchDemoRole, demoUsers } = useAuth();

  const matrix = [
    { role: 'admin', perms: 'Full access, user roles, settings, obligations, audit history & demo reset' },
    { role: 'manager', perms: 'Operational CRUD, apply catalog prices, resolve CRITICAL complaints, CSV export' },
    { role: 'staff', perms: 'Create invoices, record payments, adjust stock, manage leads & draft complaint replies' },
    { role: 'viewer', perms: 'Read-only access to authorized dashboard KPIs and records' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">Profile &amp; Access Control</h1>
        <p className="mt-0.5 text-sm text-text-secondary">
          Default-deny RBAC enforced in both React UI guards and Supabase Postgres RLS policies
        </p>
      </div>

      <section className="dp-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <User className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-text-primary">{profile?.full_name || 'Guest'}</h2>
              <RoleBadge role={role} />
            </div>
            <p className="text-xs text-text-muted">{profile?.email || 'No email'}</p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary">
          <ShieldCheck className="h-4 w-4 text-accent" />
          {isLiveSupabase ? 'Supabase Auth Session' : 'Local Demo RBAC Simulator'}
        </div>
      </section>

      {!isLiveSupabase && (
        <section className="dp-card p-5">
          <h2 className="text-sm font-bold text-text-primary">Switch Demo Role (Test RBAC Guards)</h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            Since Supabase <code>.env</code> is not yet connected, switch between all 4 roles below to test UI &amp; action permissions live.
          </p>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(demoUsers).map(([key, u]) => (
              <button
                key={key}
                type="button"
                onClick={() => switchDemoRole(key)}
                className={`rounded-xl border p-3 text-left transition ${
                  role === key ? 'border-accent bg-accent-soft' : 'border-border-subtle bg-elevated hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-text-primary">{u.full_name}</span>
                  <RoleBadge role={key} />
                </div>
                <div className="mt-1 truncate text-[11px] text-text-muted">{u.email}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="dp-card overflow-hidden">
        <div className="border-b border-border-subtle px-5 py-3.5 text-sm font-bold text-text-primary">
          Role Permission Matrix
        </div>
        <div className="divide-y divide-border-subtle">
          {matrix.map((m) => (
            <div key={m.role} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <RoleBadge role={m.role} />
              <span className="flex-1 text-text-secondary sm:ml-4">{m.perms}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
