-- ============================================================================
-- J&J · First-run claim
--
-- A fresh deployment starts with an empty database. The first person to create
-- an account claims the workspace instead of an operator pasting SQL into the
-- dashboard. `claim_workspace` is a no-op the moment a workspace exists, so it
-- can never be used to take over a live one.
--
-- Run after 20261208000000_init.sql.
-- ============================================================================

create or replace function public.workspace_exists()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.workspaces);
$$;

grant execute on function public.workspace_exists() to anon, authenticated;

create or replace function public.claim_workspace(
  p_name text default 'J&J Studio',
  p_tagline text default 'Two minds. One workspace.'
)
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_uid uuid := auth.uid();
  current_email text;
  current_name text;
  new_workspace text;
begin
  if current_uid is null then
    raise exception 'Sign in before claiming the workspace.';
  end if;

  -- Serialise concurrent claims so two first sign-ups cannot both win.
  perform pg_advisory_xact_lock(48201193);

  if exists (select 1 from public.workspaces) then
    raise exception 'This workspace has already been claimed.';
  end if;

  select
    coalesce(u.email, ''),
    coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), split_part(coalesce(u.email, 'member'), '@', 1))
  into current_email, current_name
  from auth.users u
  where u.id = current_uid;

  if current_email is null then
    raise exception 'No account found for this session.';
  end if;

  insert into public.profiles (id, email, display_name)
  values (current_uid, current_email, current_name)
  on conflict (id) do update
    set email = excluded.email,
        display_name = excluded.display_name;

  insert into public.workspaces (name, tagline, owner_id)
  values (
    coalesce(nullif(btrim(p_name), ''), 'J&J Studio'),
    coalesce(nullif(btrim(p_tagline), ''), 'Two minds. One workspace.'),
    current_uid
  )
  returning id into new_workspace;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new_workspace, current_uid, 'owner');

  insert into public.conversations (workspace_id)
  values (new_workspace)
  on conflict (workspace_id) do nothing;

  return new_workspace;
end;
$$;

revoke all on function public.claim_workspace(text, text) from public, anon;
grant execute on function public.claim_workspace(text, text) to authenticated;
