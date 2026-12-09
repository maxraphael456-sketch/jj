import type { Agent, AgentKind, AgentStatus, Profile } from '@/types/models'

/**
 * Mentions are how work gets assigned. Typing `@claude` in a message or a task
 * addresses that participant by handle; a mention inside a task assigns it to
 * that agent. Handles are lowercase and unique inside a workspace, so one
 * lookup table covers members and agents together.
 */

export type MentionKind = 'member' | 'agent'

export interface MentionTarget {
  id: string
  handle: string
  name: string
  kind: MentionKind
  /** Agent provider, absent for members. */
  agentKind?: AgentKind
}

export const HANDLE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,23}$/

const MENTION_PATTERN = /@([a-z0-9][a-z0-9_-]{1,23})/gi

/**
 * Every @handle in the text that is not part of an email or a word, with its
 * position. `johnnie@example.com` is an address, not a mention of @example.
 */
function findMentions(body: string): { handle: string; text: string; index: number }[] {
  const found: { handle: string; text: string; index: number }[] = []
  for (const match of body.matchAll(MENTION_PATTERN)) {
    const index = match.index ?? 0
    const before = index > 0 ? body[index - 1] : ''
    if (before && /[\w@.-]/.test(before)) continue
    found.push({ handle: match[1].toLowerCase(), text: match[0], index })
  }
  return found
}

export function normaliseHandle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
}

export function validateHandle(raw: string): { ok: boolean; handle: string; reason?: string } {
  const handle = normaliseHandle(raw)
  if (!handle) return { ok: false, handle, reason: 'A handle is required.' }
  if (!HANDLE_PATTERN.test(handle)) {
    return { ok: false, handle, reason: 'Handles are 2-24 characters: letters, numbers, dash or underscore.' }
  }
  return { ok: true, handle }
}

/** Member handle derived from a display name, used so members are mentionable too. */
export function handleForProfile(profile: Pick<Profile, 'displayName' | 'email'>): string {
  const fromName = normaliseHandle(profile.displayName.split(/\s+/)[0] ?? '')
  if (HANDLE_PATTERN.test(fromName)) return fromName
  const fromEmail = normaliseHandle(profile.email.split('@')[0] ?? '')
  return HANDLE_PATTERN.test(fromEmail) ? fromEmail : 'member'
}

/** Every @handle in a body, lowercased, deduplicated, in order of appearance. */
export function extractMentions(body: string): string[] {
  const found: string[] = []
  for (const mention of findMentions(body)) {
    if (!found.includes(mention.handle)) found.push(mention.handle)
  }
  return found
}

/** Members and agents that the body actually mentions, in order. */
export function resolveMentions(body: string, targets: MentionTarget[]): MentionTarget[] {
  const handles = extractMentions(body)
  return handles
    .map((handle) => targets.find((target) => target.handle === handle))
    .filter((target): target is MentionTarget => Boolean(target))
}

/**
 * The agent a task should be assigned to: the first mentioned agent that is
 * actually connected. Returns null when no agent is mentioned.
 */
export function assigneeAgentFromMentions(body: string, agents: Agent[]): string | null {
  for (const handle of extractMentions(body)) {
    const agent = agents.find((entry) => entry.handle === handle)
    if (agent) return agent.id
  }
  return null
}

/** Mention targets for autocomplete: members first, then agents. */
export function mentionTargets(profiles: Profile[], agents: Agent[]): MentionTarget[] {
  const members: MentionTarget[] = profiles.map((profile) => ({
    id: profile.id,
    handle: handleForProfile(profile),
    name: profile.displayName,
    kind: 'member',
  }))
  const taken = new Set(members.map((member) => member.handle))
  const agentTargets: MentionTarget[] = agents.map((agent) => ({
    id: agent.id,
    handle: agent.handle,
    name: agent.name,
    kind: 'agent',
    agentKind: agent.kind,
  }))
  return [...members, ...agentTargets.filter((target) => !taken.has(target.handle))]
}

export interface MentionQuery {
  query: string
  start: number
  end: number
}

/** The @mention being typed at the caret, if any. */
export function mentionQueryAt(text: string, caret: number): MentionQuery | null {
  const upToCaret = text.slice(0, caret)
  const at = upToCaret.lastIndexOf('@')
  if (at === -1) return null
  const between = upToCaret.slice(at + 1)
  if (/\s/.test(between)) return null
  if (at > 0 && !/\s/.test(upToCaret[at - 1])) return null
  return { query: between.toLowerCase(), start: at, end: caret }
}

/** Inserts a chosen handle at the caret, replacing the partial mention. */
export function applyMention(text: string, mention: MentionQuery, handle: string): { text: string; caret: number } {
  const before = text.slice(0, mention.start)
  const after = text.slice(mention.end).replace(/^\s+/, '')
  const inserted = `@${handle} `
  const next = `${before}${inserted}${after}`
  return { text: next, caret: before.length + inserted.length }
}

/** Splits a body into plain text and mention runs, for rendering. */
export function mentionParts(body: string, targets: MentionTarget[]): { text: string; target: MentionTarget | null }[] {
  const handles = new Set(targets.map((target) => target.handle))
  const parts: { text: string; target: MentionTarget | null }[] = []
  let cursor = 0
  for (const mention of findMentions(body)) {
    if (!handles.has(mention.handle)) continue
    const start = mention.index
    if (start > cursor) parts.push({ text: body.slice(cursor, start), target: null })
    parts.push({ text: mention.text, target: targets.find((target) => target.handle === mention.handle) ?? null })
    cursor = start + mention.text.length
  }
  if (cursor < body.length) parts.push({ text: body.slice(cursor), target: null })
  return parts
}

export const AGENT_KIND_LABEL: Record<AgentKind, string> = {
  claude_code: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  antigravity: 'Antigravity',
  elara: 'Elara',
  custom: 'Custom agent',
}

export const AGENT_KIND_HINT: Record<AgentKind, string> = {
  claude_code: 'Runs `claude -p` on the machine you bridge from.',
  codex: 'Runs the Codex CLI on the machine you bridge from.',
  opencode: 'Runs `opencode run` on the machine you bridge from.',
  antigravity: 'Runs the Antigravity CLI on the machine you bridge from.',
  elara: 'An Elara agent that polls the same endpoint.',
  custom: 'Any program that speaks the agent endpoint.',
}

const ONLINE_WINDOW_MS = 2 * 60 * 1000
const IDLE_WINDOW_MS = 15 * 60 * 1000

/** Derived from the last heartbeat, so a stale agent never shows as online. */
export function agentStatusFrom(lastSeenAt: string | null, now = Date.now()): AgentStatus {
  if (!lastSeenAt) return 'offline'
  const seen = new Date(lastSeenAt).getTime()
  if (Number.isNaN(seen)) return 'offline'
  const age = now - seen
  if (age <= ONLINE_WINDOW_MS) return 'online'
  if (age <= IDLE_WINDOW_MS) return 'idle'
  return 'offline'
}

export function agentIsLive(agent: Pick<Agent, 'status' | 'lastSeenAt'>, now = Date.now()): boolean {
  return agentStatusFrom(agent.lastSeenAt, now) !== 'offline'
}
