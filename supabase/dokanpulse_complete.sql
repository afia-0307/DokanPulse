-- ============================================================================
-- DokanPulse — Migration 001: Core Schema, Constraints, Indexes & Triggers
-- Fictional Demo Store: Meghna Craft & Supply (Dhaka, Bangladesh)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Updated-at trigger helper
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- P2 Reserve: Branches (Multi-store scoping)
-- ----------------------------------------------------------------------------
create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- P2 Reserve: Suppliers
-- ----------------------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_label text,
  lead_time_days integer not null default 3 check (lead_time_days >= 0),
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Core & Auth: Profiles (linked to auth.users, default-deny role = viewer)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default 'Team Member',
  role text not null default 'viewer'
    check (role in ('admin', 'manager', 'staff', 'viewer')),
  branch_id uuid references public.branches(id) on delete set null,
  theme_pref text not null default 'dark'
    check (theme_pref in ('dark', 'light')),
  lang_pref text not null default 'en'
    check (lang_pref in ('en', 'bn')),
  currency_pref text not null default 'BDT'
    check (currency_pref in ('BDT', 'USD')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a least-privilege 'viewer' profile on Supabase Auth signup.
-- Never grants admin automatically (default-deny RBAC).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'user'), '@', 1)),
    'viewer',
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Core: Shop Settings & Monthly Obligations (singleton row id = 1)
-- ----------------------------------------------------------------------------
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  business_name text not null default 'Meghna Craft & Supply',
  currency_default text not null default 'BDT' check (currency_default in ('BDT', 'USD')),
  usd_rate numeric(12,2) not null default 120.00 check (usd_rate > 0),
  monthly_rent numeric(12,2) not null default 18000.00 check (monthly_rent >= 0),
  monthly_salaries numeric(12,2) not null default 22000.00 check (monthly_salaries >= 0),
  monthly_suppliers numeric(12,2) not null default 15000.00 check (monthly_suppliers >= 0),
  cash_on_hand numeric(12,2) not null default 42000.00 check (cash_on_hand >= 0),
  customer_credit_limit numeric(12,2) not null default 10000.00 check (customer_credit_limit >= 0),
  default_vat_pct numeric(5,2) not null default 5.00 check (default_vat_pct >= 0 and default_vat_pct <= 100),
  branch_id uuid references public.branches(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_settings_updated_at on public.settings;
create trigger trg_settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Module 2: Products (Inventory & Reorder Alerts)
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  name text not null,
  category text not null default 'Stationery',
  stock_qty integer not null default 0 check (stock_qty >= 0),
  reorder_threshold integer not null default 10 check (reorder_threshold >= 0),
  target_restock_level integer not null default 30 check (target_restock_level >= 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  selling_price numeric(12,2) not null default 0 check (selling_price >= 0),
  supplier_name text,
  supplier_id uuid references public.suppliers(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  last_restocked_at timestamptz,
  is_favorite boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_sku on public.products (sku);
create index if not exists idx_products_active on public.products (archived_at) where archived_at is null;

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Module 1: Invoices (Cash Flow & Invoice Tracker)
-- ----------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null,
  customer_name text not null,
  contact_label text,
  product_id uuid references public.products(id) on delete set null,
  quantity integer not null default 1 check (quantity > 0),
  issue_date date not null default current_date,
  due_date date not null,
  subtotal_amount numeric(12,2) not null default 0 check (subtotal_amount >= 0),
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  vat_pct numeric(5,2) not null default 0 check (vat_pct >= 0 and vat_pct <= 100),
  vat_amount numeric(12,2) not null default 0 check (vat_amount >= 0),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  payment_method text not null default 'Cash',
  notes text,
  stock_deducted boolean not null default false,
  branch_id uuid references public.branches(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  is_favorite boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_amount_paid_lte_total check (amount_paid <= total_amount)
);

create index if not exists idx_invoices_due_date on public.invoices (due_date);
create index if not exists idx_invoices_customer on public.invoices (customer_name);
create index if not exists idx_invoices_active on public.invoices (archived_at) where archived_at is null;

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at
  before update on public.invoices
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Module 1: Invoice Payments Ledger
-- ----------------------------------------------------------------------------
create table if not exists public.invoice_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null default 'Cash',
  reference_note text,
  paid_at timestamptz not null default now(),
  recorded_by uuid references public.profiles(id) on delete set null
);

create index if not exists idx_invoice_payments_invoice on public.invoice_payments (invoice_id, paid_at desc);

-- ----------------------------------------------------------------------------
-- Module 2: Append-Only Inventory Movements Ledger
-- ----------------------------------------------------------------------------
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  movement_type text not null
    check (movement_type in ('SALE', 'RESTOCK', 'ADJUSTMENT', 'INVOICE_DEDUCTION', 'REFUND_RETURN', 'DEMO_SEED')),
  qty_change integer not null,
  qty_before integer not null check (qty_before >= 0),
  qty_after integer not null check (qty_after >= 0),
  reason text not null,
  reference_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_movements_product on public.inventory_movements (product_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Module 3: Pricing & Break-Even Scenarios
-- ----------------------------------------------------------------------------
create table if not exists public.pricing_scenarios (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  product_id uuid references public.products(id) on delete set null,
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  fixed_costs numeric(12,2) not null check (fixed_costs >= 0),
  selling_price numeric(12,2) not null check (selling_price >= 0),
  expected_units integer not null check (expected_units >= 0),
  target_profit numeric(12,2) not null default 0,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  is_favorite boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_pricing_scenarios_updated_at on public.pricing_scenarios;
create trigger trg_pricing_scenarios_updated_at
  before update on public.pricing_scenarios
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Module 4: Leads (Sales & Follow-Up CRM)
-- ----------------------------------------------------------------------------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_label text,
  product_id uuid references public.products(id) on delete set null,
  interest_note text,
  estimated_value numeric(12,2) not null default 0 check (estimated_value >= 0),
  source text not null default 'Walk-in'
    check (source in ('Walk-in', 'Facebook', 'Phone', 'Referral')),
  stage text not null default 'NEW'
    check (stage in ('NEW', 'CONTACTED', 'INTERESTED', 'FOLLOW_UP_NEEDED', 'WON', 'LOST')),
  last_contact_date date,
  next_follow_up_date date,
  notes text,
  converted_invoice_id uuid references public.invoices(id) on delete set null,
  assigned_to uuid references public.profiles(id) on delete set null,
  is_favorite boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_stage on public.leads (stage);
create index if not exists idx_leads_followup on public.leads (next_follow_up_date);

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Module 5: Messages (Customer Complaint Desk & Triage)
-- ----------------------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  customer_label text not null,
  channel text not null default 'WhatsApp'
    check (channel in ('WhatsApp', 'Facebook', 'SMS', 'Email', 'In-Store', 'Phone')),
  message_text text not null,
  received_at timestamptz not null default now(),
  classification text not null default 'QUESTION'
    check (classification in ('COMPLAINT', 'QUESTION', 'PRAISE')),
  category text not null default 'General Inquiry',
  is_complaint boolean not null default false,
  priority text not null default 'LOW'
    check (priority in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  confidence numeric(5,2) not null default 0 check (confidence >= 0 and confidence <= 100),
  matched_signals_json jsonb not null default '{}'::jsonb,
  draft_reply text,
  reply_status text not null default 'DRAFT'
    check (reply_status in ('DRAFT', 'SENT', 'SKIPPED')),
  resolution_status text not null default 'OPEN'
    check (resolution_status in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CREDIT_ISSUED')),
  triage_engine text not null default 'RULE_BASED'
    check (triage_engine in ('RULE_BASED', 'LLM')),
  credit_note_invoice_id uuid references public.invoices(id) on delete set null,
  is_favorite boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_messages_classification on public.messages (classification, priority);
create index if not exists idx_messages_received_at on public.messages (received_at desc);

drop trigger if exists trg_messages_updated_at on public.messages;
create trigger trg_messages_updated_at
  before update on public.messages
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Core: Activity Logs (Audit Diffs — before/after JSON)
-- ----------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text,
  actor_role text,
  entity_type text not null,
  entity_id text,
  action text not null,
  summary text not null,
  before_json jsonb,
  after_json jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_created on public.activity_logs (created_at desc);

-- ----------------------------------------------------------------------------
-- Core: Notifications (Realtime Alerts)
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  severity text not null default 'info'
    check (severity in ('info', 'warning', 'critical', 'success')),
  module text not null default 'system',
  link_route text,
  is_read boolean not null default false,
  target_role text,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_unread on public.notifications (is_read, created_at desc);

-- ----------------------------------------------------------------------------
-- P2 Reserve: Purchase Orders & Line Items
-- ----------------------------------------------------------------------------
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text unique not null,
  supplier_id uuid references public.suppliers(id) on delete set null,
  branch_id uuid references public.branches(id) on delete set null,
  status text not null default 'DRAFT'
    check (status in ('DRAFT', 'ORDERED', 'RECEIVED', 'CANCELLED')),
  expected_date date,
  total_cost numeric(12,2) not null default 0 check (total_cost >= 0),
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  qty_ordered integer not null check (qty_ordered > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0)
);

-- ----------------------------------------------------------------------------
-- P2 Reserve: Approvals (Low-margin price sign-offs)
-- ----------------------------------------------------------------------------
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  requested_by uuid references public.profiles(id) on delete set null,
  reviewed_by uuid references public.profiles(id) on delete set null,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  payload_json jsonb not null default '{}'::jsonb,
  decision_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- Enable Realtime on notifications & key operational tables (safe idempotent block)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.notifications; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.invoices; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.products; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
  end if;
end $$;

-- ============================================================================
-- DokanPulse — Migration 002: Default-Deny RBAC & Row-Level Security Policies
-- Roles: admin | manager | staff | viewer
-- Default Deny: Authenticated users without an active profile row have zero access
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Security-Definer Helpers (avoids recursive RLS lookups on profiles)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active = true
  limit 1;
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_role() is not null;
$$;

create or replace function public.has_any_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = any(allowed_roles), false);
$$;

-- ----------------------------------------------------------------------------
-- Enable RLS on ALL tables (default-deny)
-- ----------------------------------------------------------------------------
alter table public.branches enable row level security;
alter table public.suppliers enable row level security;
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.products enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_payments enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.pricing_scenarios enable row level security;
alter table public.leads enable row level security;
alter table public.messages enable row level security;
alter table public.activity_logs enable row level security;
alter table public.notifications enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.approvals enable row level security;

-- ----------------------------------------------------------------------------
-- Profiles
-- ----------------------------------------------------------------------------
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated" on public.profiles
  for select using (id = auth.uid() or public.has_any_role(array['admin','manager','staff','viewer']));

drop policy if exists "profiles_update_self_prefs" on public.profiles;
create policy "profiles_update_self_prefs" on public.profiles
  for update
  using (id = auth.uid() or public.has_any_role(array['admin']))
  with check (
    public.has_any_role(array['admin'])
    or (id = auth.uid() and role = public.current_user_role())
  );

drop policy if exists "profiles_admin_insert" on public.profiles;
create policy "profiles_admin_insert" on public.profiles
  for insert with check (public.has_any_role(array['admin']));

drop policy if exists "profiles_admin_delete" on public.profiles;
create policy "profiles_admin_delete" on public.profiles
  for delete using (public.has_any_role(array['admin']));

-- ----------------------------------------------------------------------------
-- Settings (admin writes, all active roles read)
-- ----------------------------------------------------------------------------
drop policy if exists "settings_select_all" on public.settings;
create policy "settings_select_all" on public.settings
  for select using (public.is_active_user());

drop policy if exists "settings_admin_write" on public.settings;
create policy "settings_admin_write" on public.settings
  for all
  using (public.has_any_role(array['admin']))
  with check (public.has_any_role(array['admin']));

-- ----------------------------------------------------------------------------
-- Products (all active read; staff/manager/admin create & update; manager/admin delete)
-- ----------------------------------------------------------------------------
drop policy if exists "products_select_all" on public.products;
create policy "products_select_all" on public.products
  for select using (public.is_active_user());

drop policy if exists "products_insert_ops" on public.products;
create policy "products_insert_ops" on public.products
  for insert with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "products_update_ops" on public.products;
create policy "products_update_ops" on public.products
  for update
  using (public.has_any_role(array['admin','manager','staff']))
  with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "products_delete_mgr" on public.products;
create policy "products_delete_mgr" on public.products
  for delete using (public.has_any_role(array['admin','manager']));

-- ----------------------------------------------------------------------------
-- Invoices (all active read; staff/manager/admin insert & update; manager/admin delete)
-- ----------------------------------------------------------------------------
drop policy if exists "invoices_select_all" on public.invoices;
create policy "invoices_select_all" on public.invoices
  for select using (public.is_active_user());

drop policy if exists "invoices_insert_ops" on public.invoices;
create policy "invoices_insert_ops" on public.invoices
  for insert with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "invoices_update_ops" on public.invoices;
create policy "invoices_update_ops" on public.invoices
  for update
  using (public.has_any_role(array['admin','manager','staff']))
  with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "invoices_delete_mgr" on public.invoices;
create policy "invoices_delete_mgr" on public.invoices
  for delete using (public.has_any_role(array['admin','manager']));

-- ----------------------------------------------------------------------------
-- Invoice Payments (append-only for staff/manager/admin)
-- ----------------------------------------------------------------------------
drop policy if exists "invoice_payments_select_all" on public.invoice_payments;
create policy "invoice_payments_select_all" on public.invoice_payments
  for select using (public.is_active_user());

drop policy if exists "invoice_payments_insert_ops" on public.invoice_payments;
create policy "invoice_payments_insert_ops" on public.invoice_payments
  for insert with check (public.has_any_role(array['admin','manager','staff']));

-- ----------------------------------------------------------------------------
-- Inventory Movements (append-only ledger; no UPDATE/DELETE via client)
-- ----------------------------------------------------------------------------
drop policy if exists "inventory_movements_select_all" on public.inventory_movements;
create policy "inventory_movements_select_all" on public.inventory_movements
  for select using (public.is_active_user());

drop policy if exists "inventory_movements_insert_ops" on public.inventory_movements;
create policy "inventory_movements_insert_ops" on public.inventory_movements
  for insert with check (public.has_any_role(array['admin','manager','staff']));

-- ----------------------------------------------------------------------------
-- Pricing Scenarios
-- ----------------------------------------------------------------------------
drop policy if exists "pricing_select_all" on public.pricing_scenarios;
create policy "pricing_select_all" on public.pricing_scenarios
  for select using (public.is_active_user());

drop policy if exists "pricing_insert_ops" on public.pricing_scenarios;
create policy "pricing_insert_ops" on public.pricing_scenarios
  for insert with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "pricing_update_ops" on public.pricing_scenarios;
create policy "pricing_update_ops" on public.pricing_scenarios
  for update
  using (public.has_any_role(array['admin','manager','staff']))
  with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "pricing_delete_mgr" on public.pricing_scenarios;
create policy "pricing_delete_mgr" on public.pricing_scenarios
  for delete using (public.has_any_role(array['admin','manager']));

-- ----------------------------------------------------------------------------
-- Leads
-- ----------------------------------------------------------------------------
drop policy if exists "leads_select_all" on public.leads;
create policy "leads_select_all" on public.leads
  for select using (public.is_active_user());

drop policy if exists "leads_insert_ops" on public.leads;
create policy "leads_insert_ops" on public.leads
  for insert with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "leads_update_ops" on public.leads;
create policy "leads_update_ops" on public.leads
  for update
  using (public.has_any_role(array['admin','manager','staff']))
  with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "leads_delete_mgr" on public.leads;
create policy "leads_delete_mgr" on public.leads
  for delete using (public.has_any_role(array['admin','manager']));

-- ----------------------------------------------------------------------------
-- Messages (Complaints & Triage; staff cannot resolve CRITICAL complaints)
-- ----------------------------------------------------------------------------
drop policy if exists "messages_select_all" on public.messages;
create policy "messages_select_all" on public.messages
  for select using (public.is_active_user());

drop policy if exists "messages_insert_ops" on public.messages;
create policy "messages_insert_ops" on public.messages
  for insert with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "messages_update_ops" on public.messages;
create policy "messages_update_ops" on public.messages
  for update
  using (public.has_any_role(array['admin','manager','staff']))
  with check (
    public.has_any_role(array['admin','manager'])
    or (
      public.has_any_role(array['staff'])
      and not (priority = 'CRITICAL' and resolution_status in ('RESOLVED', 'CREDIT_ISSUED'))
    )
  );

drop policy if exists "messages_delete_mgr" on public.messages;
create policy "messages_delete_mgr" on public.messages
  for delete using (public.has_any_role(array['admin','manager']));

-- ----------------------------------------------------------------------------
-- Activity Logs (audit trail: admin/manager read; ops append-only)
-- ----------------------------------------------------------------------------
drop policy if exists "activity_logs_select_mgr" on public.activity_logs;
create policy "activity_logs_select_mgr" on public.activity_logs
  for select using (public.has_any_role(array['admin','manager']));

drop policy if exists "activity_logs_insert_ops" on public.activity_logs;
create policy "activity_logs_insert_ops" on public.activity_logs
  for insert with check (public.has_any_role(array['admin','manager','staff']));

-- ----------------------------------------------------------------------------
-- Notifications
-- ----------------------------------------------------------------------------
drop policy if exists "notifications_select_all" on public.notifications;
create policy "notifications_select_all" on public.notifications
  for select using (public.is_active_user());

drop policy if exists "notifications_insert_ops" on public.notifications;
create policy "notifications_insert_ops" on public.notifications
  for insert with check (public.has_any_role(array['admin','manager','staff']));

drop policy if exists "notifications_update_all" on public.notifications;
create policy "notifications_update_all" on public.notifications
  for update
  using (public.is_active_user())
  with check (public.is_active_user());

-- ----------------------------------------------------------------------------
-- P2 Reserve Tables: Branches, Suppliers, Purchase Orders, Approvals
-- ----------------------------------------------------------------------------
drop policy if exists "branches_select_all" on public.branches;
create policy "branches_select_all" on public.branches for select using (public.is_active_user());
drop policy if exists "branches_admin_write" on public.branches;
create policy "branches_admin_write" on public.branches for all
  using (public.has_any_role(array['admin'])) with check (public.has_any_role(array['admin']));

drop policy if exists "suppliers_select_all" on public.suppliers;
create policy "suppliers_select_all" on public.suppliers for select using (public.is_active_user());
drop policy if exists "suppliers_mgr_write" on public.suppliers;
create policy "suppliers_mgr_write" on public.suppliers for all
  using (public.has_any_role(array['admin','manager'])) with check (public.has_any_role(array['admin','manager']));

drop policy if exists "po_select_all" on public.purchase_orders;
create policy "po_select_all" on public.purchase_orders for select using (public.is_active_user());
drop policy if exists "po_mgr_write" on public.purchase_orders;
create policy "po_mgr_write" on public.purchase_orders for all
  using (public.has_any_role(array['admin','manager'])) with check (public.has_any_role(array['admin','manager']));

drop policy if exists "po_items_select_all" on public.purchase_order_items;
create policy "po_items_select_all" on public.purchase_order_items for select using (public.is_active_user());
drop policy if exists "po_items_mgr_write" on public.purchase_order_items;
create policy "po_items_mgr_write" on public.purchase_order_items for all
  using (public.has_any_role(array['admin','manager'])) with check (public.has_any_role(array['admin','manager']));

drop policy if exists "approvals_select_all" on public.approvals;
create policy "approvals_select_all" on public.approvals for select using (public.is_active_user());
drop policy if exists "approvals_insert_ops" on public.approvals;
create policy "approvals_insert_ops" on public.approvals for insert
  with check (public.has_any_role(array['admin','manager','staff']));
drop policy if exists "approvals_update_mgr" on public.approvals;
create policy "approvals_update_mgr" on public.approvals for update
  using (public.has_any_role(array['admin','manager'])) with check (public.has_any_role(array['admin','manager']));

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
