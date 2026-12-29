import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  Heart,
  MessageSquare,
  PhoneCall,
  Plus,
  TrendingDown,
  Users,
} from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { computeLeadStatus, summarizeLeads } from '../services/leadMath.js';
import { getTodayISO } from '../services/invoiceMath.js';
import { downloadCsv } from '../services/exportCsv.js';
import { KpiCard } from '../components/KpiCard.jsx';
import { StatusBadge } from '../components/Badges.jsx';
import { Modal } from '../components/Modal.jsx';
import { ToneComposer } from '../components/ToneComposer.jsx';

const STAGES = ['NEW', 'CONTACTED', 'INTERESTED', 'FOLLOW_UP_NEEDED', 'WON', 'LOST'];
const SOURCES = ['Walk-in', 'Facebook', 'Phone', 'Referral'];

function plusDaysISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return getTodayISO(d);
}

export function Leads() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { leads, products, createLead, updateLead, convertLeadToInvoice, toggleFavorite } = useData();
  const { formatMoney } = useCurrency();
  const { can } = useAuth();

  const [addOpenManual, setAddOpenManual] = useState(false);
  const addOpen = addOpenManual || (searchParams.get('add') === '1' && can.editOps);
  const setAddOpen = (open) => {
    setAddOpenManual(open);
    if (!open && searchParams.get('add') === '1') setSearchParams({}, { replace: true });
  };
  const [filter, setFilter] = useState('ALL');
  const [composerLead, setComposerLead] = useState(null);

  const [form, setForm] = useState({
    name: '',
    contact_label: '',
    product_id: '',
    interest_note: '',
    estimated_value: 2500,
    source: 'Facebook',
    stage: 'NEW',
    last_contact_date: getTodayISO(),
    next_follow_up_date: plusDaysISO(2),
    notes: '',
  });

  const summary = useMemo(() => summarizeLeads(leads), [leads]);
  const enriched = useMemo(() => {
    return leads
      .filter((l) => !l.archived_at)
      .map((l) => ({ ...l, ...computeLeadStatus(l) }))
      .filter((l) => {
        if (filter === 'DUE') return l.is_follow_up_due;
        if (filter === 'WON') return l.stage === 'WON';
        if (filter === 'OPEN') return !l.is_closed;
        return true;
      });
  }, [leads, filter]);

  const handleMarkContacted = (lead) => {
    updateLead(
      lead.id,
      {
        stage: lead.stage === 'NEW' || lead.stage === 'FOLLOW_UP_NEEDED' ? 'CONTACTED' : lead.stage,
        last_contact_date: getTodayISO(),
        next_follow_up_date: plusDaysISO(4),
      },
      'Marked contacted today',
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const ok = await createLead({
      ...form,
      product_id: form.product_id || null,
      estimated_value: Number(form.estimated_value || 0),
    });
    if (ok) {
      setAddOpen(false);
      setForm({
        name: '',
        contact_label: '',
        product_id: '',
        interest_note: '',
        estimated_value: 2500,
        source: 'Facebook',
        stage: 'NEW',
        last_contact_date: getTodayISO(),
        next_follow_up_date: plusDaysISO(2),
        notes: '',
      });
    }
  };

  const handleExport = () => {
    downloadCsv('dokanpulse-leads.csv', enriched, [
      { label: 'Lead', key: 'name' },
      { label: 'Stage', key: 'stage' },
      { label: 'Source', key: 'source' },
      { label: 'Interest', key: 'interest_note' },
      { label: 'Est Value (BDT)', key: 'estimated_value' },
      { label: 'Last Contact', key: 'last_contact_date' },
      { label: 'Next Follow-Up', key: 'next_follow_up_date' },
      { label: 'Follow-Up Due', value: (l) => (l.is_follow_up_due ? 'YES' : 'NO') },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Sales &amp; Lead Follow-Up CRM
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Auto-flags leads due today or untouched for 3+ days · 1-click Convert WON → Draft Invoice
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can.exportCsv && (
            <button type="button" onClick={handleExport} className="dp-btn-secondary">
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          )}
          {can.editOps && (
            <button type="button" onClick={() => setAddOpen(true)} className="dp-btn-primary">
              <Plus className="h-4 w-4" />
              New Lead
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Total Leads" value={summary.total_leads} subtitle={`Pipeline ${formatMoney(summary.pipeline_value)}`} icon={Users} />
        <KpiCard title="Follow Up Today / Overdue" value={summary.follow_up_due_count} subtitle="Due today or ≥ 3 days idle" icon={Clock} tone={summary.follow_up_due_count > 0 ? 'amber' : 'emerald'} />
        <KpiCard title="Contacted (On Track)" value={summary.contacted_count} subtitle={`${summary.won_count} won · ${summary.lost_count} lost`} icon={CheckCircle2} tone="emerald" />
        <KpiCard title="Revenue at Risk" value={formatMoney(summary.revenue_at_risk)} subtitle="Value of overdue follow-ups" icon={TrendingDown} tone={summary.revenue_at_risk > 0 ? 'rose' : 'emerald'} />
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'ALL', label: 'All Leads' },
          { id: 'DUE', label: 'Follow Up Due' },
          { id: 'OPEN', label: 'Active Pipeline' },
          { id: 'WON', label: 'Won' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              filter === tab.id
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface text-text-secondary hover:border-border-strong'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lead Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        {enriched.map((lead) => (
          <div key={lead.id} className="dp-card flex flex-col justify-between gap-4 p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleFavorite('leads', lead.id)}
                    aria-label="Toggle favourite lead"
                    className={lead.is_favorite ? 'text-rose-status' : 'text-text-muted hover:text-text-primary'}
                  >
                    <Heart className="h-3.5 w-3.5" fill={lead.is_favorite ? 'currentColor' : 'none'} />
                  </button>
                  <h2 className="text-sm font-bold text-text-primary">{lead.name}</h2>
                </div>
                {lead.is_follow_up_due ? (
                  <StatusBadge status="FOLLOW_UP_DUE" />
                ) : (
                  <StatusBadge status={lead.stage === 'WON' ? 'WON' : lead.stage === 'LOST' ? 'LOST' : 'OK'} labelOverride={lead.stage} />
                )}
              </div>

              <div className="mt-1.5 text-xs text-text-secondary">{lead.interest_note}</div>

              <div className="mt-3 flex items-center justify-between rounded-xl border border-border-subtle bg-elevated px-3 py-2 text-xs tabular-nums">
                <div>
                  <span className="text-text-muted">Value: </span>
                  <strong className="text-text-primary">{formatMoney(lead.estimated_value)}</strong>
                </div>
                <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-text-secondary">
                  {lead.source}
                </span>
              </div>

              <div className="mt-2.5 space-y-1 text-[11px] text-text-muted tabular-nums">
                <div>Last contact: {lead.last_contact_date || 'Never'} {lead.days_since_contact !== null ? `(${lead.days_since_contact}d ago)` : ''}</div>
                <div>Next follow-up: {lead.next_follow_up_date || 'Not set'}</div>
                {lead.due_reason && <div className="font-semibold text-amber-status">{lead.due_reason}</div>}
              </div>

              {can.editOps && (
                <div className="mt-3">
                  <select
                    value={lead.stage}
                    onChange={(e) => updateLead(lead.id, { stage: e.target.value }, `Moved stage to ${e.target.value}`)}
                    className="dp-input py-1.5 text-xs"
                    aria-label="Lead stage"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-3">
              {can.editOps && !lead.is_closed && (
                <button type="button" onClick={() => handleMarkContacted(lead)} className="dp-btn-primary flex-1 px-2.5 py-1.5 text-xs">
                  <PhoneCall className="h-3.5 w-3.5" />
                  Mark Contacted Today
                </button>
              )}
              <button
                type="button"
                onClick={() => setComposerLead(lead)}
                className="dp-btn-secondary px-2 py-1.5 text-xs"
                title="Draft follow-up message"
                aria-label="Draft follow-up message"
              >
                <MessageSquare className="h-3.5 w-3.5" />
              </button>
              {can.editOps && !lead.converted_invoice_id && (lead.stage === 'WON' || lead.stage === 'INTERESTED') && (
                <button
                  type="button"
                  onClick={() => convertLeadToInvoice(lead.id)}
                  className="dp-btn-secondary w-full px-2.5 py-1.5 text-xs text-accent"
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  Convert to Draft Invoice
                </button>
              )}
              {lead.converted_invoice_id && (
                <span className="w-full text-center text-[11px] font-semibold text-emerald-status">
                  ✓ Converted to draft invoice
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Lead Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Sales Lead">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Lead / Buyer Name</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Dhaka Design Co." className="dp-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Contact Label</label>
              <input value={form.contact_label} onChange={(e) => setForm({ ...form, contact_label: e.target.value })} placeholder="buyer@example.test" className="dp-input" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Product Interest</label>
              <select value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} className="dp-input">
                <option value="">General</option>
                {products.filter((p) => !p.archived_at).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Estimated Value (৳)</label>
              <input type="number" min="0" value={form.estimated_value} onChange={(e) => setForm({ ...form, estimated_value: e.target.value })} className="dp-input tabular-nums" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Interest Note</label>
            <input value={form.interest_note} onChange={(e) => setForm({ ...form, interest_note: e.target.value })} placeholder="e.g. Needs 80 craft folders next week" className="dp-input" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Source</label>
              <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="dp-input">
                {SOURCES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Last Contact</label>
              <input type="date" value={form.last_contact_date} onChange={(e) => setForm({ ...form, last_contact_date: e.target.value })} className="dp-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Next Follow-Up</label>
              <input type="date" value={form.next_follow_up_date} onChange={(e) => setForm({ ...form, next_follow_up_date: e.target.value })} className="dp-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="dp-btn-secondary">Cancel</button>
            <button type="submit" className="dp-btn-primary">Save Lead</button>
          </div>
        </form>
      </Modal>

      <ToneComposer
        open={Boolean(composerLead)}
        onClose={() => setComposerLead(null)}
        type="followup"
        contactEmail={composerLead?.contact_label || ''}
        context={{
          name: composerLead?.name || '',
          interest: composerLead?.interest_note || 'our products',
          value: formatMoney(composerLead?.estimated_value || 0),
        }}
        onSent={() => composerLead && handleMarkContacted(composerLead)}
      />
    </div>
  );
}
