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
