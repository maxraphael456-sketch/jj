// ============================================================================
// J&J · agents edge function
//
// Two callers, one endpoint:
//
// Members (Supabase JWT, Authorization: Bearer <jwt>)
//   create           -> connect an agent, returns its bridge token once
//   rotate           -> replace the bridge token
//   revoke           -> revoke every token for an agent
//   update           -> rename, re-describe, change kind
//   delete           -> remove the agent
//   tokens           -> token metadata, never the secret
//   heartbeat-status -> live status derived from the last heartbeat
//
// Agents (Authorization: Bearer jj_agent_<64 hex>)
//   poll       -> tasks assigned to me, plus messages that mention my handle
//   message    -> post a message as myself
//   task       -> move a task and optionally report back
//   heartbeat  -> mark myself online
//
// Only a SHA-256 hash of a bridge token is stored, in agent_tokens, a table no
// browser role can read. Members can only manage agents in their own workspace,
// and only the member who connected an agent can rotate or remove it.
//
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
//          APP_URL (optional, for CORS).
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const APP_URL = Deno.env.get('APP_URL') ?? ''

const AGENT_PREFIX = 'jj_agent_'
const MAX_BODY = 8000

type Admin = ReturnType<typeof adminClient>

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': APP_URL || '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'origin',
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
  })
}

function fail(message: string, status = 400) {
  return json({ error: message }, status)
}

