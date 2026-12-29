import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Heart,
  Package,
  Plus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { useData } from '../context/DataContext.jsx';
import { useCurrency } from '../context/CurrencyContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { computeStockStatus, summarizeInventory } from '../services/inventoryMath.js';
import { downloadCsv } from '../services/exportCsv.js';
import { KpiCard } from '../components/KpiCard.jsx';
import { StatusBadge } from '../components/Badges.jsx';
import { Modal } from '../components/Modal.jsx';

export function Inventory() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { products, inventory_movements, createProduct, adjustStock, toggleFavorite } = useData();
  const { formatMoney } = useCurrency();
  const { can } = useAuth();

  const [addOpenManual, setAddOpenManual] = useState(false);
  const addOpen = addOpenManual || (searchParams.get('add') === '1' && can.editOps);
  const setAddOpen = (open) => {
    setAddOpenManual(open);
    if (!open && searchParams.get('add') === '1') setSearchParams({}, { replace: true });
  };
  const [actionModal, setActionModal] = useState(null); // { product, mode: 'SALE' | 'RESTOCK' | 'ADJUSTMENT' }
  const [qtyInput, setQtyInput] = useState('10');
  const [reasonInput, setReasonInput] = useState('');

  const [form, setForm] = useState(() => ({
    sku: `MCS-NEW-${Math.floor(10 + Math.random() * 89)}`,
    name: '',
    category: 'Paper Goods',
    stock_qty: 20,
    reorder_threshold: 10,
    target_restock_level: 50,
    unit_cost: 40,
    selling_price: 75,
    supplier_name: '',
  }));

  const summary = useMemo(() => summarizeInventory(products), [products]);
  const enriched = useMemo(
    () => products.filter((p) => !p.archived_at).map((p) => ({ ...p, ...computeStockStatus(p) })),
    [products],
  );

  const openStockModal = (product, mode) => {
    setActionModal({ product, mode });
    setQtyInput(mode === 'RESTOCK' && product.suggested_reorder_qty > 0 ? String(product.suggested_reorder_qty) : '10');
    setReasonInput(
      mode === 'SALE' ? 'Walk-in counter sale' : mode === 'RESTOCK' ? 'Supplier restock delivery' : '',
    );
  };

  const handleStockSubmit = async (e) => {
    e.preventDefault();
    if (!actionModal) return;
    const rawQty = Math.floor(Number(qtyInput));
    if (!Number.isFinite(rawQty) || rawQty === 0) return;
    const delta =
      actionModal.mode === 'SALE'
        ? -Math.abs(rawQty)
        : actionModal.mode === 'RESTOCK'
          ? Math.abs(rawQty)
          : rawQty;
    const ok = await adjustStock(actionModal.product.id, delta, actionModal.mode, reasonInput);
    if (ok) setActionModal(null);
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const ok = await createProduct(form);
    if (ok) {
      setAddOpen(false);
      setForm({
        sku: `MCS-NEW-${Math.floor(10 + Math.random() * 89)}`,
        name: '',
        category: 'Paper Goods',
        stock_qty: 20,
        reorder_threshold: 10,
        target_restock_level: 50,
        unit_cost: 40,
        selling_price: 75,
        supplier_name: '',
      });
    }
  };

  const handleExport = () => {
    downloadCsv('dokanpulse-inventory.csv', enriched, [
      { label: 'SKU', key: 'sku' },
      { label: 'Name', key: 'name' },
      { label: 'Category', key: 'category' },
      { label: 'Status', key: 'status' },
      { label: 'Stock Qty', key: 'stock_qty' },
      { label: 'Reorder Threshold', key: 'reorder_threshold' },
      { label: 'Suggested Reorder', key: 'suggested_reorder_qty' },
      { label: 'Unit Cost (BDT)', key: 'unit_cost' },
      { label: 'Selling Price (BDT)', key: 'selling_price' },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Inventory &amp; Reorder Alerts
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            Horizontal fill bars with threshold markers, negative-stock guard &amp; append-only ledger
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
              Add Product
            </button>
          )}
        </div>
      </div>

      {/* Top Reorder Alert Banner */}
      {summary.needs_reorder_total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-border bg-amber-soft px-4 py-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-status" />
            <div className="text-xs sm:text-sm">
              <span className="font-bold text-amber-status">
                {summary.needs_reorder_total} item(s) need reorder:
              </span>{' '}
              <span className="text-text-primary">
                {summary.items_needing_reorder.map((i) => `${i.name} (${i.stock_qty}/${i.reorder_threshold})`).join(', ')}
              </span>
              <div className="mt-0.5 text-xs text-text-secondary tabular-nums">
                Suggested Reorder: <strong>{summary.total_suggested_units} units</strong> · Estimated Restock Cost:{' '}
                <strong>{formatMoney(summary.total_suggested_cost)}</strong>
              </div>
            </div>
          </div>
          {can.editOps && summary.items_needing_reorder[0] && (
            <button
              type="button"
              onClick={() => openStockModal(summary.items_needing_reorder[0], 'RESTOCK')}
              className="dp-btn-primary px-3 py-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Quick Restock
            </button>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard title="Tracked SKUs" value={summary.total_tracked} subtitle={`Stock value ${formatMoney(summary.total_stock_value)}`} icon={Package} />
        <KpiCard title="Needs Reorder" value={summary.reorder_count} subtitle={`${summary.total_suggested_units} suggested units`} icon={AlertTriangle} tone={summary.reorder_count > 0 ? 'amber' : 'emerald'} />
        <KpiCard title="Out of Stock" value={summary.out_of_stock_count} subtitle="Zero-stock blockers" icon={AlertTriangle} tone={summary.out_of_stock_count > 0 ? 'rose' : 'emerald'} />
        <KpiCard title="Healthy Stock" value={summary.healthy_count} subtitle="Above threshold" icon={CheckCircle2} tone="emerald" />
      </div>

      {/* Product Cards with Threshold Fill Bars */}
      <div className="grid gap-4 lg:grid-cols-3">
        {enriched.map((p) => (
          <div key={p.id} className="dp-card flex flex-col justify-between gap-4 p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleFavorite('products', p.id)}
                      aria-label="Toggle favourite product"
                      className={p.is_favorite ? 'text-rose-status' : 'text-text-muted hover:text-text-primary'}
                    >
                      <Heart className="h-3.5 w-3.5" fill={p.is_favorite ? 'currentColor' : 'none'} />
                    </button>
                    <h2 className="text-base font-bold text-text-primary">{p.name}</h2>
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-text-muted">
                    {p.sku} · {p.category}
                  </div>
                </div>
                <StatusBadge status={p.status} />
              </div>

              {/* Fill Bar with Vertical Threshold Marker */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-baseline justify-between text-xs tabular-nums">
                  <span className="font-bold text-text-primary">
                    {p.stock_qty} <span className="font-normal text-text-muted">/ {p.target_restock_level} target</span>
                  </span>
                  <span className="text-text-secondary">Threshold: {p.reorder_threshold}</span>
                </div>
                <div className="relative h-3 w-full overflow-visible rounded-full bg-elevated">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      p.status === 'OUT_OF_STOCK'
                        ? 'bg-rose-status'
                        : p.status === 'REORDER'
                          ? 'bg-amber-status'
                          : 'bg-emerald-status'
                    }`}
                    style={{ width: `${p.fill_pct}%` }}
                  />
                  {/* Vertical Threshold Marker */}
                  <div
                    className="absolute -top-1 h-5 w-0.5 bg-text-primary"
                    style={{ left: `${p.threshold_pct}%` }}
                    title={`Reorder threshold: ${p.reorder_threshold} units`}
                  />
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-border-subtle bg-elevated p-2.5 text-center text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-text-muted">Cost</div>
                  <div className="font-bold text-text-primary">{formatMoney(p.unit_cost)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-text-muted">Sell</div>
                  <div className="font-bold text-text-primary">{formatMoney(p.selling_price)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-text-muted">Margin</div>
                  <div className={`font-bold ${p.margin_pct < 20 ? 'text-amber-status' : 'text-emerald-status'}`}>
                    {p.margin_pct}%
                  </div>
                </div>
              </div>

              {p.suggested_reorder_qty > 0 && (
                <p className="mt-2.5 text-xs text-amber-status tabular-nums">
                  Suggested reorder: <strong>{p.suggested_reorder_qty} units</strong> ({formatMoney(p.estimated_restock_cost)})
                </p>
              )}
            </div>

            {can.editOps && (
              <div className="flex flex-wrap gap-2 border-t border-border-subtle pt-3">
                <button type="button" onClick={() => openStockModal(p, 'SALE')} className="dp-btn-secondary flex-1 px-2.5 py-1.5 text-xs">
                  <ArrowDownRight className="h-3.5 w-3.5 text-rose-status" />
                  Record Sale
                </button>
                <button type="button" onClick={() => openStockModal(p, 'RESTOCK')} className="dp-btn-primary flex-1 px-2.5 py-1.5 text-xs">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  Restock
                </button>
                <button
                  type="button"
                  onClick={() => openStockModal(p, 'ADJUSTMENT')}
                  className="dp-btn-secondary px-2 py-1.5 text-xs"
                  title="Manual Adjustment (reason required)"
                  aria-label="Manual stock adjustment"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Append-Only Inventory Movements Ledger */}
      <div className="dp-card p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-text-muted">
          Append-Only Inventory Movements Ledger
        </h2>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {inventory_movements.slice(0, 15).map((m) => {
            const prod = products.find((p) => p.id === m.product_id);
            return (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold text-text-secondary">
                    {m.movement_type}
                  </span>
                  <span className="font-semibold text-text-primary">{prod?.name || 'Product'}</span>
                  <span className="text-text-muted">· {m.reason}</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="text-text-muted">
                    {m.qty_before} → {m.qty_after}
                  </span>
                  <span className={`font-bold ${m.qty_change >= 0 ? 'text-emerald-status' : 'text-rose-status'}`}>
                    {m.qty_change >= 0 ? `+${m.qty_change}` : m.qty_change}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stock Action Modal */}
      <Modal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={
          actionModal
            ? `${actionModal.mode === 'SALE' ? 'Record Sale' : actionModal.mode === 'RESTOCK' ? 'Quick Restock' : 'Manual Adjustment'} — ${actionModal.product.name}`
            : ''
        }
        subtitle={`Current stock: ${actionModal?.product.stock_qty ?? 0} units (negative stock is strictly blocked)`}
        size="sm"
      >
        <form onSubmit={handleStockSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">
              {actionModal?.mode === 'ADJUSTMENT' ? 'Quantity Change (use - for decrease)' : 'Quantity'}
            </label>
            <input
              type="number"
              required
              min={actionModal?.mode === 'ADJUSTMENT' ? undefined : '1'}
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              className="dp-input tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-text-secondary">Reason (Required)</label>
            <input
              required
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              placeholder="e.g. Damaged units removed or restock batch"
              className="dp-input"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setActionModal(null)} className="dp-btn-secondary">Cancel</button>
            <button type="submit" className="dp-btn-primary">Apply Change</button>
          </div>
        </form>
      </Modal>

      {/* Add Product Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Inventory Product">
        <form onSubmit={handleCreateProduct} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">SKU</label>
              <input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="dp-input font-mono" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Product Name</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Sketchbooks" className="dp-input" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Category</label>
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="dp-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Supplier Name</label>
              <input value={form.supplier_name} onChange={(e) => setForm({ ...form, supplier_name: e.target.value })} className="dp-input" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Initial Stock</label>
              <input type="number" min="0" value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} className="dp-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Threshold</label>
              <input type="number" min="0" value={form.reorder_threshold} onChange={(e) => setForm({ ...form, reorder_threshold: e.target.value })} className="dp-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Target Level</label>
              <input type="number" min="0" value={form.target_restock_level} onChange={(e) => setForm({ ...form, target_restock_level: e.target.value })} className="dp-input tabular-nums" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Unit Cost (৳)</label>
              <input type="number" min="0" step="0.01" value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} className="dp-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-text-secondary">Selling Price (৳)</label>
              <input type="number" min="0" step="0.01" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} className="dp-input tabular-nums" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="dp-btn-secondary">Cancel</button>
            <button type="submit" className="dp-btn-primary">Save Product</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
