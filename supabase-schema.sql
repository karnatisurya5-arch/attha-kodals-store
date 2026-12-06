-- Attha Kodals Homemade Foods: Supabase starter schema
-- Run in Supabase SQL Editor. Create owner users through Supabase Auth.
create table if not exists public.products (
 id text primary key,
 name text not null,
 category text not null,
 description text not null default '',
 price numeric(10,2) not null check (price >= 0),
 mrp numeric(10,2) check (mrp is null or mrp >= price),
 weight text not null default '',
 weight_pending boolean not null default false,
 image_path text,
 image_attribution text,
 image_source_url text,
 featured boolean not null default false,
 is_active boolean not null default true,
 stock_status text not null default 'in_stock' check (stock_status in ('in_stock','out_of_stock','preorder')),
 sort_order integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.products add column if not exists featured boolean not null default false;
alter table public.products add column if not exists weight_pending boolean not null default false;
alter table public.products add column if not exists image_attribution text;
alter table public.products add column if not exists image_source_url text;
update public.products set category = 'Veg Pickles' where category in ('Pickles','Traditional Pickles');
update public.products set category = 'Sweets' where category = 'Traditional Sweets';
create table if not exists public.admin_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null default 'owner' check (role in ('owner','staff')),
 created_at timestamptz not null default now()
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 customer_name text not null,
 phone text not null,
 email text,
 address jsonb not null,
 items jsonb not null,
 subtotal numeric(10,2) not null,
 shipping_amount numeric(10,2),
 total_amount numeric(10,2),
 payment_status text not null default 'pending',
 order_status text not null default 'new',
 created_at timestamptz not null default now()
);
alter table public.products enable row level security;
alter table public.admin_users enable row level security;
alter table public.orders enable row level security;
create or replace function public.is_store_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.admin_users where user_id=auth.uid()) $$;
drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products" on public.products for select using (is_active = true);
drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products for all using (public.is_store_admin()) with check (public.is_store_admin());
drop policy if exists "Admins read admin users" on public.admin_users;
create policy "Admins read admin users" on public.admin_users for select using (user_id=auth.uid() or public.is_store_admin());
drop policy if exists "Admins read orders" on public.orders;
create policy "Admins read orders" on public.orders for select using (public.is_store_admin());
drop policy if exists "Admins update orders" on public.orders;
create policy "Admins update orders" on public.orders for update using (public.is_store_admin()) with check (public.is_store_admin());
-- Public order creation is intentionally not enabled in this starter.
-- Add a server-side checkout function/Edge Function with validation, rate limiting
-- and spam protection before accepting online orders.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;
drop policy if exists "Anyone can view product images" on storage.objects;
create policy "Anyone can view product images" on storage.objects
for select using (bucket_id = 'product-images');
drop policy if exists "Store admins upload product images" on storage.objects;
create policy "Store admins upload product images" on storage.objects
for insert to authenticated with check (bucket_id = 'product-images' and public.is_store_admin());
drop policy if exists "Store admins update product images" on storage.objects;
create policy "Store admins update product images" on storage.objects
for update to authenticated using (bucket_id = 'product-images' and public.is_store_admin())
with check (bucket_id = 'product-images' and public.is_store_admin());
drop policy if exists "Store admins delete product images" on storage.objects;
create policy "Store admins delete product images" on storage.objects
for delete to authenticated using (bucket_id = 'product-images' and public.is_store_admin());
