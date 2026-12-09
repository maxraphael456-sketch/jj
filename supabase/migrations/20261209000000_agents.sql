-- ============================================================================
-- Agents as workspace members
--
-- Each member can connect their own coding agents (Claude Code, Codex,
-- OpenCode, Antigravity, or a custom one). An agent gets its own name, handle
-- and account, authors messages as itself, and takes tasks assigned to it by
-- an @mention. The app never holds the agent's secret: only a SHA-256 hash of
-- the bridge token lives in agent_tokens, a table no browser role can read.
-- ============================================================================

create table if not exists public.agents (
  id text primary key default ('agent_' || replace(gen_random_uuid()::text, '-', '')),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  handle text not null,
  kind text not null default 'custom'
    check (kind in ('claude_code', 'codex', 'opencode', 'antigravity', 'elara', 'custom')),
  description text not null default '',
  status text not null default 'offline' check (status in ('online', 'idle', 'offline')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, handle)
);

create index if not exists idx_agents_workspace on public.agents (workspace_id);
create index if not exists idx_agents_owner on public.agents (owner_id);

-- Bridge tokens. Server-only: RLS on with no policies, and no grants to the
-- browser roles, so only the service-role edge function can touch them.
create table if not exists public.agent_tokens (
  id text primary key default ('agt_' || replace(gen_random_uuid()::text, '-', '')),
  agent_id text not null references public.agents (id) on delete cascade,
  workspace_id text not null references public.workspaces (id) on delete cascade,
  token_hash text not null unique,
  label text not null default 'bridge',
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists idx_agent_tokens_agent on public.agent_tokens (agent_id);

-- A message is authored by a member or by an agent, never both, never neither.
alter table public.messages add column if not exists agent_id text
  references public.agents (id) on delete set null;
alter table public.messages alter column sender_id drop not null;

alter table public.messages drop constraint if exists messages_author_present;
alter table public.messages add constraint messages_author_present
  check (sender_id is not null or agent_id is not null);

-- A task can be assigned to a member or to an agent.
alter table public.tasks add column if not exists assignee_agent_id text
  references public.agents (id) on delete set null;

alter table public.agents enable row level security;
alter table public.agent_tokens enable row level security;
revoke all on table public.agent_tokens from anon, authenticated;

-- Every member sees the agents in their workspace; only the member who
-- connected an agent can rename, rotate or remove it.
drop policy if exists "agents: members read" on public.agents;
create policy "agents: members read" on public.agents
for select to authenticated
using (public.is_workspace_member(workspace_id));

drop policy if exists "agents: owner insert" on public.agents;
create policy "agents: owner insert" on public.agents
for insert to authenticated
with check (public.is_workspace_member(workspace_id) and owner_id = auth.uid());

drop policy if exists "agents: owner update" on public.agents;
create policy "agents: owner update" on public.agents
for update to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "agents: owner delete" on public.agents;
create policy "agents: owner delete" on public.agents
for delete to authenticated
using (owner_id = auth.uid());

-- Realtime so agent status and presence land without a refresh.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      execute 'alter publication supabase_realtime add table public.agents';
    exception
      when duplicate_object then null;
    end;
  end if;
end;
$$;
