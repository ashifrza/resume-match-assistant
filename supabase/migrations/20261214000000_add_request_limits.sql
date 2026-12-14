-- Sliding windows for server requests. The app sends an opaque HMAC, never the email or IP.
create table public.request_windows (
  bucket text primary key check (bucket ~ '^[0-9a-f]{64}$'),
  hits timestamptz[] not null,
  expires_at timestamptz not null
);
create index request_windows_expiry on public.request_windows (expires_at);
alter table public.request_windows enable row level security;
revoke all on public.request_windows from public, anon, authenticated;
grant select, insert, update, delete on public.request_windows to service_role;

-- Return zero on admission or seconds remaining. Only the server chooses the limits.
create function public.take_request_slot(p_key text, p_limit integer, p_seconds integer)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_window interval := make_interval(secs => p_seconds);
  v_now timestamptz;
  v_hits timestamptz[];
begin
  if p_limit is null or p_limit not between 1 and 100
     or p_seconds is null or p_seconds not between 1 and 3600 then
    raise exception 'Invalid request window';
  end if;

  -- Lock before sampling time. Concurrent first requests serialize on the unique key.
  insert into public.request_windows (bucket, hits, expires_at)
  values (p_key, '{}', clock_timestamp() + v_window)
  on conflict (bucket) do update set bucket = excluded.bucket
  returning hits into v_hits;

  v_now := clock_timestamp();
  v_hits := array(select t from unnest(v_hits) as t where t > v_now - v_window order by t);
  if cardinality(v_hits) >= p_limit then
    return greatest(1, ceil(extract(epoch from (v_hits[1] + v_window - v_now)))::integer);
  end if;

  update public.request_windows
  set hits = array_append(v_hits, v_now), expires_at = v_now + v_window
  where bucket = p_key;

  -- Bound cleanup work and avoid waiting on other active buckets.
  delete from public.request_windows
  where bucket in (
    select bucket from public.request_windows
    where expires_at <= v_now order by expires_at limit 32 for update skip locked
  );
  return 0;
end;
$$;
revoke all on function public.take_request_slot(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_request_slot(text, integer, integer) to service_role;
