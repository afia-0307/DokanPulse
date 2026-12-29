-- ============================================================================
-- DokanPulse — Seed Data (100% Fictional: Meghna Craft & Supply, Dhaka)
-- Matches ALL 5 exact worked examples in the Unified Master PRD
-- Zero real PII, passwords, or secrets
-- ============================================================================

-- Branch (P2 reserve)
insert into public.branches (id, code, name, address)
values ('00000000-0000-4000-8000-000000000001', 'DHK-MAIN', 'Meghna Craft & Supply — Dhanmondi', 'Road 27 (Old), Dhanmondi, Dhaka (Fictional)')
on conflict (code) do nothing;

-- Suppliers (P2 reserve)
insert into public.suppliers (id, name, contact_label, lead_time_days, notes)
values
  ('00000000-0000-4000-8000-000000000101', 'Padma Paper Mills', 'orders@padmapaper.example.test', 4, 'Fictional wholesale paper supplier'),
  ('00000000-0000-4000-8000-000000000102', 'Buriganga Stationery Co.', 'sales@buriganga.example.test', 2, 'Fictional pen & writing tool supplier'),
  ('00000000-0000-4000-8000-000000000103', 'Karnaphuli Packaging', 'info@karnaphuli.example.test', 5, 'Fictional folder & craft box supplier')
on conflict (id) do nothing;

-- Singleton Settings (Monthly Obligations: 18k + 22k + 15k = ৳55,000; Cash on Hand = ৳42,000 -> Shortfall ৳13,000)
insert into public.settings (
  id, business_name, currency_default, usd_rate,
  monthly_rent, monthly_salaries, monthly_suppliers, cash_on_hand,
  customer_credit_limit, default_vat_pct, branch_id
) values (
  1, 'Meghna Craft & Supply', 'BDT', 120.00,
  18000.00, 22000.00, 15000.00, 42000.00,
  10000.00, 5.00, '00000000-0000-4000-8000-000000000001'
) on conflict (id) do nothing;

