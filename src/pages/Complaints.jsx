import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Heart,
  Lock,
  MessageSquarePlus,
  ReceiptText,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { triageMessage } from '../services/triageEngine.js';
import { downloadCsv } from '../services/exportCsv.js';
import { StatusBadge } from '../components/Badges.jsx';
import { Modal } from '../components/Modal.jsx';
import { ToneComposer } from '../components/ToneComposer.jsx';

export function Complaints() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { messages, logMessage, updateMessage, issueRefundCreditNote, toggleFavorite } = useData();
  const { can } = useAuth();

  const [filter, setFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);
  const [addOpenManual, setAddOpenManual] = useState(false);
  const addOpen = addOpenManual || (searchParams.get('add') === '1' && can.editOps);
  const setAddOpen = (open) => {
    setAddOpenManual(open);
    if (!open && searchParams.get('add') === '1') setSearchParams({}, { replace: true });
  };
  const [customerLabel, setCustomerLabel] = useState('');
  const [channel, setChannel] = useState('WhatsApp');
  const [msgText, setMsgText] = useState('');
  const [composerMsg, setComposerMsg] = useState(null);
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundAmount, setRefundAmount] = useState('500');
  const [draftEdits, setDraftEdits] = useState({});

  const livePreview = useMemo(() => (msgText.trim() ? triageMessage(msgText) : null), [msgText]);

  const filtered = useMemo(() => {
    return messages
      .filter((m) => !m.archived_at)
      .filter((m) => {
        if (filter === 'COMPLAINT') return m.classification === 'COMPLAINT';
        if (filter === 'CRITICAL') return m.priority === 'CRITICAL';
        if (filter === 'QUESTION') return m.classification === 'QUESTION';
        if (filter === 'PRAISE') return m.classification === 'PRAISE';
        return true;
      });
  }, [messages, filter]);

  const handleLogMessage = async (e) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    await logMessage({ customer_label: customerLabel || 'Demo Customer', channel, message_text: msgText });
    setCustomerLabel('');
    setMsgText('');
    setAddOpen(false);
  };

  const handleExport = () => {
    downloadCsv('dokanpulse-complaints.csv', filtered, [
      { label: 'Customer', key: 'customer_label' },
      { label: 'Channel', key: 'channel' },
      { label: 'Message', key: 'message_text' },
      { label: 'Classification', key: 'classification' },
      { label: 'Category', key: 'category' },
      { label: 'Priority', key: 'priority' },
      { label: 'Confidence %', key: 'confidence' },
      { label: 'Engine', key: 'triage_engine' },
      { label: 'Status', key: 'resolution_status' },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Customer Complaint Desk &amp; Triage
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Zero-key offline weighted triage (EN + বাংলা + Banglish) · Explainable &ldquo;Why Flagged?&rdquo; Inspector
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
              <MessageSquarePlus className="h-4 w-4" />
              Log &amp; Triage Message
            </button>
          )}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {['ALL', 'COMPLAINT', 'CRITICAL', 'QUESTION', 'PRAISE'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              filter === tab
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface text-text-secondary hover:border-border-strong'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Messages Feed */}
      <div className="space-y-4">
        {filtered.map((m) => {
          const isExpanded = expandedId === m.id;
          const signals = m.matched_signals_json || {};
          const draftValue = draftEdits[m.id] !== undefined ? draftEdits[m.id] : m.draft_reply || '';
          const lockedForStaff = m.priority === 'CRITICAL' && !can.resolveCritical;

          return (
            <article key={m.id} className="dp-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFavorite('messages', m.id)}
                      aria-label="Toggle favourite message"
                      className={m.is_favorite ? 'text-rose-status' : 'text-text-muted hover:text-text-primary'}
                    >
                      <Heart className="h-3.5 w-3.5" fill={m.is_favorite ? 'currentColor' : 'none'} />
                    </button>
                    <span className="text-sm font-bold text-text-primary">{m.customer_label}</span>
                    <span className="rounded bg-elevated px-2 py-0.5 text-[10px] font-semibold text-text-secondary">
                      {m.channel}
                    </span>
                    <StatusBadge status={m.classification} />
                    <StatusBadge status={m.priority} labelOverride={`${m.priority} Priority`} />
                    <StatusBadge status={m.resolution_status} />
                  </div>
                  <p className="mt-2.5 rounded-xl border border-border-subtle bg-elevated px-3.5 py-2.5 text-sm leading-relaxed text-text-primary">
                    {m.message_text}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-text-muted tabular-nums">
                    <span>Category: <strong className="text-text-secondary">{m.category}</strong></span>
                    <span>Confidence: <strong className="text-text-secondary">{Math.round(m.confidence)}%</strong></span>
                    <span className="inline-flex items-center gap-1 rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px]">
                      <Cpu className="h-3 w-3 text-accent" />
                      {m.triage_engine || 'RULE_BASED'}
                    </span>
                  </div>
                </div>

                {/* Expandable Explainable Triage Inspector Toggle */}
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : m.id)}
                  className="dp-btn-secondary px-2.5 py-1.5 text-xs"
                >
                  Why Flagged?
                  {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>

              {/* Explainable Triage Inspector */}
              {isExpanded && (
                <div className="mt-3 rounded-xl border border-border-strong bg-elevated p-3.5 text-xs">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-bold text-text-primary">Explainable Triage Inspector</span>
                    <span className="font-mono text-[11px] text-accent">Score: {signals.score ?? '—'} · {Math.round(m.confidence)}% confidence</span>
                  </div>
                  <div className="mb-2.5 h-2 w-full overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(m.confidence)}%` }} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="text-text-muted">Matched keywords:</span>
                    {(signals.keywords || []).length > 0 ? (
                      signals.keywords.map((kw) => (
                        <span key={kw} className="rounded-md border border-amber-border bg-amber-soft px-2 py-0.5 font-semibold text-amber-status">
                          {kw}
                        </span>
                      ))
                    ) : (
                      <span className="text-text-secondary">None (default fallback)</span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="text-text-muted">Negation checks:</span>
                    {(signals.negations || []).length > 0 ? (
                      signals.negations.map((neg) => (
                        <span key={neg} className="rounded-md border border-sky-border bg-sky-soft px-2 py-0.5 font-semibold text-sky-status">
                          {neg}
                        </span>
                      ))
                    ) : (
                      <span className="text-text-secondary">No negations detected</span>
                    )}
                  </div>
                </div>
              )}

              {/* Editable Draft Reply & Actions */}
              <div className="mt-4 space-y-2.5 border-t border-border-subtle pt-3.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Draft Reply ({m.reply_status})
                </label>
                <textarea
                  rows={2}
                  disabled={!can.editOps}
                  value={draftValue}
                  onChange={(e) => setDraftEdits((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  className="dp-input text-xs leading-relaxed"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {can.editOps && (
                      <button
                        type="button"
                        onClick={() =>
                          updateMessage(m.id, { draft_reply: draftValue, reply_status: 'SENT' }, 'Draft reply saved & marked sent')
                        }
                        className="dp-btn-primary px-3 py-1.5 text-xs"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Save &amp; Mark Sent
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setComposerMsg(m)}
                      className="dp-btn-secondary px-3 py-1.5 text-xs"
                    >
                      Tone Composer
                    </button>
                    {can.manage && m.is_complaint && m.resolution_status !== 'CREDIT_ISSUED' && (
                      <button
                        type="button"
                        onClick={() => setRefundTarget(m)}
                        className="dp-btn-secondary px-3 py-1.5 text-xs text-accent"
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        Issue Refund Credit Note
                      </button>
                    )}
                  </div>

                  {can.editOps && (
                    <div className="flex items-center gap-2">
                      {lockedForStaff && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-status" title="Manager or Admin required to close CRITICAL complaints">
                          <Lock className="h-3 w-3" />
                          Manager lock
                        </span>
                      )}
                      <select
                        value={m.resolution_status}
                        onChange={(e) =>
                          updateMessage(m.id, { resolution_status: e.target.value }, `Status updated to ${e.target.value}`)
                        }
                        className="dp-input w-36 py-1 text-xs"
                        aria-label="Resolution status"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="IN_PROGRESS">IN_PROGRESS</option>
                        <option value="RESOLVED" disabled={lockedForStaff}>RESOLVED</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Log & Triage New Message Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Log & Triage Incoming Message"
        subtitle="Test English, বাংলা, or Banglish phrases (broken, bhanga, ভাঙা, দেরি, ফেরত, রিপ্লাই দেয় না...)"
      >
        <form onSubmit={handleLogMessage} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Customer Label</label>
              <input value={customerLabel} onChange={(e) => setCustomerLabel(e.target.value)} placeholder="e.g. Demo Customer 5" className="dp-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Channel</label>
              <select value={channel} onChange={(e) => setChannel(e.target.value)} className="dp-input">
                <option>WhatsApp</option>
                <option>Facebook</option>
                <option>SMS</option>
                <option>Email</option>
                <option>Phone</option>
                <option>In-Store</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Customer Message</label>
            <textarea
              required
              rows={3}
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Paste any EN, বাংলা, or Banglish message..."
              className="dp-input"
            />
          </div>

          {livePreview && (
            <div className="rounded-xl border border-border-strong bg-elevated p-3 text-xs">
              <div className="mb-1.5 flex items-center gap-2">
                <ShieldAlert className="h-3.5 w-3.5 text-accent" />
                <span className="font-bold text-text-primary">Instant Offline Triage Preview</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={livePreview.classification} />
                <StatusBadge status={livePreview.priority} />
                <span className="text-text-secondary">{livePreview.category} ({livePreview.confidence}%)</span>
              </div>
              {livePreview.matched_signals_json.keywords.length > 0 && (
                <div className="mt-1.5 text-[11px] text-text-muted">
                  Signals: {livePreview.matched_signals_json.keywords.join(', ')}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className="dp-btn-secondary">Cancel</button>
            <button type="submit" className="dp-btn-primary">Log &amp; Save</button>
          </div>
        </form>
      </Modal>

      {/* Refund Credit Note Modal */}
      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Issue Refund Credit Note"
        subtitle={`Creates a linked Credit Note invoice for ${refundTarget?.customer_label || ''}`}
        size="sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!refundTarget) return;
            await issueRefundCreditNote(refundTarget.id, Number(refundAmount), `Refund for: ${refundTarget.category}`);
            setRefundTarget(null);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Refund Amount (BDT)</label>
            <input type="number" min="1" step="0.01" required value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} className="dp-input tabular-nums" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRefundTarget(null)} className="dp-btn-secondary">Cancel</button>
            <button type="submit" className="dp-btn-primary">Issue Credit Note</button>
          </div>
        </form>
      </Modal>

      <ToneComposer
        open={Boolean(composerMsg)}
        onClose={() => setComposerMsg(null)}
        type="complaint"
        context={{
          customer: composerMsg?.customer_label || '',
          category: composerMsg?.category || 'Issue',
        }}
        onSent={(body) =>
          composerMsg &&
          updateMessage(composerMsg.id, { draft_reply: body, reply_status: 'SENT' }, 'Reply drafted via Tone Composer')
        }
      />
    </div>
  );
}
