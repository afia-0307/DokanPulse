-- ============================================================================
-- DokanPulse — Migration 003: Atomic Cross-Module RPC Functions
-- All multi-table mutations run inside single Postgres transactions with RBAC
-- ============================================================================

-- Internal helper to write activity logs consistently
create or replace function public._write_audit_log(
  p_entity_type text,
  p_entity_id text,
  p_action text,
  p_summary text,
  p_before jsonb default null,
  p_after jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id = auth.uid();
  insert into public.activity_logs (
    actor_id, actor_name, actor_role, entity_type, entity_id, action, summary, before_json, after_json
  ) values (
    v_profile.id,
    coalesce(v_profile.full_name, 'System'),
    coalesce(v_profile.role, 'system'),
    p_entity_type,
    p_entity_id,
    p_action,
    p_summary,
    p_before,
    p_after
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Create Invoice with Optional Atomic Stock Deduction (deducts exactly once)
-- ----------------------------------------------------------------------------
create or replace function public.create_invoice_with_stock(
  p_invoice_number text,
  p_customer_name text,
  p_contact_label text default null,
  p_product_id uuid default null,
  p_quantity integer default 1,
  p_issue_date date default current_date,
  p_due_date date default (current_date + 7),
  p_subtotal_amount numeric default 0,
  p_discount_amount numeric default 0,
  p_vat_pct numeric default 0,
  p_payment_method text default 'Cash',
  p_notes text default null,
  p_deduct_stock boolean default false
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vat_amount numeric(12,2);
  v_total_amount numeric(12,2);
  v_product public.products;
  v_invoice public.invoices;
  v_deducted boolean := false;
begin
  if not public.has_any_role(array['admin','manager','staff']) then
    raise exception 'Permission denied: staff, manager, or admin role required';
  end if;

  if p_quantity <= 0 then
    raise exception 'Quantity must be greater than zero';
  end if;

  v_vat_amount := round(greatest(p_subtotal_amount - p_discount_amount, 0) * (p_vat_pct / 100.0), 2);
  v_total_amount := round(greatest(p_subtotal_amount - p_discount_amount, 0) + v_vat_amount, 2);

  if p_deduct_stock and p_product_id is not null then
    select * into v_product from public.products where id = p_product_id for update;
    if not found then
      raise exception 'Linked product not found';
    end if;
    if v_product.stock_qty < p_quantity then
      raise exception 'Insufficient stock for %: available %, requested %', v_product.name, v_product.stock_qty, p_quantity;
    end if;

    update public.products
    set stock_qty = stock_qty - p_quantity
    where id = p_product_id;

    insert into public.inventory_movements (
      product_id, movement_type, qty_change, qty_before, qty_after, reason, created_by
    ) values (
      p_product_id, 'INVOICE_DEDUCTION', -p_quantity, v_product.stock_qty,
      v_product.stock_qty - p_quantity, 'Invoice ' || p_invoice_number, auth.uid()
    );

    v_deducted := true;
  end if;

  insert into public.invoices (
    invoice_number, customer_name, contact_label, product_id, quantity,
    issue_date, due_date, subtotal_amount, discount_amount, vat_pct, vat_amount,
    total_amount, amount_paid, payment_method, notes, stock_deducted, created_by
  ) values (
    p_invoice_number, p_customer_name, p_contact_label, p_product_id, p_quantity,
    p_issue_date, p_due_date, p_subtotal_amount, p_discount_amount, p_vat_pct, v_vat_amount,
    v_total_amount, 0, p_payment_method, p_notes, v_deducted, auth.uid()
  ) returning * into v_invoice;

  perform public._write_audit_log(
    'invoice', v_invoice.id::text, 'CREATE',
    format('Created invoice %s for %s (total %s)', v_invoice.invoice_number, v_invoice.customer_name, v_invoice.total_amount),
    null, to_jsonb(v_invoice)
  );

  return v_invoice;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Record Invoice Payment (atomic payment + cash_on_hand + one-time stock deduction)
-- ----------------------------------------------------------------------------
create or replace function public.record_invoice_payment(
  p_invoice_id uuid,
  p_amount numeric,
  p_payment_method text default 'Cash',
  p_reference_note text default null
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before public.invoices;
  v_after public.invoices;
  v_balance numeric(12,2);
  v_product public.products;
begin
  if not public.has_any_role(array['admin','manager','staff']) then
    raise exception 'Permission denied: staff, manager, or admin role required';
  end if;

  if p_amount <= 0 then
    raise exception 'Payment amount must be positive';
  end if;

  select * into v_before from public.invoices where id = p_invoice_id for update;
  if not found then
    raise exception 'Invoice not found';
  end if;

  v_balance := v_before.total_amount - v_before.amount_paid;
  if p_amount > v_balance then
    raise exception 'Payment (%) exceeds remaining balance (%)', p_amount, v_balance;
  end if;

  insert into public.invoice_payments (invoice_id, amount, payment_method, reference_note, recorded_by)
  values (p_invoice_id, p_amount, p_payment_method, p_reference_note, auth.uid());

  -- Deduct linked stock exactly once when first payment occurs if not yet deducted
  if v_before.product_id is not null and not v_before.stock_deducted then
    select * into v_product from public.products where id = v_before.product_id for update;
    if found and v_product.stock_qty >= v_before.quantity then
      update public.products
      set stock_qty = stock_qty - v_before.quantity
      where id = v_product.id;

      insert into public.inventory_movements (
        product_id, movement_type, qty_change, qty_before, qty_after, reason, reference_id, created_by
      ) values (
        v_product.id, 'INVOICE_DEDUCTION', -v_before.quantity,
        v_product.stock_qty, v_product.stock_qty - v_before.quantity,
        'Auto-deduct on payment for ' || v_before.invoice_number, v_before.id, auth.uid()
      );
    end if;
  end if;

  update public.invoices
  set amount_paid = amount_paid + p_amount,
      payment_method = p_payment_method,
      stock_deducted = case
        when product_id is not null and not stock_deducted and v_product.id is not null and v_product.stock_qty >= v_before.quantity then true
        else stock_deducted
      end
  where id = p_invoice_id
  returning * into v_after;

  update public.settings
  set cash_on_hand = cash_on_hand + p_amount
  where id = 1;

  perform public._write_audit_log(
    'invoice', v_after.id::text, 'PAYMENT',
    format('Recorded payment of %s on %s', p_amount, v_after.invoice_number),
    to_jsonb(v_before), to_jsonb(v_after)
  );

  return v_after;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Adjust Product Stock (blocks negative stock, logs movement ledger row)
-- ----------------------------------------------------------------------------
create or replace function public.adjust_product_stock(
  p_product_id uuid,
  p_qty_change integer,
  p_movement_type text,
  p_reason text
)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before public.products;
  v_after public.products;
  v_new_qty integer;
begin
  if not public.has_any_role(array['admin','manager','staff']) then
    raise exception 'Permission denied: staff, manager, or admin role required';
  end if;

  if coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is required for stock changes';
  end if;

  select * into v_before from public.products where id = p_product_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  v_new_qty := v_before.stock_qty + p_qty_change;
  if v_new_qty < 0 then
    raise exception 'Blocked: cannot reduce % stock below 0 (available %, requested change %)',
      v_before.name, v_before.stock_qty, p_qty_change;
  end if;

  update public.products
  set stock_qty = v_new_qty,
      last_restocked_at = case when p_qty_change > 0 then now() else last_restocked_at end
  where id = p_product_id
  returning * into v_after;

  insert into public.inventory_movements (
    product_id, movement_type, qty_change, qty_before, qty_after, reason, created_by
  ) values (
    p_product_id, p_movement_type, p_qty_change, v_before.stock_qty, v_new_qty, p_reason, auth.uid()
  );

  if v_new_qty <= v_after.reorder_threshold then
    insert into public.notifications (title, body, severity, module, link_route)
    values (
      case when v_new_qty = 0 then 'Out of Stock: ' || v_after.name else 'Low Stock: ' || v_after.name end,
      format('Stock is now %s units (threshold %s).', v_new_qty, v_after.reorder_threshold),
      case when v_new_qty = 0 then 'critical' else 'warning' end,
      'inventory',
      '/inventory'
    );
  end if;

  perform public._write_audit_log(
    'product', v_after.id::text, p_movement_type,
    format('%s stock changed %s -> %s (%s)', v_after.name, v_before.stock_qty, v_new_qty, p_reason),
    to_jsonb(v_before), to_jsonb(v_after)
  );

  return v_after;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. Convert WON Lead to Draft Invoice (1-click Connected Brain action)
-- ----------------------------------------------------------------------------
create or replace function public.convert_lead_to_invoice(p_lead_id uuid)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.leads;
  v_inv_no text;
  v_invoice public.invoices;
begin
  if not public.has_any_role(array['admin','manager','staff']) then
    raise exception 'Permission denied';
  end if;

  select * into v_lead from public.leads where id = p_lead_id for update;
  if not found then
    raise exception 'Lead not found';
  end if;

  if v_lead.converted_invoice_id is not null then
    select * into v_invoice from public.invoices where id = v_lead.converted_invoice_id;
    return v_invoice;
  end if;

  v_inv_no := 'INV-' || to_char(now(), 'MMDD') || '-' || lpad((floor(random() * 900) + 100)::text, 3, '0');

  insert into public.invoices (
    invoice_number, customer_name, contact_label, product_id, quantity,
    issue_date, due_date, subtotal_amount, discount_amount, vat_pct, vat_amount,
    total_amount, amount_paid, payment_method, notes, stock_deducted, created_by
  ) values (
    v_inv_no, v_lead.name, v_lead.contact_label, v_lead.product_id, 1,
    current_date, current_date + 7, v_lead.estimated_value, 0, 0, 0,
    v_lead.estimated_value, 0, 'Pending', 'Converted from lead: ' || coalesce(v_lead.interest_note, v_lead.name),
    false, auth.uid()
  ) returning * into v_invoice;

  update public.leads
  set stage = 'WON',
      converted_invoice_id = v_invoice.id,
      last_contact_date = current_date
  where id = p_lead_id;

  perform public._write_audit_log(
    'lead', p_lead_id::text, 'CONVERT_TO_INVOICE',
    format('Converted lead %s to draft invoice %s', v_lead.name, v_inv_no),
    to_jsonb(v_lead), to_jsonb(v_invoice)
  );

  return v_invoice;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. Apply Pricing Scenario Price to Inventory Product
-- ----------------------------------------------------------------------------
create or replace function public.apply_pricing_to_inventory(
  p_product_id uuid,
  p_new_selling_price numeric,
  p_new_unit_cost numeric default null
)
returns public.products
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before public.products;
  v_after public.products;
begin
  if not public.has_any_role(array['admin','manager']) then
    raise exception 'Permission denied: manager or admin role required to update catalog pricing';
  end if;

  select * into v_before from public.products where id = p_product_id for update;
  if not found then
    raise exception 'Product not found';
  end if;

  update public.products
  set selling_price = p_new_selling_price,
      unit_cost = coalesce(p_new_unit_cost, unit_cost)
  where id = p_product_id
  returning * into v_after;

  perform public._write_audit_log(
    'product', v_after.id::text, 'PRICE_UPDATE',
    format('Updated %s selling price %s -> %s', v_after.name, v_before.selling_price, v_after.selling_price),
    to_jsonb(v_before), to_jsonb(v_after)
  );

  return v_after;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. Issue Refund Credit Note from Complaint
-- ----------------------------------------------------------------------------
create or replace function public.issue_refund_credit_note(
  p_message_id uuid,
  p_amount numeric,
  p_note text default 'Complaint refund credit note'
)
returns public.invoices
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.messages;
  v_inv_no text;
  v_credit public.invoices;
begin
  if not public.has_any_role(array['admin','manager']) then
    raise exception 'Permission denied: manager or admin role required to issue refund credit notes';
  end if;

  select * into v_msg from public.messages where id = p_message_id for update;
  if not found then
    raise exception 'Message not found';
  end if;

  v_inv_no := 'CN-' || to_char(now(), 'MMDD') || '-' || lpad((floor(random() * 900) + 100)::text, 3, '0');

  insert into public.invoices (
    invoice_number, customer_name, issue_date, due_date,
    subtotal_amount, discount_amount, vat_pct, vat_amount,
    total_amount, amount_paid, payment_method, notes, created_by
  ) values (
    v_inv_no, v_msg.customer_label, current_date, current_date,
    p_amount, 0, 0, 0,
    p_amount, p_amount, 'Credit Note', p_note, auth.uid()
  ) returning * into v_credit;

  update public.messages
  set resolution_status = 'CREDIT_ISSUED',
      credit_note_invoice_id = v_credit.id
  where id = p_message_id;

  perform public._write_audit_log(
    'message', p_message_id::text, 'CREDIT_NOTE',
    format('Issued refund credit note %s (%s) for %s', v_inv_no, p_amount, v_msg.customer_label),
    to_jsonb(v_msg), to_jsonb(v_credit)
  );

  return v_credit;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Admin-Only Safe Demo Reset
-- ----------------------------------------------------------------------------
create or replace function public.reset_demo_data()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_any_role(array['admin']) then
    raise exception 'Permission denied: only admin may reset demo data';
  end if;

  delete from public.invoice_payments;
  delete from public.inventory_movements;
  delete from public.leads;
  delete from public.messages;
  delete from public.pricing_scenarios;
  delete from public.invoices;
  delete from public.products;
  delete from public.notifications;
  delete from public.approvals;
  delete from public.purchase_order_items;
  delete from public.purchase_orders;

  update public.settings
  set monthly_rent = 18000.00,
      monthly_salaries = 22000.00,
      monthly_suppliers = 15000.00,
      cash_on_hand = 42000.00,
      usd_rate = 120.00,
      customer_credit_limit = 10000.00
  where id = 1;

  -- Re-seed exact Meghna Craft & Supply worked-example dataset
  insert into public.products (id, sku, name, category, stock_qty, reorder_threshold, target_restock_level, unit_cost, selling_price, supplier_name, last_restocked_at)
  values
    ('11111111-1111-4111-8111-111111111101', 'MCS-NB-01', 'Notebooks', 'Paper Goods', 8, 15, 50, 50.00, 60.00, 'Padma Paper Mills', now() - interval '12 days'),
    ('11111111-1111-4111-8111-111111111102', 'MCS-PN-02', 'Pens', 'Writing Tools', 64, 20, 100, 12.00, 22.00, 'Buriganga Stationery Co.', now() - interval '6 days'),
    ('11111111-1111-4111-8111-111111111103', 'MCS-FD-03', 'Folders', 'Office Filing', 41, 15, 60, 35.00, 65.00, 'Karnaphuli Packaging', now() - interval '9 days');

  insert into public.invoices (id, invoice_number, customer_name, contact_label, product_id, quantity, issue_date, due_date, subtotal_amount, discount_amount, vat_pct, vat_amount, total_amount, amount_paid, payment_method, notes, stock_deducted)
  values
    ('22222222-2222-4222-8222-222222222101', 'INV-101', 'Amina Crafts (Demo)', 'amina@example.test', '11111111-1111-4111-8111-111111111101', 10, current_date - 24, current_date - 10, 5000.00, 0.00, 0.00, 0.00, 5000.00, 0.00, 'bKash', 'Wholesale craft notebooks order (worked example)', true),
    ('22222222-2222-4222-8222-222222222102', 'INV-102', 'Ruposhi Studio (Demo)', 'ruposhi@example.test', '11111111-1111-4111-8111-111111111103', 20, current_date - 48, current_date - 35, 7000.00, 0.00, 0.00, 0.00, 7000.00, 0.00, 'Bank Transfer', 'Quarterly office folders & art supplies', true),
    ('22222222-2222-4222-8222-222222222103', 'INV-103', 'Dhaka Makers Hub (Demo)', 'makers@example.test', '11111111-1111-4111-8111-111111111102', 50, current_date - 5, current_date + 7, 3000.00, 0.00, 0.00, 0.00, 3000.00, 3000.00, 'Cash', 'Paid in full on pickup', true);

  insert into public.invoice_payments (invoice_id, amount, payment_method, reference_note, paid_at)
  values
    ('22222222-2222-4222-8222-222222222103', 3000.00, 'Cash', 'Settled at counter', now() - interval '4 days');

  insert into public.inventory_movements (product_id, movement_type, qty_change, qty_before, qty_after, reason)
  values
    ('11111111-1111-4111-8111-111111111101', 'DEMO_SEED', 8, 0, 8, 'Initial seeded stock (Notebooks)'),
    ('11111111-1111-4111-8111-111111111102', 'DEMO_SEED', 64, 0, 64, 'Initial seeded stock (Pens)'),
    ('11111111-1111-4111-8111-111111111103', 'DEMO_SEED', 41, 0, 41, 'Initial seeded stock (Folders)');

  insert into public.pricing_scenarios (id, name, product_id, unit_cost, fixed_costs, selling_price, expected_units, target_profit, notes)
  values
    ('33333333-3333-4333-8333-333333333101', 'Notebooks Margin Trap (Worked Example)', '11111111-1111-4111-8111-111111111101', 50.00, 10000.00, 60.00, 97, 5000.00, 'Selling at 60 requires 1,000 units to break even!'),
    ('33333333-3333-4333-8333-333333333102', 'Notebooks Repriced to 100', '11111111-1111-4111-8111-111111111101', 50.00, 10000.00, 100.00, 250, 5000.00, 'Selling at 100 breaks even at 200 units (৳20,000 equilibrium).');

  insert into public.leads (id, name, contact_label, product_id, interest_note, estimated_value, source, stage, last_contact_date, next_follow_up_date, notes)
  values
    ('44444444-4444-4444-8444-444444444101', 'Lead A — Tariq Design', 'tariq@example.test', '11111111-1111-4111-8111-111111111101', 'Bulk notebooks for workshop', 4500.00, 'Facebook', 'FOLLOW_UP_NEEDED', current_date - 2, current_date, 'Follow up today with updated quote.'),
    ('44444444-4444-4444-8444-444444444102', 'Lead B — Nabila Paperworks', 'nabila@example.test', '11111111-1111-4111-8111-111111111103', 'Custom folders pack of 120', 7800.00, 'Phone', 'INTERESTED', current_date - 5, current_date - 2, '5 days since last contact — auto-flagged.'),
    ('44444444-4444-4444-8444-444444444103', 'Lead C — Shobuj Bookshop', 'shobuj@example.test', '11111111-1111-4111-8111-111111111102', 'Monthly pen restock order', 2200.00, 'Walk-in', 'CONTACTED', current_date, current_date + 4, 'Contacted today; confirm delivery date in 4 days.');

  insert into public.messages (id, customer_label, channel, message_text, received_at, classification, category, is_complaint, priority, confidence, matched_signals_json, draft_reply, reply_status, resolution_status, triage_engine)
  values
    ('55555555-5555-4555-8555-555555555101', 'Demo Customer 1', 'Facebook', 'What time do you open?', now() - interval '2 hours', 'QUESTION', 'Store Hours & Info', false, 'LOW', 88.00, '{"keywords":["what time","open"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'Hi! Meghna Craft & Supply is open Saturday to Thursday from 9:30 AM to 8:30 PM. Happy to help!', 'DRAFT', 'OPEN', 'RULE_BASED'),
    ('55555555-5555-4555-8555-555555555102', 'Demo Customer 2', 'WhatsApp', 'My order arrived broken.', now() - interval '90 minutes', 'COMPLAINT', 'Damaged Item', true, 'HIGH', 93.00, '{"keywords":["broken"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'We are very sorry your order arrived broken. Please share a quick photo and your invoice number so we can send a free replacement or refund today.', 'DRAFT', 'OPEN', 'RULE_BASED'),
    ('55555555-5555-4555-8555-555555555103', 'Demo Customer 3', 'SMS', 'Great service, thanks!', now() - interval '45 minutes', 'PRAISE', 'Positive Feedback', false, 'LOW', 94.00, '{"keywords":["great","thanks"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'Thank you so much for your kind words! We look forward to serving you again at Meghna Craft & Supply.', 'DRAFT', 'RESOLVED', 'RULE_BASED'),
    ('55555555-5555-4555-8555-555555555104', 'Demo Customer 4', 'WhatsApp', 'আমার অর্ডারটা ভাঙা এসেছে, কেউ রিপ্লাই দেয় না কেন?', now() - interval '15 minutes', 'COMPLAINT', 'Damaged Item / No Reply', true, 'CRITICAL', 97.00, '{"keywords":["ভাঙা","রিপ্লাই দেয় না"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'আপনার অসুবিধার জন্য আমরা আন্তরিকভাবে দুঃখিত। দয়া করে আপনার ইনভয়েস নম্বর ও একটি ছবি পাঠান — আমরা আজই রিপ্লেসমেন্ট বা রিফান্ডের ব্যবস্থা করছি।', 'DRAFT', 'OPEN', 'RULE_BASED');

  insert into public.notifications (title, body, severity, module, link_route)
  values
    ('Critical Complaint (BN)', 'Demo Customer 4 reported a damaged order with no reply.', 'critical', 'complaints', '/complaints'),
    ('Cash Runway Alert', 'Cash on hand (৳42,000) is ৳13,000 short of monthly obligations (৳55,000).', 'warning', 'invoices', '/invoices'),
    ('Reorder Needed: Notebooks', 'Stock is 8 units (threshold 15). Suggested reorder: 42 units.', 'warning', 'inventory', '/inventory');

  perform public._write_audit_log('system', 'demo', 'RESET_DEMO', 'Admin reset database to Meghna Craft & Supply demo seed', null, null);

  return true;
end;
$$;
