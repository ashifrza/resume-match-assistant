-- Step 8: store provider-synced subscription state without allowing clients to edit it.
-- Checkout and webhook handling are added in the next billing step.

create table if not exists public.account_subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null default 'stripe'
    check (provider = 'stripe'),
  provider_customer_id text unique,
  provider_subscription_id text unique,
  provider_price_id text,
  plan_key text not null
    check (char_length(btrim(plan_key)) between 1 and 64),
  status text not null
    check (status in ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')),
  current_period_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.account_subscriptions enable row level security;
revoke all privileges on table public.account_subscriptions from public, anon, authenticated;
grant select on table public.account_subscriptions to authenticated;

drop policy if exists account_subscriptions_select_own on public.account_subscriptions;
create policy account_subscriptions_select_own
  on public.account_subscriptions
  for select
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

comment on table public.account_subscriptions is
  'Subscription state synchronized by the billing provider webhook. Client users can read only their own row.';
