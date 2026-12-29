import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../api/supabaseClient.js';
import { createInitialDemoState } from '../services/demoData.js';
import { calculateInvoiceTotals, getTodayISO } from '../services/invoiceMath.js';
import { validateStockChange } from '../services/inventoryMath.js';
import { triageMessage } from '../services/triageEngine.js';
import { useAuth } from './AuthContext.jsx';

const DataContext = createContext(null);
const STORAGE_KEY = 'dokanpulse_store_v1';

function makeId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.settings && Array.isArray(parsed.invoices) && Array.isArray(parsed.products)) {
        return parsed;
      }
    }
  } catch {
    // fall through to fresh seed
  }
  return createInitialDemoState();
}

export function DataProvider({ children }) {
  const { profile, can, isLiveSupabase } = useAuth();
  const [store, setStore] = useState(() => (isSupabaseConfigured ? createInitialDemoState() : loadLocalStore()));
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ id: Date.now(), message, type });
    setTimeout(() => {
      setToast((curr) => (curr && Date.now() - curr.id >= 3600 ? null : curr));
    }, 3700);
  }, []);

  // Persist local demo state
  useEffect(() => {
    if (!isSupabaseConfigured) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    }
  }, [store]);

  const fetchSupabaseAll = useCallback(async () => {
    if (!isSupabaseConfigured || !profile) return;
    setLoading(true);
    try {
      const [
        settingsRes,
        productsRes,
        invoicesRes,
        paymentsRes,
        movementsRes,
        pricingRes,
        leadsRes,
        messagesRes,
        notifsRes,
        logsRes,
      ] = await Promise.all([
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('products').select('*').is('archived_at', null).order('created_at', { ascending: true }),
        supabase.from('invoices').select('*').is('archived_at', null).order('created_at', { ascending: true }),
        supabase.from('invoice_payments').select('*').order('paid_at', { ascending: false }),
        supabase.from('inventory_movements').select('*').order('created_at', { ascending: false }),
        supabase.from('pricing_scenarios').select('*').is('archived_at', null).order('created_at', { ascending: true }),
        supabase.from('leads').select('*').is('archived_at', null).order('created_at', { ascending: true }),
        supabase.from('messages').select('*').is('archived_at', null).order('received_at', { ascending: false }),
        supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(25),
        supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(100),
      ]);

      setStore((prev) => ({
        ...prev,
        settings: settingsRes.data || prev.settings,
        products: productsRes.data || [],
        invoices: invoicesRes.data || [],
        invoice_payments: paymentsRes.data || [],
        inventory_movements: movementsRes.data || [],
        pricing_scenarios: pricingRes.data || [],
        leads: leadsRes.data || [],
        messages: messagesRes.data || [],
        notifications: notifsRes.data || [],
        activity_logs: logsRes.data || [],
      }));
    } catch (err) {
      showToast(`Sync error: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, showToast]);

  useEffect(() => {
    if (!isLiveSupabase || !profile) {
      return undefined;
    }
    const timer = setTimeout(() => {
      fetchSupabaseAll();
    }, 0);

    const channel = supabase
      .channel('dokanpulse-realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, (payload) => {
        setStore((prev) => ({
          ...prev,
          notifications: [payload.new, ...prev.notifications],
        }));
        showToast(payload.new.title, payload.new.severity === 'critical' ? 'error' : 'info');
      })
      .subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [isLiveSupabase, profile, fetchSupabaseAll, showToast]);

  const appendLog = (prev, { entity_type, entity_id, action, summary, before_json = null, after_json = null }) => {
    const entry = {
      id: makeId('log'),
      actor_name: profile?.full_name || 'Local Demo User',
      actor_role: profile?.role || 'viewer',
      entity_type,
      entity_id,
      action,
      summary,
      before_json,
      after_json,
      created_at: new Date().toISOString(),
    };
    return [entry, ...(prev.activity_logs || [])].slice(0, 150);
  };

  // --- Module 1: Invoices ---
  const createInvoice = async (payload) => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    const totals = calculateInvoiceTotals({
      subtotal: payload.subtotal_amount,
      discount: payload.discount_amount,
      vatPct: payload.vat_pct,
    });

    if (isLiveSupabase) {
      const { error } = await supabase.rpc('create_invoice_with_stock', {
        p_invoice_number: payload.invoice_number,
        p_customer_name: payload.customer_name,
        p_contact_label: payload.contact_label || null,
        p_product_id: payload.product_id || null,
        p_quantity: Number(payload.quantity || 1),
        p_issue_date: payload.issue_date || getTodayISO(),
        p_due_date: payload.due_date || getTodayISO(),
        p_subtotal_amount: totals.subtotal_amount,
        p_discount_amount: totals.discount_amount,
        p_vat_pct: totals.vat_pct,
        p_payment_method: payload.payment_method || 'Cash',
        p_notes: payload.notes || null,
        p_deduct_stock: Boolean(payload.deduct_stock),
      });
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(`Invoice ${payload.invoice_number} created.`, 'success');
    }

    let stockError = null;
    setStore((prev) => {
      let products = prev.products;
      let movements = prev.inventory_movements;
      let deducted = false;

      if (payload.deduct_stock && payload.product_id) {
        const prod = products.find((p) => p.id === payload.product_id);
        const qty = Number(payload.quantity || 1);
        const check = validateStockChange(prod?.stock_qty ?? 0, -qty);
        if (!prod || !check.valid) {
          stockError = check.error || 'Linked product not found.';
          return prev;
        }
        products = products.map((p) => (p.id === prod.id ? { ...p, stock_qty: check.nextQty } : p));
        movements = [
          {
            id: makeId('mov'),
            product_id: prod.id,
            movement_type: 'INVOICE_DEDUCTION',
            qty_change: -qty,
            qty_before: prod.stock_qty,
            qty_after: check.nextQty,
            reason: `Invoice ${payload.invoice_number}`,
            created_at: new Date().toISOString(),
          },
          ...movements,
        ];
        deducted = true;
      }

      const inv = {
        id: makeId('inv'),
        invoice_number: payload.invoice_number,
        customer_name: payload.customer_name,
        contact_label: payload.contact_label || '',
        product_id: payload.product_id || null,
        quantity: Number(payload.quantity || 1),
        issue_date: payload.issue_date || getTodayISO(),
        due_date: payload.due_date || getTodayISO(),
        ...totals,
        amount_paid: 0,
        payment_method: payload.payment_method || 'Cash',
        notes: payload.notes || '',
        stock_deducted: deducted,
        is_favorite: false,
        archived_at: null,
      };

      return {
        ...prev,
        products,
        inventory_movements: movements,
        invoices: [...prev.invoices, inv],
        activity_logs: appendLog(prev, {
          entity_type: 'invoice',
          entity_id: inv.id,
          action: 'CREATE',
          summary: `Created invoice ${inv.invoice_number} for ${inv.customer_name} (৳${inv.total_amount.toLocaleString()})`,
          after_json: inv,
        }),
      };
    });

    if (stockError) return showToast(stockError, 'error');
    showToast(`Invoice ${payload.invoice_number} created.`, 'success');
    return true;
  };

  const recordPayment = async (invoiceId, amount, paymentMethod = 'Cash', referenceNote = '') => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return showToast('Payment amount must be positive.', 'error');

    if (isLiveSupabase) {
      const { error } = await supabase.rpc('record_invoice_payment', {
        p_invoice_id: invoiceId,
        p_amount: amt,
        p_payment_method: paymentMethod,
        p_reference_note: referenceNote || null,
      });
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(`Payment of ৳${amt.toLocaleString()} recorded.`, 'success');
    }

    let payErr = null;
    setStore((prev) => {
      const inv = prev.invoices.find((i) => i.id === invoiceId);
      if (!inv) {
        payErr = 'Invoice not found.';
        return prev;
      }
      const remaining = Number((inv.total_amount - inv.amount_paid).toFixed(2));
      if (amt > remaining) {
        payErr = `Payment exceeds remaining balance (৳${remaining.toLocaleString()}).`;
        return prev;
      }

      let products = prev.products;
      let movements = prev.inventory_movements;
      let deducted = inv.stock_deducted;

      if (inv.product_id && !inv.stock_deducted) {
        const prod = products.find((p) => p.id === inv.product_id);
        if (prod && prod.stock_qty >= inv.quantity) {
          products = products.map((p) => (p.id === prod.id ? { ...p, stock_qty: p.stock_qty - inv.quantity } : p));
          movements = [
            {
              id: makeId('mov'),
              product_id: prod.id,
              movement_type: 'INVOICE_DEDUCTION',
              qty_change: -inv.quantity,
              qty_before: prod.stock_qty,
              qty_after: prod.stock_qty - inv.quantity,
              reason: `Auto-deduct on payment for ${inv.invoice_number}`,
              created_at: new Date().toISOString(),
            },
            ...movements,
          ];
          deducted = true;
        }
      }

      const updatedInv = {
        ...inv,
        amount_paid: Number((inv.amount_paid + amt).toFixed(2)),
        payment_method: paymentMethod,
        stock_deducted: deducted,
      };

      const paymentRow = {
        id: makeId('pay'),
        invoice_id: invoiceId,
        amount: amt,
        payment_method: paymentMethod,
        reference_note: referenceNote,
        paid_at: new Date().toISOString(),
      };

      return {
        ...prev,
        products,
        inventory_movements: movements,
        invoices: prev.invoices.map((i) => (i.id === invoiceId ? updatedInv : i)),
        invoice_payments: [paymentRow, ...prev.invoice_payments],
        settings: { ...prev.settings, cash_on_hand: Number(prev.settings.cash_on_hand || 0) + amt },
        activity_logs: appendLog(prev, {
          entity_type: 'invoice',
          entity_id: invoiceId,
          action: 'PAYMENT',
          summary: `Recorded payment ৳${amt.toLocaleString()} on ${inv.invoice_number}`,
          before_json: { amount_paid: inv.amount_paid },
          after_json: { amount_paid: updatedInv.amount_paid, method: paymentMethod },
        }),
      };
    });

    if (payErr) return showToast(payErr, 'error');
    showToast(`Payment of ৳${amt.toLocaleString()} recorded.`, 'success');
    return true;
  };

  // --- Module 2: Inventory ---
  const createProduct = async (payload) => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    if (isLiveSupabase) {
      const { error } = await supabase.from('products').insert({
        sku: payload.sku,
        name: payload.name,
        category: payload.category || 'General',
        stock_qty: Math.max(0, Math.floor(Number(payload.stock_qty || 0))),
        reorder_threshold: Math.max(0, Math.floor(Number(payload.reorder_threshold || 10))),
        target_restock_level: Math.max(0, Math.floor(Number(payload.target_restock_level || 30))),
        unit_cost: Math.max(0, Number(payload.unit_cost || 0)),
        selling_price: Math.max(0, Number(payload.selling_price || 0)),
        supplier_name: payload.supplier_name || '',
      });
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(`Added product ${payload.name}.`, 'success');
    }

    const prod = {
      id: makeId('prod'),
      sku: payload.sku,
      name: payload.name,
      category: payload.category || 'General',
      stock_qty: Math.max(0, Math.floor(Number(payload.stock_qty || 0))),
      reorder_threshold: Math.max(0, Math.floor(Number(payload.reorder_threshold || 10))),
      target_restock_level: Math.max(0, Math.floor(Number(payload.target_restock_level || 30))),
      unit_cost: Math.max(0, Number(payload.unit_cost || 0)),
      selling_price: Math.max(0, Number(payload.selling_price || 0)),
      supplier_name: payload.supplier_name || '',
      last_restocked_at: new Date().toISOString(),
      is_favorite: false,
      archived_at: null,
    };

    setStore((prev) => ({
      ...prev,
      products: [...prev.products, prod],
      inventory_movements: [
        {
          id: makeId('mov'),
          product_id: prod.id,
          movement_type: 'RESTOCK',
          qty_change: prod.stock_qty,
          qty_before: 0,
          qty_after: prod.stock_qty,
          reason: 'Initial catalog entry',
          created_at: new Date().toISOString(),
        },
        ...prev.inventory_movements,
      ],
      activity_logs: appendLog(prev, {
        entity_type: 'product',
        entity_id: prod.id,
        action: 'CREATE',
        summary: `Added product ${prod.name} (${prod.sku})`,
        after_json: prod,
      }),
    }));
    showToast(`Added product ${payload.name}.`, 'success');
    return true;
  };

  const adjustStock = async (productId, qtyChange, movementType, reason) => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    if (!String(reason || '').trim()) return showToast('A reason is required for stock changes.', 'error');

    if (isLiveSupabase) {
      const { error } = await supabase.rpc('adjust_product_stock', {
        p_product_id: productId,
        p_qty_change: Math.floor(Number(qtyChange)),
        p_movement_type: movementType,
        p_reason: reason,
      });
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast('Stock updated atomically.', 'success');
    }

    let stockErr = null;
    setStore((prev) => {
      const prod = prev.products.find((p) => p.id === productId);
      if (!prod) {
        stockErr = 'Product not found.';
        return prev;
      }
      const check = validateStockChange(prod.stock_qty, qtyChange);
      if (!check.valid) {
        stockErr = check.error;
        return prev;
      }
      const updatedProd = {
        ...prod,
        stock_qty: check.nextQty,
        last_restocked_at: qtyChange > 0 ? new Date().toISOString() : prod.last_restocked_at,
      };
      const mov = {
        id: makeId('mov'),
        product_id: productId,
        movement_type: movementType,
        qty_change: Math.floor(Number(qtyChange)),
        qty_before: prod.stock_qty,
        qty_after: check.nextQty,
        reason,
        created_at: new Date().toISOString(),
      };
      let notifications = prev.notifications;
      if (check.nextQty <= prod.reorder_threshold) {
        notifications = [
          {
            id: makeId('notif'),
            title: check.nextQty === 0 ? `Out of Stock: ${prod.name}` : `Low Stock: ${prod.name}`,
            body: `Stock is now ${check.nextQty} units (threshold ${prod.reorder_threshold}).`,
            severity: check.nextQty === 0 ? 'critical' : 'warning',
            module: 'inventory',
            link_route: '/inventory',
            is_read: false,
            created_at: new Date().toISOString(),
          },
          ...notifications,
        ];
      }
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === productId ? updatedProd : p)),
        inventory_movements: [mov, ...prev.inventory_movements],
        notifications,
        activity_logs: appendLog(prev, {
          entity_type: 'product',
          entity_id: productId,
          action: movementType,
          summary: `${prod.name} stock ${prod.stock_qty} → ${check.nextQty} (${reason})`,
          before_json: { stock_qty: prod.stock_qty },
          after_json: { stock_qty: check.nextQty },
        }),
      };
    });

    if (stockErr) return showToast(stockErr, 'error');
    showToast('Stock updated and logged.', 'success');
    return true;
  };

  // --- Module 3: Pricing ---
  const savePricingScenario = async (payload) => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    if (isLiveSupabase) {
      const { error } = await supabase.from('pricing_scenarios').insert(payload);
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast('Pricing scenario saved.', 'success');
    }
    const row = { ...payload, id: makeId('price'), is_favorite: false, archived_at: null };
    setStore((prev) => ({
      ...prev,
      pricing_scenarios: [row, ...prev.pricing_scenarios],
      activity_logs: appendLog(prev, {
        entity_type: 'pricing',
        entity_id: row.id,
        action: 'SAVE_SCENARIO',
        summary: `Saved pricing scenario "${row.name}" (Sell ৳${row.selling_price})`,
        after_json: row,
      }),
    }));
    showToast('Pricing scenario saved.', 'success');
    return true;
  };

  const applyPriceToInventory = async (productId, newSellingPrice, newUnitCost = null) => {
    if (!can.manage) return showToast('Only manager or admin may update catalog pricing.', 'error');
    if (isLiveSupabase) {
      const { error } = await supabase.rpc('apply_pricing_to_inventory', {
        p_product_id: productId,
        p_new_selling_price: Number(newSellingPrice),
        p_new_unit_cost: newUnitCost !== null ? Number(newUnitCost) : null,
      });
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast('Catalog price updated!', 'success');
    }

    setStore((prev) => {
      const prod = prev.products.find((p) => p.id === productId);
      if (!prod) return prev;
      const updated = {
        ...prod,
        selling_price: Number(newSellingPrice),
        unit_cost: newUnitCost !== null ? Number(newUnitCost) : prod.unit_cost,
      };
      return {
        ...prev,
        products: prev.products.map((p) => (p.id === productId ? updated : p)),
        activity_logs: appendLog(prev, {
          entity_type: 'product',
          entity_id: productId,
          action: 'PRICE_UPDATE',
          summary: `Applied price ৳${prod.selling_price} → ৳${updated.selling_price} to ${prod.name}`,
          before_json: { selling_price: prod.selling_price, unit_cost: prod.unit_cost },
          after_json: { selling_price: updated.selling_price, unit_cost: updated.unit_cost },
        }),
      };
    });
    showToast('Catalog price updated from Pricing Lab!', 'success');
    return true;
  };

  // --- Module 4: Leads ---
  const createLead = async (payload) => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    if (isLiveSupabase) {
      const { error } = await supabase.from('leads').insert(payload);
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(`Added lead ${payload.name}.`, 'success');
    }
    const lead = {
      ...payload,
      id: makeId('lead'),
      converted_invoice_id: null,
      is_favorite: false,
      archived_at: null,
    };
    setStore((prev) => ({
      ...prev,
      leads: [...prev.leads, lead],
      activity_logs: appendLog(prev, {
        entity_type: 'lead',
        entity_id: lead.id,
        action: 'CREATE',
        summary: `Added lead ${lead.name} (est. ৳${Number(lead.estimated_value || 0).toLocaleString()})`,
        after_json: lead,
      }),
    }));
    showToast(`Added lead ${payload.name}.`, 'success');
    return true;
  };

  const updateLead = async (leadId, patch, summaryMsg = 'Updated lead') => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    if (isLiveSupabase) {
      const { error } = await supabase.from('leads').update(patch).eq('id', leadId);
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(summaryMsg, 'success');
    }
    setStore((prev) => {
      const before = prev.leads.find((l) => l.id === leadId);
      if (!before) return prev;
      const after = { ...before, ...patch };
      return {
        ...prev,
        leads: prev.leads.map((l) => (l.id === leadId ? after : l)),
        activity_logs: appendLog(prev, {
          entity_type: 'lead',
          entity_id: leadId,
          action: 'UPDATE',
          summary: `${summaryMsg}: ${before.name}`,
          before_json: { stage: before.stage, last_contact_date: before.last_contact_date },
          after_json: patch,
        }),
      };
    });
    showToast(summaryMsg, 'success');
    return true;
  };

  const convertLeadToInvoice = async (leadId) => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    if (isLiveSupabase) {
      const { data, error } = await supabase.rpc('convert_lead_to_invoice', { p_lead_id: leadId });
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(`Converted to draft invoice ${data?.invoice_number || ''}!`, 'success');
    }

    let createdInvNo = null;
    setStore((prev) => {
      const lead = prev.leads.find((l) => l.id === leadId);
      if (!lead || lead.converted_invoice_id) return prev;
      const rand = Math.floor(100 + Math.random() * 900);
      createdInvNo = `INV-${rand}`;
      const due = new Date();
      due.setDate(due.getDate() + 7);
      const dueISO = getTodayISO(due);
      const inv = {
        id: makeId('inv'),
        invoice_number: createdInvNo,
        customer_name: lead.name,
        contact_label: lead.contact_label || '',
        product_id: lead.product_id || null,
        quantity: 1,
        issue_date: getTodayISO(),
        due_date: dueISO,
        subtotal_amount: Number(lead.estimated_value || 0),
        discount_amount: 0,
        vat_pct: 0,
        vat_amount: 0,
        total_amount: Number(lead.estimated_value || 0),
        amount_paid: 0,
        payment_method: 'Pending',
        notes: `Converted from lead: ${lead.interest_note || lead.name}`,
        stock_deducted: false,
        is_favorite: false,
        archived_at: null,
      };
      return {
        ...prev,
        invoices: [...prev.invoices, inv],
        leads: prev.leads.map((l) =>
          l.id === leadId ? { ...l, stage: 'WON', converted_invoice_id: inv.id, last_contact_date: getTodayISO() } : l,
        ),
        activity_logs: appendLog(prev, {
          entity_type: 'lead',
          entity_id: leadId,
          action: 'CONVERT_TO_INVOICE',
          summary: `Converted ${lead.name} → draft invoice ${createdInvNo}`,
          after_json: inv,
        }),
      };
    });
    if (createdInvNo) showToast(`Converted lead to draft invoice ${createdInvNo}!`, 'success');
    return true;
  };

  // --- Module 5: Complaints / Messages ---
  const logMessage = async ({ customer_label, channel, message_text }) => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    const triaged = triageMessage(message_text, 'RULE_BASED');
    const row = {
      customer_label: customer_label || 'Anonymous Customer',
      channel: channel || 'WhatsApp',
      message_text,
      received_at: new Date().toISOString(),
      ...triaged,
      reply_status: 'DRAFT',
      resolution_status: triaged.classification === 'PRAISE' ? 'RESOLVED' : 'OPEN',
      credit_note_invoice_id: null,
    };

    if (isLiveSupabase) {
      const { error } = await supabase.from('messages').insert(row);
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(`Triaged as ${triaged.classification} (${triaged.priority}).`, 'success');
    }

    const fullRow = { ...row, id: makeId('msg'), is_favorite: false, archived_at: null };
    setStore((prev) => ({
      ...prev,
      messages: [fullRow, ...prev.messages],
      notifications:
        triaged.priority === 'CRITICAL'
          ? [
              {
                id: makeId('notif'),
                title: `CRITICAL Complaint: ${fullRow.customer_label}`,
                body: message_text.slice(0, 90),
                severity: 'critical',
                module: 'complaints',
                link_route: '/complaints',
                is_read: false,
                created_at: new Date().toISOString(),
              },
              ...prev.notifications,
            ]
          : prev.notifications,
      activity_logs: appendLog(prev, {
        entity_type: 'message',
        entity_id: fullRow.id,
        action: 'TRIAGE',
        summary: `Logged ${channel} message from ${fullRow.customer_label} → ${triaged.classification} (${triaged.priority})`,
        after_json: { classification: triaged.classification, priority: triaged.priority, category: triaged.category },
      }),
    }));
    showToast(`Triaged as ${triaged.classification} (${triaged.priority}).`, triaged.priority === 'CRITICAL' ? 'warning' : 'success');
    return fullRow;
  };

  const updateMessage = async (msgId, patch, summaryMsg = 'Updated message') => {
    if (!can.editOps) return showToast('Permission denied: view-only role.', 'error');
    const existing = store.messages.find((m) => m.id === msgId);
    if (
      existing?.priority === 'CRITICAL' &&
      (patch.resolution_status === 'RESOLVED' || patch.resolution_status === 'CREDIT_ISSUED') &&
      !can.resolveCritical
    ) {
      return showToast('Only manager or admin may resolve CRITICAL complaints.', 'error');
    }

    if (isLiveSupabase) {
      const { error } = await supabase.from('messages').update(patch).eq('id', msgId);
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast(summaryMsg, 'success');
    }

    setStore((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
      activity_logs: appendLog(prev, {
        entity_type: 'message',
        entity_id: msgId,
        action: 'UPDATE',
        summary: `${summaryMsg} (${existing?.customer_label || msgId})`,
        before_json: { resolution_status: existing?.resolution_status, reply_status: existing?.reply_status },
        after_json: patch,
      }),
    }));
    showToast(summaryMsg, 'success');
    return true;
  };

  const issueRefundCreditNote = async (msgId, amount, note = 'Complaint refund credit note') => {
    if (!can.manage) return showToast('Only manager or admin may issue refund credit notes.', 'error');
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return showToast('Credit note amount must be positive.', 'error');

    if (isLiveSupabase) {
      const { error } = await supabase.rpc('issue_refund_credit_note', {
        p_message_id: msgId,
        p_amount: amt,
        p_note: note,
      });
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast('Refund credit note issued!', 'success');
    }

    const cnNo = `CN-${Math.floor(100 + Math.random() * 900)}`;
    setStore((prev) => {
      const msg = prev.messages.find((m) => m.id === msgId);
      if (!msg) return prev;
      const creditInv = {
        id: makeId('cn'),
        invoice_number: cnNo,
        customer_name: msg.customer_label,
        contact_label: '',
        product_id: null,
        quantity: 1,
        issue_date: getTodayISO(),
        due_date: getTodayISO(),
        subtotal_amount: amt,
        discount_amount: 0,
        vat_pct: 0,
        vat_amount: 0,
        total_amount: amt,
        amount_paid: amt,
        payment_method: 'Credit Note',
        notes: note,
        stock_deducted: false,
        is_favorite: false,
        archived_at: null,
      };
      return {
        ...prev,
        invoices: [...prev.invoices, creditInv],
        messages: prev.messages.map((m) =>
          m.id === msgId ? { ...m, resolution_status: 'CREDIT_ISSUED', credit_note_invoice_id: creditInv.id } : m,
        ),
        activity_logs: appendLog(prev, {
          entity_type: 'message',
          entity_id: msgId,
          action: 'CREDIT_NOTE',
          summary: `Issued refund credit note ${cnNo} (৳${amt.toLocaleString()}) to ${msg.customer_label}`,
          after_json: creditInv,
        }),
      };
    });
    showToast(`Issued refund credit note ${cnNo}!`, 'success');
    return true;
  };

  // --- Shared Actions ---
  const toggleFavorite = async (collection, id) => {
    const item = (store[collection] || []).find((x) => x.id === id);
    if (!item) return;
    const next = !item.is_favorite;
    if (isLiveSupabase) {
      await supabase.from(collection).update({ is_favorite: next }).eq('id', id);
    }
    setStore((prev) => ({
      ...prev,
      [collection]: prev[collection].map((x) => (x.id === id ? { ...x, is_favorite: next } : x)),
    }));
  };

  const archiveRecord = async (collection, id, label = 'record') => {
    if (!can.manage) return showToast('Only manager or admin may archive records.', 'error');
    const now = new Date().toISOString();
    if (isLiveSupabase) {
      const { error } = await supabase.from(collection).update({ archived_at: now }).eq('id', id);
      if (error) return showToast(error.message, 'error');
    }
    setStore((prev) => ({
      ...prev,
      [collection]: prev[collection].map((x) => (x.id === id ? { ...x, archived_at: now } : x)),
      activity_logs: appendLog(prev, {
        entity_type: collection,
        entity_id: id,
        action: 'ARCHIVE',
        summary: `Archived ${label}`,
      }),
    }));
    showToast(`Archived ${label}.`, 'info');
  };

  const updateSettings = async (patch) => {
    if (!can.admin) return showToast('Only admin may modify shop settings & obligations.', 'error');
    if (isLiveSupabase) {
      const { error } = await supabase.from('settings').update(patch).eq('id', 1);
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast('Settings saved.', 'success');
    }
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
      activity_logs: appendLog(prev, {
        entity_type: 'settings',
        entity_id: '1',
        action: 'UPDATE',
        summary: 'Updated shop settings & monthly obligations',
        before_json: prev.settings,
        after_json: { ...prev.settings, ...patch },
      }),
    }));
    showToast('Settings saved.', 'success');
    return true;
  };

  const markAllNotificationsRead = async () => {
    if (isLiveSupabase) {
      await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
    }
    setStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, is_read: true })),
    }));
  };

  const resetDemoData = async () => {
    if (!can.admin) return showToast('Only admin may reset demo data.', 'error');
    if (isLiveSupabase) {
      const { error } = await supabase.rpc('reset_demo_data');
      if (error) return showToast(error.message, 'error');
      await fetchSupabaseAll();
      return showToast('Demo data restored to Meghna Craft & Supply baseline.', 'success');
    }
    const fresh = createInitialDemoState();
    setStore(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    showToast('Demo data restored to Meghna Craft & Supply baseline.', 'success');
    return true;
  };

  return (
    <DataContext.Provider
      value={{
        ...store,
        loading,
        toast,
        dismissToast: () => setToast(null),
        showToast,
        createInvoice,
        recordPayment,
        createProduct,
        adjustStock,
        savePricingScenario,
        applyPriceToInventory,
        createLead,
        updateLead,
        convertLeadToInvoice,
        logMessage,
        updateMessage,
        issueRefundCreditNote,
        toggleFavorite,
        archiveRecord,
        updateSettings,
        markAllNotificationsRead,
        resetDemoData,
        refreshAll: fetchSupabaseAll,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
