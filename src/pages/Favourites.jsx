import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../context/DataContext.jsx';

export function Favourites() {
  const navigate = useNavigate();
  const { invoices, products, leads, messages, toggleFavorite } = useData();

  const sections = [
    { label: 'Invoices', collection: 'invoices', to: '/invoices', items: invoices.filter((i) => i.is_favorite && !i.archived_at).map((i) => ({ id: i.id, title: `${i.invoice_number} — ${i.customer_name}` })) },
    { label: 'Products', collection: 'products', to: '/inventory', items: products.filter((p) => p.is_favorite && !p.archived_at).map((p) => ({ id: p.id, title: `${p.name} (${p.sku})` })) },
    { label: 'Leads', collection: 'leads', to: '/leads', items: leads.filter((l) => l.is_favorite && !l.archived_at).map((l) => ({ id: l.id, title: l.name })) },
    { label: 'Messages', collection: 'messages', to: '/complaints', items: messages.filter((m) => m.is_favorite && !m.archived_at).map((m) => ({ id: m.id, title: `${m.customer_label}: ${m.message_text.slice(0, 60)}` })) },
  ];

  const total = sections.reduce((acc, s) => acc + s.items.length, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">Favourites</h1>
        <p className="mt-0.5 text-sm text-text-secondary">Pinned high-priority records across all 5 modules ({total} saved)</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((sec) => (
          <section key={sec.label} className="dp-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted">{sec.label}</h2>
              <button type="button" onClick={() => navigate(sec.to)} className="text-xs font-semibold text-accent hover:underline">
                Open {sec.label}
              </button>
            </div>
            {sec.items.length === 0 ? (
              <p className="text-xs text-text-muted">No pinned {sec.label.toLowerCase()} yet.</p>
            ) : (
              <ul className="space-y-2">
                {sec.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs">
                    <span className="truncate font-semibold text-text-primary">{item.title}</span>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(sec.collection, item.id)}
                      className="text-rose-status"
                      aria-label="Remove favourite"
                    >
                      <Heart className="h-3.5 w-3.5" fill="currentColor" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
