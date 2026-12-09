import { describe, expect, it } from 'vitest'
import {
  agentIsLive,
  agentStatusFrom,
  applyMention,
  assigneeAgentFromMentions,
  extractMentions,
  handleForProfile,
  mentionParts,
  mentionQueryAt,
  mentionTargets,
  normaliseHandle,
  resolveMentions,
  validateHandle,
} from '@/lib/mentions'
import type { Agent, Profile } from '@/types/models'

function agent(partial: Partial<Agent> & { handle: string }): Agent {
  return {
    id: `agent_${partial.handle}`,
    workspaceId: 'ws_1',
    ownerId: 'u1',
    name: partial.handle,
    kind: 'claude_code',
    description: '',
    status: 'offline',
    lastSeenAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...partial,
  } as Agent
}

function profile(id: string, displayName: string, email = `${id}@example.com`): Profile {
  return { id, displayName, email } as Profile
}

describe('normaliseHandle / validateHandle', () => {
  it('lowercases, strips @ and collapses separators', () => {
    expect(normaliseHandle('@Claude  Code!')).toBe('claude-code')
    expect(normaliseHandle('--Open__Code--')).toBe('open__code')
  })

  it('rejects empty and too-short handles', () => {
    expect(validateHandle('@').ok).toBe(false)
    expect(validateHandle('a').ok).toBe(false)
    expect(validateHandle('claude').ok).toBe(true)
  })

  it('derives a member handle from the name, then the email', () => {
    expect(handleForProfile({ displayName: 'Johnnie Mwangi', email: 'j@x.com' })).toBe('johnnie')
    expect(handleForProfile({ displayName: 'J', email: 'jj.studio@x.com' })).toBe('jj-studio')
  })
})

describe('extractMentions', () => {
  it('finds handles once, lowercased, in order', () => {
    expect(extractMentions('hey @Claude and @opencode, then @claude again')).toEqual(['claude', 'opencode'])
  })

  it('ignores emails and bare @ signs', () => {
    expect(extractMentions('mail johnnie@example.com about @ and #tags')).toEqual([])
  })
})

describe('resolveMentions', () => {
  const targets = mentionTargets([profile('u1', 'Johnnie')], [agent({ handle: 'claude', name: 'Claude' })])

  it('resolves known handles to members and agents', () => {
    const resolved = resolveMentions('@johnnie ask @claude to fix the build', targets)
    expect(resolved.map((target) => target.kind)).toEqual(['member', 'agent'])
    expect(resolved[1].id).toBe('agent_claude')
  })

  it('drops handles nobody owns', () => {
    expect(resolveMentions('@ghost', targets)).toEqual([])
  })
})

describe('assigneeAgentFromMentions', () => {
  const agents = [agent({ handle: 'claude' }), agent({ handle: 'opencode' })]

  it('assigns the first mentioned agent', () => {
    expect(assigneeAgentFromMentions('fix the login bug @opencode please', agents)).toBe('agent_opencode')
  })

  it('returns null when only members are mentioned', () => {
    expect(assigneeAgentFromMentions('@johnnie look at this', agents)).toBeNull()
  })
})

describe('mentionQueryAt / applyMention', () => {
  it('opens on a fresh @ and closes after a space', () => {
    expect(mentionQueryAt('fix @cl', 7)).toEqual({ query: 'cl', start: 4, end: 7 })
    expect(mentionQueryAt('fix @cl more', 12)).toBeNull()
  })

  it('does not fire inside an email', () => {
    expect(mentionQueryAt('johnnie@exa', 11)).toBeNull()
  })

  it('replaces the partial mention and moves the caret', () => {
    const mention = mentionQueryAt('fix @cl', 7)!
    const next = applyMention('fix @cl the bug', mention, 'claude')
    expect(next.text).toBe('fix @claude the bug')
    expect(next.caret).toBe('fix @claude '.length)
  })
})

describe('mentionParts', () => {
  it('splits text and highlights only known handles', () => {
    const targets = mentionTargets([], [agent({ handle: 'claude', name: 'Claude' })])
    const parts = mentionParts('@claude take this, @ghost ignore', targets)
    expect(parts.filter((part) => part.target).map((part) => part.text)).toEqual(['@claude'])
    expect(parts.map((part) => part.text).join('')).toBe('@claude take this, @ghost ignore')
  })
})

describe('agent status', () => {
  const now = Date.parse('2026-12-09T10:00:00.000Z')

  it('is online within two minutes, idle within fifteen, then offline', () => {
    expect(agentStatusFrom('2026-12-09T09:59:00.000Z', now)).toBe('online')
    expect(agentStatusFrom('2026-12-09T09:50:00.000Z', now)).toBe('idle')
    expect(agentStatusFrom('2026-12-09T09:30:00.000Z', now)).toBe('offline')
    expect(agentStatusFrom(null, now)).toBe('offline')
  })

  it('treats a live agent as live', () => {
    expect(agentIsLive({ status: 'offline', lastSeenAt: '2026-12-09T09:59:30.000Z' }, now)).toBe(true)
    expect(agentIsLive({ status: 'online', lastSeenAt: null }, now)).toBe(false)
  })
})
