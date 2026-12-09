import { adapter } from '@/data'
import type { Subtask, Task, TaskPriority, TaskStatus } from '@/types/models'
import { uid } from '@/lib/utils'
import { logActivity, notifyPartner, type ActionContext } from './common'

export interface TaskInput {
  title: string
  description?: string
  projectId?: string | null
  status?: TaskStatus
  priority?: TaskPriority
  assigneeId?: string | null
  /** Set when a task is assigned to a connected agent, usually by @mention. */
  assigneeAgentId?: string | null
  dueDate?: string | null
}

function assertTitle(title: string) {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('A task needs a title.')
  if (trimmed.length > 160) throw new Error('Task titles are limited to 160 characters.')
  return trimmed
}

export async function createTask(
  ctx: ActionContext,
  input: TaskInput,
  tasks: Task[],
): Promise<Task> {
  const title = assertTitle(input.title)
  const now = new Date().toISOString()
  const position = tasks.reduce((max, t) => Math.max(max, t.position), 0) + 1
  const task = (await adapter.insert('tasks', {
    id: uid('task'),
    workspaceId: ctx.workspaceId,
    projectId: input.projectId ?? null,
    title,
    description: input.description?.trim() ?? '',
    status: input.status ?? 'todo',
    priority: input.priority ?? 'medium',
    assigneeId: input.assigneeId ?? null,
    assigneeAgentId: input.assigneeAgentId ?? null,
    dueDate: input.dueDate ?? null,
    position,
    createdBy: ctx.userId,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  })) as unknown as Task

  await logActivity(ctx, {
    type: 'task',
    entityType: 'task',
    entityId: task.id,
    summary: 'created a task',
    metadata: { title },
  })
  if (task.assigneeId && task.assigneeId !== ctx.userId) {
    await notifyPartner(ctx, {
      type: 'task_assigned',
      title: 'Task assigned to you',
      body: title,
      entityType: 'task',
      entityId: task.id,
    })
  }
  await ctx.refresh(true)
  return task
}

export async function updateTask(
  ctx: ActionContext,
  task: Task,
  patch: Partial<Omit<Task, 'id' | 'workspaceId' | 'createdAt' | 'createdBy'>>,
) {
  if (patch.title !== undefined) assertTitle(patch.title)
  const now = new Date().toISOString()
  const next: Record<string, unknown> = { ...patch, updatedAt: now }

  const becomingDone = patch.status === 'done' && task.status !== 'done'
  if (becomingDone) next.completedAt = now
  if (patch.status && patch.status !== 'done' && task.status === 'done') next.completedAt = null

  await adapter.update('tasks', task.id, next)

  if (becomingDone) {
    await logActivity(ctx, {
      type: 'task',
      entityType: 'task',
      entityId: task.id,
      summary: 'completed a task',
      metadata: { title: patch.title ?? task.title },
    })
    await notifyPartner(ctx, {
      type: 'task_completed',
      title: 'Task completed',
      body: patch.title ?? task.title,
      entityType: 'task',
      entityId: task.id,
    })
  } else if (patch.status && patch.status !== task.status) {
    await logActivity(ctx, {
      type: 'task',
      entityType: 'task',
      entityId: task.id,
      summary: `moved a task to ${patch.status.replace('_', ' ')}`,
      metadata: { title: patch.title ?? task.title },
    })
  }

  if (patch.assigneeId && patch.assigneeId !== task.assigneeId && patch.assigneeId !== ctx.userId) {
    await notifyPartner(ctx, {
      type: 'task_assigned',
      title: 'Task assigned to you',
      body: patch.title ?? task.title,
      entityType: 'task',
      entityId: task.id,
    })
  }
  await ctx.refresh(true)
}

export async function deleteTask(ctx: ActionContext, taskId: string) {
  await adapter.remove('tasks', taskId)
  await ctx.refresh(true)
}

export async function addSubtask(ctx: ActionContext, taskId: string, title: string, subtasks: Subtask[]) {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('A subtask needs a title.')
  const position = subtasks.reduce((max, s) => Math.max(max, s.position), 0) + 1
  await adapter.insert('subtasks', {
    id: uid('sub'),
    taskId,
    title: trimmed,
    completed: false,
    position,
    createdAt: new Date().toISOString(),
  })
  await ctx.refresh(true)
}

export async function toggleSubtask(ctx: ActionContext, subtask: Subtask) {
  await adapter.update('subtasks', subtask.id, { completed: !subtask.completed })
  await ctx.refresh(true)
}

export async function deleteSubtask(ctx: ActionContext, subtaskId: string) {
  await adapter.remove('subtasks', subtaskId)
  await ctx.refresh(true)
}
