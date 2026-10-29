-- Step 6: allow at most five Gemini requests per signed-in account per UTC month.
-- Each request is counted before it is sent, including requests that later fail.

create table if not exists public.analysis_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  period_start date not null,
  analyses_used integer not null default 0
    check (analyses_used between 0 and 5),
  primary key (user_id, period_start)
);

alter table public.analysis_usage enable row level security;
revoke all privileges on table public.analysis_usage from public, anon, authenticated;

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
  v_month_start date := date_trunc('month', timezone('UTC', now()))::date;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return query
    select
      coalesce(usage_row.analyses_used, 0),
      5,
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
  v_month_start date := date_trunc('month', timezone('UTC', now()))::date;
  v_analyses_used integer := null;
  v_resets_at timestamptz := ((date_trunc('month', timezone('UTC', now())) + interval '1 month') at time zone 'UTC');
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- The conditional upsert serializes concurrent requests for the same account.
  -- Once the row reaches five, no sixth request can reserve a slot.
  insert into public.analysis_usage as usage_row (user_id, period_start, analyses_used)
  values (v_user_id, v_month_start, 1)
  on conflict (user_id, period_start) do update
    set analyses_used = usage_row.analyses_used + 1
    where usage_row.analyses_used < 5
  returning usage_row.analyses_used into v_analyses_used;

  if v_analyses_used is null then
    select usage_row.analyses_used
      into v_analyses_used
      from public.analysis_usage as usage_row
      where usage_row.user_id = v_user_id
        and usage_row.period_start = v_month_start;

    return query select false, coalesce(v_analyses_used, 0), 5, v_resets_at;
    return;
  end if;

  return query select true, v_analyses_used, 5, v_resets_at;
end;
$function$;

revoke all on function public.get_analysis_usage() from public, anon;
revoke all on function public.consume_analysis_quota() from public, anon;
grant execute on function public.get_analysis_usage() to authenticated;
grant execute on function public.consume_analysis_quota() to authenticated;
