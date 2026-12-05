-- Step 10: give active Pro test subscriptions 50 analyses per UTC month.
-- Free accounts keep the existing five-request allowance.

alter table public.analysis_usage
  drop constraint if exists analysis_usage_analyses_used_check;

alter table public.analysis_usage
  add constraint analysis_usage_analyses_used_check
  check (analyses_used between 0 and 50);

create or replace function public.get_analysis_usage()
returns table (
  analyses_used integer,
  quota_limit integer,
  resets_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_month_start date := pg_catalog.date_trunc('month', pg_catalog.timezone('UTC', pg_catalog.now()))::date;
  v_quota_limit integer := 5;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if exists (
    select 1
    from public.account_subscriptions as subscription
    where subscription.user_id = v_user_id
      and subscription.provider = 'stripe'
      and subscription.plan_key = 'pro'
      and subscription.status in ('active', 'trialing')
      and (subscription.current_period_ends_at is null or subscription.current_period_ends_at > v_now)
  ) then
    v_quota_limit := 50;
  end if;

  return query
    select
      coalesce(usage_row.analyses_used, 0),
      v_quota_limit,
      ((v_month_start + interval '1 month')::timestamp at time zone 'UTC')
    from (select 1) as seed
    left join public.analysis_usage as usage_row
      on usage_row.user_id = v_user_id
      and usage_row.period_start = v_month_start;
end;
$function$;

create or replace function public.consume_analysis_quota()
returns table (
  allowed boolean,
  analyses_used integer,
  quota_limit integer,
  resets_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_month_start date := pg_catalog.date_trunc('month', pg_catalog.timezone('UTC', pg_catalog.now()))::date;
  v_quota_limit integer := 5;
  v_analyses_used integer := null;
  v_resets_at timestamptz := ((pg_catalog.date_trunc('month', pg_catalog.timezone('UTC', pg_catalog.now())) + interval '1 month') at time zone 'UTC');
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if exists (
    select 1
    from public.account_subscriptions as subscription
    where subscription.user_id = v_user_id
      and subscription.provider = 'stripe'
      and subscription.plan_key = 'pro'
      and subscription.status in ('active', 'trialing')
      and (subscription.current_period_ends_at is null or subscription.current_period_ends_at > v_now)
  ) then
    v_quota_limit := 50;
  end if;

  -- The conditional upsert serializes concurrent requests for the same account.
  -- A plan change never resets the counter; Pro users retain their existing usage.
  insert into public.analysis_usage as usage_row (user_id, period_start, analyses_used)
  values (v_user_id, v_month_start, 1)
  on conflict (user_id, period_start) do update
    set analyses_used = usage_row.analyses_used + 1
    where usage_row.analyses_used < v_quota_limit
  returning usage_row.analyses_used into v_analyses_used;

  if v_analyses_used is null then
    select usage_row.analyses_used
      into v_analyses_used
      from public.analysis_usage as usage_row
      where usage_row.user_id = v_user_id
        and usage_row.period_start = v_month_start;

    return query select false, coalesce(v_analyses_used, 0), v_quota_limit, v_resets_at;
    return;
  end if;

  return query select true, v_analyses_used, v_quota_limit, v_resets_at;
end;
$function$;

revoke all on function public.get_analysis_usage() from public, anon;
revoke all on function public.consume_analysis_quota() from public, anon;
grant execute on function public.get_analysis_usage() to authenticated;
grant execute on function public.consume_analysis_quota() to authenticated;

notify pgrst, 'reload schema';