-- Module 2 Worked Example: Notebooks (8/15 REORDER), Pens (64/20 OK), Folders (41/15 OK)
insert into public.products (
  id, sku, name, category, stock_qty, reorder_threshold, target_restock_level,
  unit_cost, selling_price, supplier_name, supplier_id, branch_id, last_restocked_at
) values
  ('11111111-1111-4111-8111-111111111101', 'MCS-NB-01', 'Notebooks', 'Paper Goods', 8, 15, 50, 50.00, 60.00, 'Padma Paper Mills', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000001', now() - interval '12 days'),
  ('11111111-1111-4111-8111-111111111102', 'MCS-PN-02', 'Pens', 'Writing Tools', 64, 20, 100, 12.00, 22.00, 'Buriganga Stationery Co.', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000001', now() - interval '6 days'),
  ('11111111-1111-4111-8111-111111111103', 'MCS-FD-03', 'Folders', 'Office Filing', 41, 15, 60, 35.00, 65.00, 'Karnaphuli Packaging', '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000001', now() - interval '9 days')
on conflict (sku) do nothing;

-- Module 1 Worked Example: Total Owed ৳12,000, Overdue ৳12,000, Paid ৳3,000
insert into public.invoices (
  id, invoice_number, customer_name, contact_label, product_id, quantity,
  issue_date, due_date, subtotal_amount, discount_amount, vat_pct, vat_amount,
  total_amount, amount_paid, payment_method, notes, stock_deducted, branch_id
) values
  ('22222222-2222-4222-8222-222222222101', 'INV-101', 'Amina Crafts (Demo)', 'amina@example.test', '11111111-1111-4111-8111-111111111101', 10, current_date - 24, current_date - 10, 5000.00, 0.00, 0.00, 0.00, 5000.00, 0.00, 'bKash', 'Wholesale craft notebooks order (worked example)', true, '00000000-0000-4000-8000-000000000001'),
  ('22222222-2222-4222-8222-222222222102', 'INV-102', 'Ruposhi Studio (Demo)', 'ruposhi@example.test', '11111111-1111-4111-8111-111111111103', 20, current_date - 48, current_date - 35, 7000.00, 0.00, 0.00, 0.00, 7000.00, 0.00, 'Bank Transfer', 'Quarterly office folders & art supplies', true, '00000000-0000-4000-8000-000000000001'),
  ('22222222-2222-4222-8222-222222222103', 'INV-103', 'Dhaka Makers Hub (Demo)', 'makers@example.test', '11111111-1111-4111-8111-111111111102', 50, current_date - 5, current_date + 7, 3000.00, 0.00, 0.00, 0.00, 3000.00, 3000.00, 'Cash', 'Paid in full on pickup', true, '00000000-0000-4000-8000-000000000001')
on conflict (invoice_number) do nothing;

-- Payment ledger row for INV-103
insert into public.invoice_payments (id, invoice_id, amount, payment_method, reference_note, paid_at)
values ('22222222-2222-4222-8222-222222222903', '22222222-2222-4222-8222-222222222103', 3000.00, 'Cash', 'Settled at counter', now() - interval '4 days')
on conflict (id) do nothing;

-- Append-only Inventory Movements initial seed entries
insert into public.inventory_movements (id, product_id, movement_type, qty_change, qty_before, qty_after, reason)
values
  ('11111111-1111-4111-8111-111111111901', '11111111-1111-4111-8111-111111111101', 'DEMO_SEED', 8, 0, 8, 'Initial seeded stock (Notebooks)'),
  ('11111111-1111-4111-8111-111111111902', '11111111-1111-4111-8111-111111111102', 'DEMO_SEED', 64, 0, 64, 'Initial seeded stock (Pens)'),
  ('11111111-1111-4111-8111-111111111903', '11111111-1111-4111-8111-111111111103', 'DEMO_SEED', 41, 0, 41, 'Initial seeded stock (Folders)')
on conflict (id) do nothing;

-- Module 3 Worked Example: Cost 50, Fixed 10,000, Price 60, Units 97 -> BE 1,000 units, Loss -৳9,030
insert into public.pricing_scenarios (id, name, product_id, unit_cost, fixed_costs, selling_price, expected_units, target_profit, notes)
values
  ('33333333-3333-4333-8333-333333333101', 'Notebooks Margin Trap (Worked Example)', '11111111-1111-4111-8111-111111111101', 50.00, 10000.00, 60.00, 97, 5000.00, 'Selling at 60 requires 1,000 units to break even! Expected net loss: -৳9,030.'),
  ('33333333-3333-4333-8333-333333333102', 'Notebooks Repriced to 100', '11111111-1111-4111-8111-111111111101', 50.00, 10000.00, 100.00, 250, 5000.00, 'Selling at 100 breaks even at 200 units (৳20,000 equilibrium).')
on conflict (id) do nothing;

-- Module 4 Worked Example: Total 3, Follow Up Today 2 (Lead A & B), Contacted 1 (Lead C)
insert into public.leads (
  id, name, contact_label, product_id, interest_note, estimated_value,
  source, stage, last_contact_date, next_follow_up_date, notes
) values
  ('44444444-4444-4444-8444-444444444101', 'Lead A — Tariq Design', 'tariq@example.test', '11111111-1111-4111-8111-111111111101', 'Bulk notebooks for workshop', 4500.00, 'Facebook', 'FOLLOW_UP_NEEDED', current_date - 2, current_date, 'Follow up today with updated quote.'),
  ('44444444-4444-4444-8444-444444444102', 'Lead B — Nabila Paperworks', 'nabila@example.test', '11111111-1111-4111-8111-111111111103', 'Custom folders pack of 120', 7800.00, 'Phone', 'INTERESTED', current_date - 5, current_date - 2, '5 days since last contact — auto-flagged.'),
  ('44444444-4444-4444-8444-444444444103', 'Lead C — Shobuj Bookshop', 'shobuj@example.test', '11111111-1111-4111-8111-111111111102', 'Monthly pen restock order', 2200.00, 'Walk-in', 'CONTACTED', current_date, current_date + 4, 'Contacted today; confirm delivery date in 4 days.')
on conflict (id) do nothing;

-- Module 5 Worked Example: Exact 4 bilingual messages
insert into public.messages (
  id, customer_label, channel, message_text, received_at,
  classification, category, is_complaint, priority, confidence,
  matched_signals_json, draft_reply, reply_status, resolution_status, triage_engine
) values
  ('55555555-5555-4555-8555-555555555101', 'Demo Customer 1', 'Facebook', 'What time do you open?', now() - interval '2 hours', 'QUESTION', 'Store Hours & Info', false, 'LOW', 88.00, '{"keywords":["what time","open"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'Hi! Meghna Craft & Supply is open Saturday to Thursday from 9:30 AM to 8:30 PM. Happy to help!', 'DRAFT', 'OPEN', 'RULE_BASED'),
  ('55555555-5555-4555-8555-555555555102', 'Demo Customer 2', 'WhatsApp', 'My order arrived broken.', now() - interval '90 minutes', 'COMPLAINT', 'Damaged Item', true, 'HIGH', 93.00, '{"keywords":["broken"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'We are very sorry your order arrived broken. Please share a quick photo and your invoice number so we can send a free replacement or refund today.', 'DRAFT', 'OPEN', 'RULE_BASED'),
  ('55555555-5555-4555-8555-555555555103', 'Demo Customer 3', 'SMS', 'Great service, thanks!', now() - interval '45 minutes', 'PRAISE', 'Positive Feedback', false, 'LOW', 94.00, '{"keywords":["great","thanks"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'Thank you so much for your kind words! We look forward to serving you again at Meghna Craft & Supply.', 'DRAFT', 'RESOLVED', 'RULE_BASED'),
  ('55555555-5555-4555-8555-555555555104', 'Demo Customer 4', 'WhatsApp', 'আমার অর্ডারটা ভাঙা এসেছে, কেউ রিপ্লাই দেয় না কেন?', now() - interval '15 minutes', 'COMPLAINT', 'Damaged Item / No Reply', true, 'CRITICAL', 97.00, '{"keywords":["ভাঙা","রিপ্লাই দেয় না"],"negations":[],"engine":"RULE_BASED"}'::jsonb, 'আপনার অসুবিধার জন্য আমরা আন্তরিকভাবে দুঃখিত। দয়া করে আপনার ইনভয়েস নম্বর ও একটি ছবি পাঠান — আমরা আজই রিপ্লেসমেন্ট বা রিফান্ডের ব্যবস্থা করছি।', 'DRAFT', 'OPEN', 'RULE_BASED')
on conflict (id) do nothing;

-- Notifications
insert into public.notifications (id, title, body, severity, module, link_route)
values
  ('66666666-6666-4666-8666-666666666101', 'Critical Complaint (BN)', 'Demo Customer 4 reported a damaged order with no reply.', 'critical', 'complaints', '/complaints'),
  ('66666666-6666-4666-8666-666666666102', 'Cash Runway Alert', 'Cash on hand (৳42,000) is ৳13,000 short of monthly obligations (৳55,000).', 'warning', 'invoices', '/invoices'),
  ('66666666-6666-4666-8666-666666666103', 'Reorder Needed: Notebooks', 'Stock is 8 units (threshold 15). Suggested reorder: 42 units.', 'warning', 'inventory', '/inventory')
on conflict (id) do nothing;

-- Sample P2 audit entry
insert into public.activity_logs (id, actor_name, actor_role, entity_type, entity_id, action, summary)
values ('77777777-7777-4777-8777-777777777101', 'System Seed', 'system', 'system', 'seed', 'INITIALIZE', 'Seeded Meghna Craft & Supply worked-example dataset')
on conflict (id) do nothing;
