import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useActions } from '@/features/workspace/useActions'
import { useToast } from '@/components/ui/Toast'
import { PRIORITIES, PRIORITY_LABEL, TASK_STATUS_LABEL, TASK_STATUSES } from '@/lib/constants'
import { AGENT_KIND_LABEL, assigneeAgentFromMentions } from '@/lib/mentions'
import { assigneeValue, parseAssigneeValue } from '@/lib/assignee'
import type { Task, TaskPriority, TaskStatus } from '@/types/models'

function localInput(iso: string | null | undefined) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 10)
}

export function TaskFormModal({
  open,
  onClose,
  task,
  defaultProjectId,
  defaultStatus,
}: {
  open: boolean
  onClose: () => void
  task?: Task | null
  defaultProjectId?: string | null
  defaultStatus?: TaskStatus
}) {
  const { data, viewer, partner } = useWorkspace()
  const agents = data?.agents ?? []
  const actions = useActions()
  const toast = useToast()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [projectId, setProjectId] = useState<string | null>(null)
  const [status, setStatus] = useState<TaskStatus>('todo')
  const [priority, setPriority] = useState<TaskPriority>('medium')
  /** Either a profile id or `agent:<id>`. */
  const [assignee, setAssignee] = useState<string>('')
  const [dueDate, setDueDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setTitle(task?.title ?? '')
    setDescription(task?.description ?? '')
    setProjectId(task?.projectId ?? defaultProjectId ?? null)
    setStatus(task?.status ?? defaultStatus ?? 'todo')
    setPriority(task?.priority ?? 'medium')
    setAssignee(assigneeValue(task ?? null))
    setDueDate(localInput(task?.dueDate))
    setError(null)
  }, [open, task, defaultProjectId, defaultStatus])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!actions) return
    setError(null)
    setLoading(true)
    try {
      const due = dueDate ? new Date(`${dueDate}T17:00:00`).toISOString() : null
      const explicit = parseAssigneeValue(assignee)
      // Typing @agent in the title or description assigns it, unless one was picked.
      const mentioned = explicit.assigneeAgentId
        ? null
        : assigneeAgentFromMentions(`${title} ${description}`, agents)
      const assignment = mentioned
        ? { assigneeId: null, assigneeAgentId: mentioned }
        : explicit
      if (task) {
        await actions.updateTask(task, {
          title,
          description,
          projectId,
          status,
          priority,
          ...assignment,
          dueDate: due,
        })
        toast.success('Task updated')
      } else {
        await actions.createTask({ title, description, projectId, status, priority, ...assignment, dueDate: due })
        toast.success('Task created')
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the task.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      description={task ? 'Change the details and keep the board honest.' : 'One clear next action. You can add subtasks after.'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="task-form" loading={loading}>
            {task ? 'Save changes' : 'Create task'}
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="space-y-4">
        <Field label="Title" htmlFor="task-title">
          <Input
            id="task-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="What needs to happen?"
            maxLength={160}
            required
            autoFocus
          />
        </Field>
        <Field label="Description" htmlFor="task-description" hint="Optional">
          <Textarea
            id="task-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Context, acceptance criteria, links…"
            rows={3}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project" htmlFor="task-project">
            <Select
              id="task-project"
              value={projectId ?? ''}
              onChange={(event) => setProjectId(event.target.value || null)}
            >
              <option value="">No project</option>
              {(data?.projects ?? []).filter((project) => !project.archived).map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Assignee" htmlFor="task-assignee">
            <Select
              id="task-assignee"
              value={assignee}
              onChange={(event) => setAssignee(event.target.value)}
            >
              <option value="">Unassigned</option>
              {[viewer, partner].filter(Boolean).map((profile) => (
                <option key={profile!.id} value={profile!.id}>
                  {profile!.displayName}
                  {profile!.id === viewer?.id ? ' (you)' : ''}
                </option>
              ))}
              {agents.length > 0 && (
                <optgroup label="Agents">
                  {agents.map((agent) => (
                    <option key={agent.id} value={`agent:${agent.id}`}>
                      {agent.name} (@{agent.handle}) · {AGENT_KIND_LABEL[agent.kind]}
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          </Field>
          <Field label="Status" htmlFor="task-status">
            <Select id="task-status" value={status} onChange={(event) => setStatus(event.target.value as TaskStatus)}>
              {TASK_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {TASK_STATUS_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" htmlFor="task-priority">
            <Select
              id="task-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as TaskPriority)}
            >
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_LABEL[value]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date" htmlFor="task-due" hint="Optional">
            <Input id="task-due" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
        </div>
        {error && (
          <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11.5px] leading-5 text-danger">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </div>
        )}
      </form>
    </Modal>
  )
}
