import { adapter } from '@/data'
import type { Agent, AgentKind, AgentStatus, AgentToken } from '@/types/models'
import type { ActionContext } from './common'
import { logActivity } from './common'
import { validateHandle } from '@/lib/mentions'

export interface AgentInput {
  name: string
  handle: string
  kind: AgentKind
  description?: string
}

export interface CreatedAgent {
  agent: Agent
  token: string
}

function assertName(name: string) {
  const trimmed = name.trim()
  if (trimmed.length < 2) throw new Error('Give the agent a name of at least 2 characters.')
  if (trimmed.length > 40) throw new Error('Agent names are limited to 40 characters.')
  return trimmed
}

/**
 * Creating an agent returns its bridge token exactly once. The token is hashed
 * server-side, so it can never be read back: rotate if it is lost.
 */
export async function createAgent(ctx: ActionContext, input: AgentInput): Promise<CreatedAgent> {
  const name = assertName(input.name)
  const { ok, handle, reason } = validateHandle(input.handle)
  if (!ok) throw new Error(reason ?? 'That handle is not valid.')
  const result = await adapter.invokeAgents<CreatedAgent>('create', {
    name,
    handle,
    kind: input.kind,
    description: input.description?.trim() ?? '',
  })
  await logActivity(ctx, {
    type: 'agent',
    entityType: 'agent',
    entityId: result.agent.id,
    summary: `connected the agent @${handle}`,
    metadata: { kind: input.kind },
  })
  await ctx.refresh(true)
  return result
}

export async function rotateAgentToken(ctx: ActionContext, agent: Agent): Promise<string> {
  const result = await adapter.invokeAgents<{ token: string }>('rotate', { agentId: agent.id })
  await ctx.refresh(true)
  return result.token
}

export async function revokeAgentToken(ctx: ActionContext, agent: Agent): Promise<void> {
  await adapter.invokeAgents('revoke', { agentId: agent.id })
  await ctx.refresh(true)
}

export async function updateAgent(
  ctx: ActionContext,
  agent: Agent,
  patch: Partial<Pick<Agent, 'name' | 'description' | 'kind' | 'status'>>,
): Promise<void> {
  if (patch.name !== undefined) assertName(patch.name)
  await adapter.invokeAgents('update', { agentId: agent.id, patch })
  await ctx.refresh(true)
}

export async function deleteAgent(ctx: ActionContext, agent: Agent): Promise<void> {
  await adapter.invokeAgents('delete', { agentId: agent.id })
  await logActivity(ctx, {
    type: 'agent',
    entityType: 'agent',
    entityId: agent.id,
    summary: `disconnected the agent @${agent.handle}`,
  })
  await ctx.refresh(true)
}

export async function listAgentTokens(agentId: string): Promise<AgentToken[]> {
  const result = await adapter.invokeAgents<{ tokens: AgentToken[] }>('tokens', { agentId })
  return result.tokens ?? []
}

export async function agentHeartbeatStatus(agentId: string): Promise<AgentStatus> {
  const result = await adapter.invokeAgents<{ status: AgentStatus }>('heartbeat-status', { agentId })
  return result.status
}

/**
 * The one line a member runs on the machine where their coding agent lives.
 * It polls for assigned work, hands each task to the local CLI, and posts the
 * result back as the agent.
 */
export function bridgeCommand(agent: Agent, token: string, endpoint: string): string {
  const cli =
    agent.kind === 'claude_code'
      ? 'claude -p'
      : agent.kind === 'codex'
        ? 'codex exec'
        : agent.kind === 'opencode'
          ? 'opencode run'
          : agent.kind === 'antigravity'
            ? 'antigravity run'
            : 'your-agent-command'
  return `JJ_URL=${endpoint} JJ_TOKEN=${token} node agent-bridge/jj-agent.mjs --exec "${cli}"`
}
