import type { Agent, Profile, Task } from '@/types/models'

/**
 * A task is assigned to a member or to a connected agent. Views render both
 * through one shape so an agent looks like any other assignee.
 */
export interface AssigneeView {
  id: string
  name: string
  isAgent: boolean
  agent: Agent | null
  profile: Profile | null
}

export function assigneeView(
  task: Pick<Task, 'assigneeId' | 'assigneeAgentId'>,
  profileById: (id: string | null | undefined) => Profile | null,
  agents: Agent[],
): AssigneeView | null {
  if (task.assigneeAgentId) {
    const agent = agents.find((entry) => entry.id === task.assigneeAgentId) ?? null
    if (agent) {
      return { id: agent.id, name: agent.name, isAgent: true, agent, profile: null }
    }
  }
  if (task.assigneeId) {
    const profile = profileById(task.assigneeId)
    if (profile) {
      return { id: profile.id, name: profile.displayName, isAgent: false, agent: null, profile }
    }
  }
  return null
}

/** Form value for a task assignee: `agent:<id>`, a profile id, or empty. */
export function assigneeValue(task: Pick<Task, 'assigneeId' | 'assigneeAgentId'> | null): string {
  if (!task) return ''
  if (task.assigneeAgentId) return `agent:${task.assigneeAgentId}`
  return task.assigneeId ?? ''
}

/** Splits a form value back into the two assignment columns. */
export function parseAssigneeValue(value: string): { assigneeId: string | null; assigneeAgentId: string | null } {
  if (!value) return { assigneeId: null, assigneeAgentId: null }
  if (value.startsWith('agent:')) return { assigneeId: null, assigneeAgentId: value.slice('agent:'.length) }
  return { assigneeId: value, assigneeAgentId: null }
}