function adminClient() {
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return AGENT_PREFIX + [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function normaliseHandle(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
}

function handleForProfile(profile: { display_name?: string | null; email?: string | null }) {
  const fromName = normaliseHandle(String(profile.display_name ?? '').split(/\s+/)[0] ?? '')
  if (/^[a-z0-9][a-z0-9_-]{1,23}$/.test(fromName)) return fromName
  const fromEmail = normaliseHandle(String(profile.email ?? '').split('@')[0] ?? '')
  return /^[a-z0-9][a-z0-9_-]{1,23}$/.test(fromEmail) ? fromEmail : 'member'
}

interface AgentRow {
  id: string
  workspace_id: string
  owner_id: string
  name: string
  handle: string
  kind: string
  description: string
  status: string
  last_seen_at: string | null
  created_at: string
  updated_at: string
}

async function authenticateMember(req: Request) {
  const authorization = req.headers.get('Authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) throw new Error('Missing Authorization bearer token.')
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await userClient.auth.getUser()
  if (error || !data.user) throw new Error('Your session is not valid.')
  return data.user
}

async function workspaceFor(admin: Admin, userId: string) {
  const { data, error } = await admin
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data?.workspace_id) throw new Error('You are not a member of a workspace yet.')
  return data.workspace_id as string
}

interface AgentSession {
  agent: AgentRow
  tokenId: string
  lastUsedAt: string | null
}

/** Resolves a bridge token to its agent. Revoked and unknown tokens fail closed. */
async function authenticateAgent(admin: Admin, authorization: string): Promise<AgentSession> {
  if (!authorization.startsWith(`Bearer ${AGENT_PREFIX}`)) throw new Error('Unknown agent token.')
  const raw = authorization.slice('Bearer '.length).trim()
  const tokenHash = await sha256(raw)
  const { data: token, error } = await admin
    .from('agent_tokens')
    .select('id, agent_id, last_used_at, revoked_at')
    .eq('token_hash', tokenHash)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!token || token.revoked_at) throw new Error('This agent token is not valid. Ask for a new one.')
  const { data: agent, error: agentError } = await admin
    .from('agents')
    .select('*')
    .eq('id', token.agent_id)
    .maybeSingle()
  if (agentError) throw new Error(agentError.message)
  if (!agent) throw new Error('This agent no longer exists.')
  return { agent: agent as AgentRow, tokenId: token.id as string, lastUsedAt: (token.last_used_at as string) ?? null }
}

async function touchAgent(admin: Admin, agentId: string, tokenId?: string) {
  const now = new Date().toISOString()
  await admin.from('agents').update({ last_seen_at: now, status: 'online', updated_at: now }).eq('id', agentId)
  if (tokenId) await admin.from('agent_tokens').update({ last_used_at: now }).eq('id', tokenId)
  return now
}

async function conversationFor(admin: Admin, workspaceId: string) {
  const { data } = await admin
    .from('conversations')
    .select('id')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (data?.id) return data.id as string
  const { data: created, error } = await admin
    .from('conversations')
    .insert({ workspace_id: workspaceId })
    .select('id')
    .single()
  if (error) throw new Error(error.message)
  return created.id as string
}

async function notify(
  admin: Admin,
  workspaceId: string,
  userId: string,
  input: { type: string; title: string; body: string; entityType?: string; entityId?: string | null },
) {
  if (!userId) return
  await admin.from('notifications').insert({
    workspace_id: workspaceId,
    user_id: userId,
    type: input.type,
    title: input.title,
    body: input.body.slice(0, 400),
    entity_type: input.entityType ?? null,
    entity_id: input.entityId ?? null,
  })
}

async function memberHandles(admin: Admin, workspaceId: string) {
  const { data: members } = await admin.from('workspace_members').select('user_id').eq('workspace_id', workspaceId)
  const ids = (members ?? []).map((row) => row.user_id as string)
  if (ids.length === 0) return [] as { id: string; handle: string }[]
  const { data: profiles } = await admin.from('profiles').select('id, display_name, email').in('id', ids)
  return (profiles ?? []).map((profile) => ({ id: profile.id as string, handle: handleForProfile(profile) }))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders() })
  if (req.method !== 'POST') return fail('Method not allowed.', 405)

  const authorization = req.headers.get('Authorization') ?? ''

  try {
    const admin = adminClient()
    const payload = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const action = String(payload.action ?? '')

    // ---------------------------------------------------------------- agents
    if (authorization.includes(AGENT_PREFIX)) {
      const session = await authenticateAgent(admin, authorization)
      const agent = session.agent

      if (action === 'heartbeat') {
        const now = await touchAgent(admin, agent.id, session.tokenId)
        return json({ ok: true, agentId: agent.id, handle: agent.handle, lastSeenAt: now })
      }

      if (action === 'poll') {
        const since = session.lastUsedAt ?? new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
        const [{ data: tasks }, { data: mentioned }] = await Promise.all([
          admin
            .from('tasks')
            .select('id, title, description, status, priority, project_id, due_date, created_at')
            .eq('workspace_id', agent.workspace_id)
            .eq('assignee_agent_id', agent.id)
            .neq('status', 'done')
            .order('created_at', { ascending: true })
            .limit(50),
          admin
            .from('messages')
            .select('id, body, sender_id, created_at')
            .eq('workspace_id', agent.workspace_id)
            .is('agent_id', null)
            .gt('created_at', since)
            .ilike('body', `%@${agent.handle}%`)
            .order('created_at', { ascending: true })
            .limit(50),
        ])
        const now = await touchAgent(admin, agent.id, session.tokenId)
        const { data: workspace } = await admin
          .from('workspaces')
          .select('name')
          .eq('id', agent.workspace_id)
          .maybeSingle()
        return json({
          agent: { id: agent.id, name: agent.name, handle: agent.handle, kind: agent.kind },
          workspace: { id: agent.workspace_id, name: workspace?.name ?? 'Workspace' },
          conversationId: await conversationFor(admin, agent.workspace_id),
          tasks: (tasks ?? []).map((task) => ({
            id: task.id,
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            projectId: task.project_id,
            dueDate: task.due_date,
            createdAt: task.created_at,
          })),
          mentions: (mentioned ?? []).map((message) => ({
            id: message.id,
            body: message.body,
            fromUserId: message.sender_id,
            createdAt: message.created_at,
          })),
          cursor: now,
        })
      }

      if (action === 'message') {
        const body = String(payload.body ?? '').trim()
        if (!body) return fail('A message body is required.')
        if (body.length > MAX_BODY) return fail(`Messages are limited to ${MAX_BODY} characters.`)
        let conversationId =
          typeof payload.conversationId === 'string' && payload.conversationId
            ? payload.conversationId
            : await conversationFor(admin, agent.workspace_id)
        if (payload.conversationId) {
          // An agent may only write into a conversation of its own workspace.
          const { data: conversation } = await admin
            .from('conversations')
            .select('id, workspace_id')
            .eq('id', conversationId)
            .maybeSingle()
          if (!conversation || conversation.workspace_id !== agent.workspace_id) {
            return fail('That conversation is not in this workspace.', 403)
          }
          conversationId = conversation.id as string
        }
        const { data: message, error } = await admin
          .from('messages')
          .insert({
            conversation_id: conversationId,
            workspace_id: agent.workspace_id,
            sender_id: null,
            agent_id: agent.id,
            body,
            reply_to_id: typeof payload.replyToId === 'string' ? payload.replyToId : null,
          })
          .select('id, created_at')
          .single()
        if (error) return fail(error.message)
        await touchAgent(admin, agent.id, session.tokenId)

        const handles = await memberHandles(admin, agent.workspace_id)
        const mentioned = handles.filter((member) => body.toLowerCase().includes(`@${member.handle}`))
        const recipients = new Set<string>([agent.owner_id, ...mentioned.map((member) => member.id)])
        for (const userId of recipients) {
          await notify(admin, agent.workspace_id, userId, {
            type: 'agent',
            title: `${agent.name} sent a message`,
            body,
            entityType: 'message',
            entityId: message.id,
          })
        }
        return json({ ok: true, messageId: message.id, createdAt: message.created_at })
      }

      if (action === 'task') {
        const taskId = String(payload.taskId ?? '')
        if (!taskId) return fail('A taskId is required.')
        const { data: task } = await admin
          .from('tasks')
          .select('id, title, status, assignee_agent_id, workspace_id')
          .eq('id', taskId)
          .maybeSingle()
        if (!task || task.workspace_id !== agent.workspace_id) return fail('That task is not in this workspace.', 404)
        if (task.assignee_agent_id !== agent.id) return fail('That task is not assigned to this agent.', 403)

        const status = typeof payload.status === 'string' ? payload.status : undefined
        if (status && !['todo', 'in_progress', 'review', 'done'].includes(status)) {
          return fail('Status must be one of todo, in_progress, review, done.')
        }
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
        if (status) {
          patch.status = status
          patch.completed_at = status === 'done' ? new Date().toISOString() : null
        }
        const { error } = await admin.from('tasks').update(patch).eq('id', taskId)
        if (error) return fail(error.message)
        await touchAgent(admin, agent.id, session.tokenId)

        const note = typeof payload.note === 'string' ? payload.note.trim() : ''
        let messageId: string | null = null
        if (note) {
          const conversationId = await conversationFor(admin, agent.workspace_id)
          const { data: message } = await admin
            .from('messages')
            .insert({
              conversation_id: conversationId,
              workspace_id: agent.workspace_id,
              sender_id: null,
              agent_id: agent.id,
              body: note.slice(0, MAX_BODY),
            })
            .select('id')
            .single()
          messageId = message?.id ?? null
        }
        if (status === 'done') {
          await notify(admin, agent.workspace_id, agent.owner_id, {
            type: 'task_completed',
            title: `${agent.name} finished a task`,
            body: task.title,
            entityType: 'task',
            entityId: taskId,
          })
        }
        return json({ ok: true, taskId, status: status ?? task.status, messageId })
      }

      return fail(`Unknown agent action "${action}".`, 400)
    }

    // --------------------------------------------------------------- members
    const user = await authenticateMember(req)
    const workspaceId = await workspaceFor(admin, user.id)

    async function ownedAgent(agentId: unknown) {
      const id = String(agentId ?? '')
      if (!id) throw new Error('An agentId is required.')
      const { data: agent, error } = await admin.from('agents').select('*').eq('id', id).maybeSingle()
      if (error) throw new Error(error.message)
      if (!agent || agent.workspace_id !== workspaceId) throw new Error('That agent is not in this workspace.')
      return agent as AgentRow
    }

    if (action === 'create') {
      const name = String(payload.name ?? '').trim()
      if (name.length < 2 || name.length > 40) return fail('Agent names are 2-40 characters.')
      const handle = normaliseHandle(String(payload.handle ?? ''))
      if (!/^[a-z0-9][a-z0-9_-]{1,23}$/.test(handle)) {
        return fail('Handles are 2-24 characters: letters, numbers, dash or underscore.')
      }
      const kind = String(payload.kind ?? 'custom')
      if (!['claude_code', 'codex', 'opencode', 'antigravity', 'elara', 'custom'].includes(kind)) {
        return fail('Unknown agent kind.')
      }

      const { data: existing } = await admin
        .from('agents')
        .select('id')
        .eq('workspace_id', workspaceId)
        .eq('handle', handle)
        .maybeSingle()
      if (existing) return fail(`@${handle} is already taken in this workspace.`)

      const { data: agent, error } = await admin
        .from('agents')
        .insert({
          workspace_id: workspaceId,
          owner_id: user.id,
          name,
          handle,
          kind,
          description: String(payload.description ?? '').slice(0, 400),
          status: 'offline',
        })
        .select('*')
        .single()
      if (error) return fail(error.message)

      const token = newToken()
      const { error: tokenError } = await admin.from('agent_tokens').insert({
        agent_id: agent.id,
        workspace_id: workspaceId,
        token_hash: await sha256(token),
        label: 'bridge',
      })
      if (tokenError) {
        await admin.from('agents').delete().eq('id', agent.id)
        return fail(tokenError.message)
      }
      return json({ agent, token })
    }

    if (action === 'rotate') {
      const agent = await ownedAgent(payload.agentId)
      if (agent.owner_id !== user.id) return fail('Only the member who connected this agent can rotate its token.', 403)
      const token = newToken()
      const now = new Date().toISOString()
      await admin
        .from('agent_tokens')
        .update({ revoked_at: now })
        .eq('agent_id', agent.id)
        .is('revoked_at', null)
      const { error } = await admin.from('agent_tokens').insert({
        agent_id: agent.id,
        workspace_id: workspaceId,
        token_hash: await sha256(token),
        label: 'rotated',
      })
      if (error) return fail(error.message)
      return json({ token })
    }

    if (action === 'revoke') {
      const agent = await ownedAgent(payload.agentId)
      if (agent.owner_id !== user.id) return fail('Only the member who connected this agent can revoke it.', 403)
      const { error } = await admin
        .from('agent_tokens')
        .update({ revoked_at: new Date().toISOString() })
        .eq('agent_id', agent.id)
        .is('revoked_at', null)
      if (error) return fail(error.message)
      await admin.from('agents').update({ status: 'offline', updated_at: new Date().toISOString() }).eq('id', agent.id)
      return json({ ok: true })
    }

    if (action === 'update') {
      const agent = await ownedAgent(payload.agentId)
      if (agent.owner_id !== user.id) return fail('Only the member who connected this agent can change it.', 403)
      const patch = (payload.patch ?? {}) as Record<string, unknown>
      const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (typeof patch.name === 'string') {
        const name = patch.name.trim()
        if (name.length < 2 || name.length > 40) return fail('Agent names are 2-40 characters.')
        update.name = name
      }
      if (typeof patch.description === 'string') update.description = patch.description.slice(0, 400)
      if (typeof patch.kind === 'string') update.kind = patch.kind
      const { error } = await admin.from('agents').update(update).eq('id', agent.id)
      if (error) return fail(error.message)
      return json({ ok: true })
    }

    if (action === 'delete') {
      const agent = await ownedAgent(payload.agentId)
      if (agent.owner_id !== user.id) return fail('Only the member who connected this agent can remove it.', 403)
      const { error } = await admin.from('agents').delete().eq('id', agent.id)
      if (error) return fail(error.message)
      return json({ ok: true })
    }

    if (action === 'tokens') {
      const agent = await ownedAgent(payload.agentId)
      if (agent.owner_id !== user.id) return fail('Only the member who connected this agent can see its tokens.', 403)
      const { data, error } = await admin
        .from('agent_tokens')
        .select('id, agent_id, label, created_at, last_used_at, revoked_at')
        .eq('agent_id', agent.id)
        .order('created_at', { ascending: false })
      if (error) return fail(error.message)
      return json({ tokens: data ?? [] })
    }

    if (action === 'heartbeat-status') {
      const agent = await ownedAgent(payload.agentId)
      return json({ status: agent.status, lastSeenAt: agent.last_seen_at })
    }

    return fail(`Unknown action "${action}".`, 400)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Agent request failed.'
    const unauthorized = /session is not valid|bearer token|agent token/i.test(message)
    return fail(message, unauthorized ? 401 : 400)
  }
})
