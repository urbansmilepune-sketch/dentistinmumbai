-- Dentist recommendations, step 2: products (approved 3 Dec 2026,
-- recommendations/mockup.html). Run by hand in the Supabase SQL editor,
-- AFTER 20261203170000_recommendations.sql. Safe to run more than once.
--
-- 1. products: a simple list dentists add to (name, brand, category).
--    No company accounts and no paid placement: the order on /products is
--    by how many dentists recommend a product. Admin > Products merges
--    duplicates ("Tetric N-Ceram" vs "Tetric n ceram") and hides junk.
-- 2. "Which product do you use for ...?" questions: a Question post with a
--    product_category, and replies that can point at a product.
--
-- Server-only like the other network tables (RLS on, no policies).

create table if not exists public.products (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 80),
  brand        text check (brand is null or char_length(brand) <= 60),
  category     text not null default 'other',
  added_by     uuid references public.dentists(id) on delete set null,
  status       text not null default 'live' check (status in ('live', 'hidden', 'merged')),
  merged_into  uuid references public.products(id) on delete set null,
  created_at   timestamptz not null default now()
);
create unique index if not exists products_live_name_idx
  on public.products (lower(name), lower(coalesce(brand, ''))) where status = 'live';
create index if not exists products_category_idx on public.products (status, category);
alter table public.products enable row level security;

alter table public.network_posts add column if not exists product_category text;
alter table public.network_post_replies add column if not exists product_id uuid references public.products(id) on delete set null;
