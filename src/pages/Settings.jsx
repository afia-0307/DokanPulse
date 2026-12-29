import { useState } from 'react';
import { Lock, Moon, RotateCcw, Save, Sun } from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { Modal } from '../components/Modal.jsx';

export function Settings() {
  const { settings, updateSettings, resetDemoData } = useData();
  const { theme, setTheme } = useTheme();
  const { currency, setCurrency, setUsdRate } = useCurrency();
  const { lang, setLang } = useI18n();
  const { can, profile, isLiveSupabase } = useAuth();

  const [draft, setDraft] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  const form = draft || settings;
  const setForm = (next) => setDraft(next);

  const handleSave = async (e) => {
    e.preventDefault();
    const rate = Math.max(1, Number(form.usd_rate || 120));
    setUsdRate(rate);
    await updateSettings({
      business_name: form.business_name,
      usd_rate: rate,
      monthly_rent: Number(form.monthly_rent || 0),
      monthly_salaries: Number(form.monthly_salaries || 0),
      monthly_suppliers: Number(form.monthly_suppliers || 0),
      cash_on_hand: Number(form.cash_on_hand || 0),
      customer_credit_limit: Number(form.customer_credit_limit || 10000),
      default_vat_pct: Number(form.default_vat_pct || 0),
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">Settings &amp; Obligations</h1>
        <p className="mt-0.5 text-sm text-text-secondary">
          Theme preference, currency conversion, monthly obligations runway &amp; admin-only Demo Reset
        </p>
      </div>

      {/* Preferences (All users) */}
      <section className="dp-card grid gap-4 p-5 md:grid-cols-3">
        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-text-muted">Theme</label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTheme('dark', isLiveSupabase ? profile?.id : null)}
              className={`flex-1 ${theme === 'dark' ? 'dp-btn-primary' : 'dp-btn-secondary'}`}
            >
              <Moon className="h-4 w-4" /> Dark
            </button>
            <button
              type="button"
              onClick={() => setTheme('light', isLiveSupabase ? profile?.id : null)}
              className={`flex-1 ${theme === 'light' ? 'dp-btn-primary' : 'dp-btn-secondary'}`}
            >
              <Sun className="h-4 w-4" /> Light
            </button>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-text-muted">Display Currency</label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCurrency('BDT')}
              className={`flex-1 ${currency === 'BDT' ? 'dp-btn-primary' : 'dp-btn-secondary'}`}
            >
              ৳ BDT
            </button>
            <button
              type="button"
              onClick={() => setCurrency('USD')}
              className={`flex-1 ${currency === 'USD' ? 'dp-btn-primary' : 'dp-btn-secondary'}`}
            >
              $ USD
            </button>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-text-muted">Language</label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setLang('en')} className={`flex-1 ${lang === 'en' ? 'dp-btn-primary' : 'dp-btn-secondary'}`}>
              English
            </button>
            <button type="button" onClick={() => setLang('bn')} className={`flex-1 ${lang === 'bn' ? 'dp-btn-primary' : 'dp-btn-secondary'}`}>
              বাংলা
            </button>
          </div>
        </div>
      </section>

      {/* Monthly Obligations & Shop Settings (Admin only) */}
      <form onSubmit={handleSave} className="dp-card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-text-primary">Monthly Obligations &amp; Runway Parameters</h2>
          {!can.admin && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-status">
              <Lock className="h-3.5 w-3.5" /> Admin only
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Business Name</label>
            <input disabled={!can.admin} value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} className="dp-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">USD Rate (BDT per $1)</label>
            <input disabled={!can.admin} type="number" min="1" step="0.5" value={form.usd_rate} onChange={(e) => setForm({ ...form, usd_rate: e.target.value })} className="dp-input tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Cash on Hand (৳)</label>
            <input disabled={!can.admin} type="number" min="0" value={form.cash_on_hand} onChange={(e) => setForm({ ...form, cash_on_hand: e.target.value })} className="dp-input tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Monthly Rent (৳)</label>
            <input disabled={!can.admin} type="number" min="0" value={form.monthly_rent} onChange={(e) => setForm({ ...form, monthly_rent: e.target.value })} className="dp-input tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Monthly Salaries (৳)</label>
            <input disabled={!can.admin} type="number" min="0" value={form.monthly_salaries} onChange={(e) => setForm({ ...form, monthly_salaries: e.target.value })} className="dp-input tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Monthly Suppliers (৳)</label>
            <input disabled={!can.admin} type="number" min="0" value={form.monthly_suppliers} onChange={(e) => setForm({ ...form, monthly_suppliers: e.target.value })} className="dp-input tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Customer Credit Limit (৳)</label>
            <input disabled={!can.admin} type="number" min="0" value={form.customer_credit_limit} onChange={(e) => setForm({ ...form, customer_credit_limit: e.target.value })} className="dp-input tabular-nums" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Default VAT %</label>
            <input disabled={!can.admin} type="number" min="0" max="100" step="0.5" value={form.default_vat_pct} onChange={(e) => setForm({ ...form, default_vat_pct: e.target.value })} className="dp-input tabular-nums" />
          </div>
        </div>

        {can.admin && (
          <div className="flex justify-end pt-2">
            <button type="submit" className="dp-btn-primary">
              <Save className="h-4 w-4" />
              Save Settings
            </button>
          </div>
        )}
      </form>

      {/* Admin-Only Safe Demo Reset */}
      {can.admin && (
        <section className="dp-card flex flex-wrap items-center justify-between gap-4 border-rose-border/60 p-5">
          <div>
            <h2 className="text-sm font-bold text-rose-status">Safe Demo Reset (Admin Only)</h2>
            <p className="mt-0.5 text-xs text-text-secondary">
              Restores Meghna Craft &amp; Supply to its exact worked-example seed data. Confirmation-gated.
            </p>
          </div>
          <button type="button" onClick={() => setResetOpen(true)} className="dp-btn-danger">
            <RotateCcw className="h-4 w-4" />
            Reset Demo Data
          </button>
        </section>
      )}

      <Modal
        open={resetOpen}
        onClose={() => {
          setResetOpen(false);
          setConfirmText('');
        }}
        title="Confirm Demo Reset"
        subtitle="Type RESET to restore the exact seeded Meghna Craft & Supply data"
        size="sm"
      >
        <div className="space-y-4">
          <input
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Type RESET"
            className="dp-input font-mono uppercase"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetOpen(false)} className="dp-btn-secondary">Cancel</button>
            <button
              type="button"
              disabled={confirmText.trim().toUpperCase() !== 'RESET'}
              onClick={async () => {
                await resetDemoData();
                setResetOpen(false);
                setConfirmText('');
              }}
              className="dp-btn-danger disabled:opacity-40"
            >
              Confirm Reset
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
