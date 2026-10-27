-- Step 3: create private saved-analysis records.
-- Run this migration in the Supabase SQL Editor for the learning project.

create table if not exists public.resume_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  role_title text not null
    check (char_length(btrim(role_title)) between 1 and 120),
  company_name text
    check (company_name is null or char_length(btrim(company_name)) <= 160),
  resume_text text not null
    check (char_length(btrim(resume_text)) between 1 and 50000),
  job_description text not null
    check (char_length(btrim(job_description)) between 1 and 30000),
  match_score smallint
    check (match_score is null or match_score between 0 and 100),
  summary text,
  strengths jsonb not null default '[]'::jsonb
    check (jsonb_typeof(strengths) = 'array'),
  skill_gaps jsonb not null default '[]'::jsonb
    check (jsonb_typeof(skill_gaps) = 'array'),
  recommendations jsonb not null default '[]'::jsonb
    check (jsonb_typeof(recommendations) = 'array'),
  created_at timestamptz not null default now()
);

comment on table public.resume_analyses is
  'Saved resume comparisons. Resume and job-description text may contain personal information.';

create index if not exists resume_analyses_user_created_at_idx
  on public.resume_analyses (user_id, created_at desc);

alter table public.resume_analyses enable row level security;

-- The project was created with automatic table exposure disabled. Grant only
-- the operations the signed-in app needs; anonymous users get no table access.
revoke all privileges on table public.resume_analyses from anon, authenticated;
grant select, insert, delete on table public.resume_analyses to authenticated;

drop policy if exists resume_analyses_select_own on public.resume_analyses;
create policy resume_analyses_select_own
  on public.resume_analyses
  for select
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

drop policy if exists resume_analyses_insert_own on public.resume_analyses;
create policy resume_analyses_insert_own
  on public.resume_analyses
  for insert
  to authenticated
  with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);

drop policy if exists resume_analyses_delete_own on public.resume_analyses;
create policy resume_analyses_delete_own
  on public.resume_analyses
  for delete
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);
