-- Silhouette Cloud Sync Foundation
-- Target: Supabase PostgreSQL. SQLite remains the local source of truth.

begin;

create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'sync_status') then
    create type public.sync_status as enum ('pending', 'syncing', 'synced', 'failed');
  end if;
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum ('Staff', 'Admin', 'Manager', 'CEO');
  end if;
end $$;

create or replace function public.jwt_branch_id()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() ->> 'branch_id', ''),
    nullif((auth.jwt() -> 'app_metadata') ->> 'branch_id', ''),
    'BR001'
  );
$$;

create or replace function public.jwt_app_role()
returns text
language sql
stable
as $$
  select coalesce(
    nullif(auth.jwt() ->> 'app_role', ''),
    nullif((auth.jwt() -> 'app_metadata') ->> 'role', ''),
    'Staff'
  );
$$;

create table if not exists public.branches (
  id text primary key,
  name text not null,
  location text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.branches (id, name, location)
values ('BR001', 'Abuja', 'Abuja')
on conflict (id) do update
set name = excluded.name,
    location = excluded.location,
    updated_at = now();

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  auth_user_id uuid references auth.users(id),
  username text not null,
  password_hash text,
  role public.app_role not null default 'Staff',
  full_name text not null,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, username)
);

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  pid text,
  patient_name text not null,
  contact text,
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, pid)
);

create table if not exists public.pr_contacts (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  legacy_id text,
  name text not null,
  phone text not null,
  hospital text,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, legacy_id)
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  legacy_id text,
  name text not null,
  category text not null,
  price numeric(12, 2),
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, legacy_id)
);

create table if not exists public.billing_orders (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  order_number text not null,
  patient_id uuid references public.patients(id),
  patient_name text not null,
  pid text,
  discount numeric(12, 2),
  total numeric(12, 2) not null,
  status text not null,
  referred_by text not null,
  referred_hospital text,
  date timestamptz not null,
  time text,
  staff_name text not null,
  payment_method text not null,
  payment_status text not null,
  amount_paid numeric(12, 2) not null default 0,
  balance numeric(12, 2) not null default 0,
  split_payments jsonb,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, order_number)
);

create table if not exists public.billing_order_services (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  order_id uuid not null references public.billing_orders(id) on delete cascade,
  order_number text,
  line_index integer not null,
  name text not null,
  category text not null,
  price numeric(12, 2) not null,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (order_id, line_index)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  order_id uuid not null references public.billing_orders(id) on delete cascade,
  payment_method text not null,
  payment_status text not null,
  amount_paid numeric(12, 2) not null default 0,
  balance numeric(12, 2) not null default 0,
  split_payments jsonb,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text
);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  order_id uuid not null references public.billing_orders(id) on delete cascade,
  receipt_number text not null,
  issued_at timestamptz,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, receipt_number)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  expense_number text not null,
  date date not null,
  purpose text not null,
  category text not null,
  amount numeric(12, 2) not null,
  note text,
  created_by text not null,
  created_at_source timestamptz,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, expense_number)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  legacy_id text,
  timestamp timestamptz not null,
  user_name text not null,
  user_role text not null,
  action text not null,
  details text not null,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text
);

create table if not exists public.drafts (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  draft_key text not null,
  patient_name text,
  pid text,
  contact text,
  referred_by text,
  referring_hospital text,
  staff_name text,
  selected_services jsonb not null default '[]'::jsonb,
  discount numeric(12, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  payment_method text not null default 'cash',
  amount_paid numeric(12, 2) not null default 0,
  balance numeric(12, 2) not null default 0,
  payment_status text not null default 'full',
  split_payments jsonb not null default '{"cash":0,"pos":0,"transfer":0}'::jsonb,
  last_saved timestamptz,
  billing_step integer,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text,
  unique (branch_id, draft_key)
);

create table if not exists public.company_profiles (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id) unique,
  name text not null,
  address text not null,
  email text not null,
  contact text not null,
  logo text not null,
  sync_status public.sync_status not null default 'synced',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_synced_at timestamptz,
  record_hash text
);

