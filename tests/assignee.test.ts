import { describe, expect, it } from 'vitest'
import { assigneeValue, assigneeView, parseAssigneeValue } from '@/lib/assignee'
import type { Agent, Profile } from '@/types/models'

const agents = [
  {
    id: 'agent_claude',
    workspaceId: 'ws_1',
    ownerId: 'u1',
    name: 'Claude',
    handle: 'claude',
    kind: 'claude_code',
    description: '',
    status: 'online',
    lastSeenAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  } as Agent,
]

const johnnie = { id: 'u1', displayName: 'Johnnie Mwangi' } as Profile

const profileById = (id: string | null | undefined) => (id === 'u1' ? johnnie : null)

describe('assigneeView', () => {
  it('shows an agent assignee by name', () => {
    const view = assigneeView({ assigneeId: null, assigneeAgentId: 'agent_claude' }, profileById, agents)
    expect(view).toMatchObject({ id: 'agent_claude', name: 'Claude', isAgent: true })
  })

  it('shows a member assignee by display name', () => {
    const view = assigneeView({ assigneeId: 'u1', assigneeAgentId: null }, profileById, agents)
    expect(view).toMatchObject({ name: 'Johnnie Mwangi', isAgent: false })
  })

  it('prefers the agent when both columns are set', () => {
    const view = assigneeView({ assigneeId: 'u1', assigneeAgentId: 'agent_claude' }, profileById, agents)
    expect(view?.isAgent).toBe(true)
  })

  it('is empty for an unassigned task or a removed agent', () => {
    expect(assigneeView({ assigneeId: null, assigneeAgentId: null }, profileById, agents)).toBeNull()
    expect(assigneeView({ assigneeId: null, assigneeAgentId: 'agent_gone' }, profileById, agents)).toBeNull()
  })
})

describe('assignee form values', () => {
  it('round-trips an agent assignment', () => {
    expect(assigneeValue({ assigneeId: null, assigneeAgentId: 'agent_claude' })).toBe('agent:agent_claude')
    expect(parseAssigneeValue('agent:agent_claude')).toEqual({ assigneeId: null, assigneeAgentId: 'agent_claude' })
  })

  it('round-trips a member assignment and empty', () => {
    expect(assigneeValue({ assigneeId: 'u1', assigneeAgentId: null })).toBe('u1')
    expect(parseAssigneeValue('u1')).toEqual({ assigneeId: 'u1', assigneeAgentId: null })
    expect(parseAssigneeValue('')).toEqual({ assigneeId: null, assigneeAgentId: null })
  })
})
