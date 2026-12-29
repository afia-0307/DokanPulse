import { useState } from 'react';
import { Copy, Check, Mail, MessageCircle } from 'lucide-react';
import { Modal } from './Modal.jsx';
import { TONE_TEMPLATES } from '../services/triageEngine.js';
import { buildSafeMailto, buildSafeWhatsAppUrl } from '../services/exportCsv.js';

const TONES = [
  { id: 'polite', label: 'Polite' },
  { id: 'empathetic', label: 'Empathetic' },
  { id: 'firm', label: 'Firm' },
  { id: 'final', label: 'Final Notice' },
];

export function ToneComposer({ open, onClose, type = 'overdue', context = {}, contactEmail = '', contactPhone = '', onSent }) {
  const [tone, setTone] = useState('polite');
  const [lang, setLang] = useState('en');
  const [customBody, setCustomBody] = useState(null);
  const [copied, setCopied] = useState(false);

  const generatedBody = (() => {
    const tpl = TONE_TEMPLATES[type]?.[tone]?.[lang];
    return typeof tpl === 'function' ? tpl(context) : '';
  })();
  const body = customBody !== null ? customBody : generatedBody;

  const selectTone = (next) => {
    setTone(next);
    setCustomBody(null);
    setCopied(false);
  };
  const selectLang = (next) => {
    setLang(next);
    setCustomBody(null);
    setCopied(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  const subject =
    type === 'overdue'
      ? `Payment Reminder — ${context.invoice || 'Invoice'}`
      : type === 'complaint'
        ? `Update on your message — ${context.category || 'Support'}`
        : `Following up — ${context.interest || 'Meghna Craft & Supply'}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Smart Message Composer"
      subtitle="4 tone presets · EN / বাংলা templates · Sanitized Mail & WhatsApp draft links"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {TONES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTone(t.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  tone === t.id
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-border-subtle bg-elevated text-text-secondary hover:border-border-strong'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg border border-border-subtle bg-elevated p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => selectLang('en')}
              className={`rounded-md px-2.5 py-1 ${lang === 'en' ? 'bg-accent text-accent-ink' : 'text-text-muted'}`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => selectLang('bn')}
              className={`rounded-md px-2.5 py-1 ${lang === 'bn' ? 'bg-accent text-accent-ink' : 'text-text-muted'}`}
            >
              বাংলা
            </button>
          </div>
        </div>

        <textarea
          rows={5}
          value={body}
          onChange={(e) => setCustomBody(e.target.value)}
          className="dp-input resize-y leading-relaxed"
          aria-label="Draft message body"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleCopy} className="dp-btn-secondary">
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-status" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
            <a
              href={buildSafeMailto(contactEmail, subject, body)}
              className="dp-btn-secondary"
              target="_blank"
              rel="noreferrer"
            >
              <Mail className="h-3.5 w-3.5" />
              Email Draft
            </a>
            <a
              href={buildSafeWhatsAppUrl(contactPhone, body)}
              className="dp-btn-secondary"
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-status" />
              WhatsApp Web
            </a>
          </div>
          {onSent && (
            <button
              type="button"
              onClick={() => {
                onSent(body);
                onClose();
              }}
              className="dp-btn-primary"
            >
              Mark Sent / Save
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
