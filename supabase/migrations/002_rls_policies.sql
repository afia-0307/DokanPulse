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
