create extension if not exists "pgcrypto";

create table if not exists public.vault_items (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null,
  title text not null default '',
  content text not null default '',
  content_type text not null default 'Text',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vault_items_vault_id on public.vault_items (vault_id);
create index if not exists idx_vault_items_created_at on public.vault_items (created_at desc);
create index if not exists idx_vault_items_content_type on public.vault_items (content_type);

alter table public.vault_items enable row level security;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'vault_items'
  loop
    execute format('drop policy if exists %I on public.vault_items', existing_policy.policyname);
  end loop;
end;
$$;

create policy "Users can view own vault items"
  on public.vault_items for select to authenticated
  using (vault_id = (select auth.uid()));

create policy "Users can insert own vault items"
  on public.vault_items for insert to authenticated
  with check (vault_id = (select auth.uid()));

create policy "Users can update own vault items"
  on public.vault_items for update to authenticated
  using (vault_id = (select auth.uid()))
  with check (vault_id = (select auth.uid()));

create policy "Users can delete own vault items"
  on public.vault_items for delete to authenticated
  using (vault_id = (select auth.uid()));

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists set_vault_items_updated_at on public.vault_items;
create trigger set_vault_items_updated_at
before update on public.vault_items
for each row
execute function public.set_updated_at();