create table if not exists public.sync_events (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  entity_type text not null,
  entity_id uuid,
  action_type text not null,
  status text not null,
  retry_count integer not null default 0,
  details jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  entity_type text not null,
  entity_id uuid not null,
  local_updated_at timestamptz,
  remote_updated_at timestamptz,
  resolution text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_users_branch_role on public.app_users(branch_id, role);
create index if not exists idx_patients_branch_updated on public.patients(branch_id, updated_at desc);
create index if not exists idx_patients_name on public.patients(patient_name);
create index if not exists idx_pr_contacts_branch_name on public.pr_contacts(branch_id, name);
create index if not exists idx_inventory_branch_category on public.inventory_items(branch_id, category);
create index if not exists idx_orders_branch_date on public.billing_orders(branch_id, date desc);
create index if not exists idx_orders_branch_pid on public.billing_orders(branch_id, pid);
create index if not exists idx_orders_branch_status on public.billing_orders(branch_id, status);
create index if not exists idx_order_services_order on public.billing_order_services(order_id, line_index);
create index if not exists idx_payments_branch_order on public.payments(branch_id, order_id);
create index if not exists idx_receipts_branch_order on public.receipts(branch_id, order_id);
create index if not exists idx_expenses_branch_date on public.expenses(branch_id, date desc);
create index if not exists idx_audit_branch_timestamp on public.audit_logs(branch_id, timestamp desc);
create index if not exists idx_drafts_branch_updated on public.drafts(branch_id, updated_at desc);
create index if not exists idx_sync_events_branch_created on public.sync_events(branch_id, created_at desc);
create index if not exists idx_sync_conflicts_branch_created on public.sync_conflicts(branch_id, created_at desc);

alter table public.branches enable row level security;
alter table public.app_users enable row level security;
alter table public.patients enable row level security;
alter table public.pr_contacts enable row level security;
alter table public.inventory_items enable row level security;
alter table public.billing_orders enable row level security;
alter table public.billing_order_services enable row level security;
alter table public.payments enable row level security;
alter table public.receipts enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_logs enable row level security;
alter table public.drafts enable row level security;
alter table public.company_profiles enable row level security;
alter table public.sync_events enable row level security;
alter table public.sync_conflicts enable row level security;

drop policy if exists branches_authenticated_read on public.branches;
create policy branches_authenticated_read
on public.branches
for select
to authenticated
using (true);

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'app_users',
    'patients',
    'pr_contacts',
    'inventory_items',
    'billing_orders',
    'billing_order_services',
    'payments',
    'receipts',
    'expenses',
    'audit_logs',
    'drafts',
    'company_profiles',
    'sync_events',
    'sync_conflicts'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', tbl || '_branch_read', tbl);
    execute format(
      'create policy %I on public.%I for select to authenticated using (branch_id = public.jwt_branch_id() or public.jwt_app_role() in (''CEO'', ''Admin'', ''Manager''))',
      tbl || '_branch_read',
      tbl
    );
    execute format('drop policy if exists %I on public.%I', tbl || '_branch_write', tbl);
    execute format(
      'create policy %I on public.%I for all to authenticated using (branch_id = public.jwt_branch_id() or public.jwt_app_role() in (''CEO'', ''Admin'')) with check (branch_id = public.jwt_branch_id() or public.jwt_app_role() in (''CEO'', ''Admin''))',
      tbl || '_branch_write',
      tbl
    );
  end loop;
end $$;

create or replace function public.get_sync_health(p_branch_id text default public.jwt_branch_id())
returns table (
  branch_id text,
  pending_records bigint,
  failed_records bigint,
  last_successful_sync timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    p_branch_id,
    coalesce((select count(*) from public.sync_events where sync_events.branch_id = p_branch_id and status in ('PENDING', 'PROCESSING')), 0),
    coalesce((select count(*) from public.sync_events where sync_events.branch_id = p_branch_id and status = 'FAILED'), 0),
    (select max(created_at) from public.sync_events where sync_events.branch_id = p_branch_id and status = 'SYNCED');
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'branches',
    'app_users',
    'patients',
    'pr_contacts',
    'inventory_items',
    'billing_orders',
    'billing_order_services',
    'payments',
    'receipts',
    'expenses',
    'audit_logs',
    'drafts',
    'company_profiles',
    'sync_events',
    'sync_conflicts'
  ]
  loop
    begin
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    exception
      when undefined_object then
        null;
    end;
  end loop;
end $$;

commit;
