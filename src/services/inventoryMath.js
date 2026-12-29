/**
 * Pure inventory & reorder alert engine (Module 2).
 * Auto-Status Engine:
 *   0 -> OUT_OF_STOCK
 *   0 < qty <= reorder_threshold -> REORDER
 *   qty > reorder_threshold -> OK
 */

export function computeStockStatus(product) {
  const qty = Math.max(0, Math.floor(Number(product.stock_qty || 0)));
  const threshold = Math.max(0, Math.floor(Number(product.reorder_threshold || 0)));
  const target = Math.max(threshold, Math.floor(Number(product.target_restock_level || threshold * 2 || 20)));
  const unitCost = Math.max(0, Number(product.unit_cost || 0));
  const sellingPrice = Math.max(0, Number(product.selling_price || 0));

  let status = 'OK';
  if (qty === 0) status = 'OUT_OF_STOCK';
  else if (qty <= threshold) status = 'REORDER';

  const suggestedReorderQty = status === 'OK' ? 0 : Math.max(0, target - qty);
  const estimatedRestockCost = Number((suggestedReorderQty * unitCost).toFixed(2));
  const fillPct = target > 0 ? Math.min(100, Math.round((qty / target) * 100)) : 0;
  const thresholdPct = target > 0 ? Math.min(100, Math.round((threshold / target) * 100)) : 0;
  const unitMargin = Number((sellingPrice - unitCost).toFixed(2));
  const marginPct = sellingPrice > 0 ? Number((((sellingPrice - unitCost) / sellingPrice) * 100).toFixed(1)) : 0;

  return {
    status,
    stock_qty: qty,
    reorder_threshold: threshold,
    target_restock_level: target,
    suggested_reorder_qty: suggestedReorderQty,
    estimated_restock_cost: estimatedRestockCost,
    fill_pct: fillPct,
    threshold_pct: thresholdPct,
    unit_margin: unitMargin,
    margin_pct: marginPct,
    inventory_value: Number((qty * unitCost).toFixed(2)),
  };
}

/**
 * Validates a stock change and cleanly rejects negative stock.
 */
export function validateStockChange(currentQty, qtyChange) {
  const current = Math.floor(Number(currentQty || 0));
  const delta = Math.floor(Number(qtyChange || 0));
  const next = current + delta;

  if (!Number.isFinite(delta) || delta === 0) {
    return { valid: false, nextQty: current, error: 'Quantity change must be a non-zero integer.' };
  }
  if (next < 0) {
    return {
      valid: false,
      nextQty: current,
      error: `Blocked: cannot reduce stock below 0 (available: ${current}, requested: ${Math.abs(delta)}).`,
    };
  }
  return { valid: true, nextQty: next, error: null };
}

export function summarizeInventory(products = []) {
  const active = products.filter((p) => !p.archived_at);
  let outOfStockCount = 0;
  let reorderCount = 0;
  let okCount = 0;
  let totalSuggestedCost = 0;
  let totalStockValue = 0;
  let totalSuggestedUnits = 0;
  const itemsNeedingReorder = [];

  for (const p of active) {
    const meta = computeStockStatus(p);
    totalStockValue += meta.inventory_value;
    if (meta.status === 'OUT_OF_STOCK') {
      outOfStockCount += 1;
      totalSuggestedCost += meta.estimated_restock_cost;
      totalSuggestedUnits += meta.suggested_reorder_qty;
      itemsNeedingReorder.push({ ...p, ...meta });
    } else if (meta.status === 'REORDER') {
      reorderCount += 1;
      totalSuggestedCost += meta.estimated_restock_cost;
      totalSuggestedUnits += meta.suggested_reorder_qty;
      itemsNeedingReorder.push({ ...p, ...meta });
    } else {
      okCount += 1;
    }
  }

  return {
    total_tracked: active.length,
    out_of_stock_count: outOfStockCount,
    reorder_count: reorderCount,
    needs_reorder_total: outOfStockCount + reorderCount,
    healthy_count: okCount,
    total_suggested_units: totalSuggestedUnits,
    total_suggested_cost: Number(totalSuggestedCost.toFixed(2)),
    total_stock_value: Number(totalStockValue.toFixed(2)),
    items_needing_reorder: itemsNeedingReorder,
  };
}
