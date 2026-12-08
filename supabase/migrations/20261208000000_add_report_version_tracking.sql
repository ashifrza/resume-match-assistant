-- Step 20: link a re-run report to the report it was based on.
-- Run this migration in the Supabase SQL Editor before using version comparisons.

alter table public.resume_analyses
  add column if not exists source_analysis_id uuid
    references public.resume_analyses (id) on delete set null;

create index if not exists resume_analyses_source_analysis_id_idx
  on public.resume_analyses (source_analysis_id)
  where source_analysis_id is not null;

create or replace function public.validate_resume_analysis_source()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_source_user_id uuid;
begin
  if new.source_analysis_id is null then
    return new;
  end if;

  if new.source_analysis_id = new.id then
    raise exception 'A report cannot be its own source';
  end if;

  select source.user_id
    into v_source_user_id
    from public.resume_analyses as source
   where source.id = new.source_analysis_id;

  if v_source_user_id is null or v_source_user_id <> new.user_id then
    raise exception 'A source report must belong to the same account';
  end if;

  return new;
end;
$function$;

revoke all on function public.validate_resume_analysis_source() from public, anon, authenticated;

drop trigger if exists resume_analyses_validate_source on public.resume_analyses;
create trigger resume_analyses_validate_source
  before insert or update of source_analysis_id, user_id
  on public.resume_analyses
  for each row
  execute function public.validate_resume_analysis_source();
