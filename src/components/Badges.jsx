import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Heart,
  ShieldAlert,
  TrendingDown,
} from 'lucide-react';

const STYLES = {
  PAID: { bg: 'bg-emerald-status/15', text: 'text-emerald-status', border: 'border-emerald-border', icon: CheckCircle2, label: 'Paid' },
  OK: { bg: 'bg-emerald-status/15', text: 'text-emerald-status', border: 'border-emerald-border', icon: CheckCircle2, label: 'OK' },
  PRAISE: { bg: 'bg-emerald-status/15', text: 'text-emerald-status', border: 'border-emerald-border', icon: Heart, label: 'Praise' },
  WON: { bg: 'bg-emerald-status/15', text: 'text-emerald-status', border: 'border-emerald-border', icon: CheckCircle2, label: 'Won' },
  RESOLVED: { bg: 'bg-emerald-status/15', text: 'text-emerald-status', border: 'border-emerald-border', icon: CheckCircle2, label: 'Resolved' },
  CREDIT_ISSUED: { bg: 'bg-sky-status/15', text: 'text-sky-status', border: 'border-sky-border', icon: CheckCircle2, label: 'Credit Issued' },
  OVERDUE: { bg: 'bg-rose-status/15', text: 'text-rose-status', border: 'border-rose-border', icon: AlertOctagon, label: 'Overdue' },
  OUT_OF_STOCK: { bg: 'bg-rose-status/15', text: 'text-rose-status', border: 'border-rose-border', icon: AlertOctagon, label: 'Out of Stock' },
  CRITICAL: { bg: 'bg-rose-status/15', text: 'text-rose-status', border: 'border-rose-border', icon: ShieldAlert, label: 'Critical' },
  COMPLAINT: { bg: 'bg-rose-status/15', text: 'text-rose-status', border: 'border-rose-border', icon: AlertOctagon, label: 'Complaint' },
  HIGH: { bg: 'bg-rose-status/15', text: 'text-rose-status', border: 'border-rose-border', icon: AlertTriangle, label: 'High' },
  LOST: { bg: 'bg-rose-status/15', text: 'text-rose-status', border: 'border-rose-border', icon: TrendingDown, label: 'Lost' },
  PARTIAL: { bg: 'bg-amber-status/15', text: 'text-amber-status', border: 'border-amber-border', icon: Clock, label: 'Partial' },
  PENDING: { bg: 'bg-amber-status/15', text: 'text-amber-status', border: 'border-amber-border', icon: Clock, label: 'Pending' },
  REORDER: { bg: 'bg-amber-status/15', text: 'text-amber-status', border: 'border-amber-border', icon: AlertTriangle, label: 'Reorder' },
  FOLLOW_UP_DUE: { bg: 'bg-amber-status/15', text: 'text-amber-status', border: 'border-amber-border', icon: Clock, label: 'Follow Up Due' },
  MEDIUM: { bg: 'bg-amber-status/15', text: 'text-amber-status', border: 'border-amber-border', icon: AlertTriangle, label: 'Medium' },
  QUESTION: { bg: 'bg-amber-status/15', text: 'text-amber-status', border: 'border-amber-border', icon: HelpCircle, label: 'Question' },
  LOW: { bg: 'bg-sky-status/15', text: 'text-sky-status', border: 'border-sky-border', icon: Clock, label: 'Low' },
  OPEN: { bg: 'bg-amber-status/15', text: 'text-amber-status', border: 'border-amber-border', icon: Clock, label: 'Open' },
  IN_PROGRESS: { bg: 'bg-sky-status/15', text: 'text-sky-status', border: 'border-sky-border', icon: Clock, label: 'In Progress' },
};

export function StatusBadge({ status, labelOverride, className = '' }) {
  const key = String(status || '').toUpperCase();
  const cfg = STYLES[key] || {
    bg: 'bg-elevated',
    text: 'text-text-secondary',
    border: 'border-border-subtle',
    icon: Clock,
    label: status || 'Status',
  };
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap ${cfg.bg} ${cfg.text} ${cfg.border} ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
}

export function RoleBadge({ role }) {
  const map = {
    admin: 'bg-accent-soft text-accent border-accent/30',
    manager: 'bg-sky-soft text-sky-status border-sky-border',
    staff: 'bg-amber-soft text-amber-status border-amber-border',
    viewer: 'bg-elevated text-text-secondary border-border-subtle',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
        map[role] || map.viewer
      }`}
    >
      {role || 'unassigned'}
    </span>
  );
}
