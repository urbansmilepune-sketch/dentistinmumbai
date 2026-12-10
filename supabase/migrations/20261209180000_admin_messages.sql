-- Admin > Messages (9 Dec 2026): WhatsApp + Email + SMS to dentists from
-- ready templates. Run once in Supabase SQL Editor. Safe to run twice.
-- Only the server (service role) reads and writes these tables.

create table if not exists public.admin_message_campaigns (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  created_by      text not null,
  template_id     text not null,
  template_label  text,
  fields          jsonb not null default '{}'::jsonb,
  channels        text[] not null,
  audience        jsonb not null default '{}'::jsonb,
  audience_label  text,
  kind            text not null check (kind in ('account', 'promo')),
  recipient_count integer not null default 0,
  cost_estimate   numeric(10,2),
  send_after      timestamptz not null default now(),
  status          text not null default 'queued' check (status in ('queued', 'sending', 'paused', 'done', 'cancelled')),
  finished_at     timestamptz,
  is_test         boolean not null default false
);
create index if not exists admin_message_campaigns_created_idx on public.admin_message_campaigns (created_at desc);
create index if not exists admin_message_campaigns_status_idx on public.admin_message_campaigns (status, send_after);
alter table public.admin_message_campaigns enable row level security;

create table if not exists public.admin_message_recipients (
  id          bigint generated always as identity primary key,
  campaign_id uuid not null references public.admin_message_campaigns(id) on delete cascade,
  dentist_id  uuid references public.dentists(id) on delete set null,
  channel     text not null check (channel in ('whatsapp', 'email', 'sms')),
  to_address  text not null,
  vars        jsonb not null default '{}'::jsonb,
  status      text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'skipped')),
  provider_id text,
  error       text,
  sent_at     timestamptz,
  updated_at  timestamptz not null default now()
);
create index if not exists admin_message_recipients_campaign_idx on public.admin_message_recipients (campaign_id, status);
create index if not exists admin_message_recipients_provider_idx on public.admin_message_recipients (provider_id) where provider_id is not null;
create index if not exists admin_message_recipients_dentist_idx on public.admin_message_recipients (dentist_id, channel, sent_at desc);
alter table public.admin_message_recipients enable row level security;

create table if not exists public.admin_message_template_settings (
  template_id     text primary key,
  whatsapp_live   boolean not null default false,
  sms_template_id text,
  updated_at      timestamptz not null default now()
);
alter table public.admin_message_template_settings enable row level security;

-- Check: should show 3 rows, all rls_on = true.
select relname as table_name, relrowsecurity as rls_on
from pg_class where relname in ('admin_message_campaigns', 'admin_message_recipients', 'admin_message_template_settings')
order by relname;
