import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CheckSquare2,
  Circle,
  Flag,
  GripVertical,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Button, IconButton } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Controls'
import { EmptyState } from '@/components/ui/EmptyState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu'
import { TaskFormModal } from '@/components/tasks/TaskFormModal'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useActions } from '@/features/workspace/useActions'
import { useToast } from '@/components/ui/Toast'
import {
  PRIORITIES,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  TASK_STATUS_LABEL,
  TASK_STATUSES,
} from '@/lib/constants'
import { cn, formatDate, friendlyDueDate, isOverdue, relativeTime } from '@/lib/utils'
import { assigneeValue, parseAssigneeValue, assigneeView } from '@/lib/assignee'
import type { Task, TaskPriority, TaskStatus } from '@/types/models'

type View = 'board' | 'list'
type AssigneeFilter = 'all' | 'me' | 'partner'

const PRIORITY_BAR: Record<TaskPriority, string> = {
  low: 'bg-white/25',
  medium: 'bg-sky',
  high: 'bg-warning',
  urgent: 'bg-danger',
}

export default function TasksPage() {
  const { data, viewer, partner, profileById } = useWorkspace()
  const agents = data?.agents ?? []
  const actions = useActions()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<View>('board')
  const [projectFilter, setProjectFilter] = useState('all')
  const [assigneeFilter, setAssigneeFilter] = useState<AssigneeFilter>('all')
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(params.get('new') === '1')
  const [editing, setEditing] = useState<Task | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(params.get('focus'))
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [dragging, setDragging] = useState<string | null>(null)
  const [dropColumn, setDropColumn] = useState<TaskStatus | null>(null)
  const [subtaskTitle, setSubtaskTitle] = useState('')

  const selected = (data?.tasks ?? []).find((task) => task.id === selectedId) ?? null

  useEffect(() => {
    if (params.get('new') === '1') setFormOpen(true)
  }, [params])

  const closeForm = () => {
    setFormOpen(false)
    setEditing(null)
    if (params.get('new')) {
      const copy = new URLSearchParams(params)
      copy.delete('new')
      setParams(copy, { replace: true })
    }
  }

  const closeDetail = () => {
    setSelectedId(null)
    if (params.get('focus')) {
      const copy = new URLSearchParams(params)
      copy.delete('focus')
      setParams(copy, { replace: true })
    }
  }

  const filtered = useMemo(() => {
    let list = data?.tasks ?? []
    if (projectFilter !== 'all') {
      list = projectFilter === 'none' ? list.filter((task) => !task.projectId) : list.filter((task) => task.projectId === projectFilter)
    }
    if (assigneeFilter === 'me') list = list.filter((task) => task.assigneeId === viewer?.id)
    if (assigneeFilter === 'partner') list = list.filter((task) => task.assigneeId === partner?.id)
    if (query.trim()) {
      const q = query.toLowerCase()
      list = list.filter((task) => task.title.toLowerCase().includes(q) || task.description.toLowerCase().includes(q))
    }
    return [...list].sort((a, b) => a.position - b.position)
  }, [data?.tasks, projectFilter, assigneeFilter, query, viewer?.id, partner?.id])

  const open = (data?.tasks ?? []).filter((task) => task.status !== 'done')
  const done = (data?.tasks ?? []).filter((task) => task.status === 'done')
  const overdue = open.filter((task) => isOverdue(task.dueDate))

  const moveTask = async (taskId: string, status: TaskStatus) => {
    const task = data?.tasks.find((entry) => entry.id === taskId)
    if (!task || !actions || task.status === status) {
      setDragging(null)
      setDropColumn(null)
      return
    }
    try {
      await actions.updateTask(task, { status })
      if (status === 'done') toast.success('Task completed', task.title)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not move the task.')
    } finally {
      setDragging(null)
      setDropColumn(null)
    }
  }

  const updateSelected = async (patch: Partial<Task>) => {
    if (!actions || !selected) return
    try {
      await actions.updateTask(selected, patch)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the task.')
    }
  }

  const taskSubtasks = (taskId: string) => (data?.subtasks ?? []).filter((subtask) => subtask.taskId === taskId)

  return (
    <div>
      <PageHeader
        eyebrow="Tasks"
        title="The shared board."
        description="Small next actions, honest priorities, and a clear view of who is doing what."
        actions={
          <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setFormOpen(true)}>
            New task
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-[10.5px] text-muted">
        <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1">{open.length} open</span>
        <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1">{done.length} done</span>
        {overdue.length > 0 && (
          <span className="rounded-full border border-danger/20 bg-danger/[0.07] px-2.5 py-1 text-danger">{overdue.length} overdue</span>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={view}
            onChange={setView}
            layoutId="tasks-view"
            options={[
              { value: 'board', label: 'Board' },
              { value: 'list', label: 'List' },
            ]}
          />
          <Segmented
            value={assigneeFilter}
            onChange={setAssigneeFilter}
            layoutId="tasks-assignee"
            options={[
              { value: 'all', label: 'Everyone' },
              { value: 'me', label: 'You' },
              { value: 'partner', label: partner?.displayName.split(' ')[0] ?? 'Partner' },
            ]}
          />
          <div className="w-[168px]">
            <Select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} className="h-9 py-0 text-[11.5px]">
              <option value="all">All projects</option>
              <option value="none">No project</option>
              {(data?.projects ?? []).filter((project) => !project.archived).map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="relative w-full xl:w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks" className="h-9 pl-8.5 text-[12px]" />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare2 className="h-5 w-5" />}
          title={query ? 'No tasks match.' : 'A fresh workspace. Add your first task.'}
          description="One small, clear next action is worth more than a perfect plan."
          action={<Button size="sm" variant="secondary" icon={<Plus className="h-3 w-3" />} onClick={() => setFormOpen(true)}>Create a task</Button>}
        />
      ) : view === 'board' ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {TASK_STATUSES.map((status) => {
            const list = filtered.filter((task) => task.status === status)
            return (
              <div
                key={status}
                onDragOver={(event) => {
                  event.preventDefault()
                  setDropColumn(status)
                }}
                onDragLeave={() => setDropColumn((current) => (current === status ? null : current))}
                onDrop={(event) => {
                  event.preventDefault()
                  const id = event.dataTransfer.getData('text/plain') || dragging
                  if (id) void moveTask(id, status)
                }}
                className={cn(
                  'flex min-h-[280px] flex-col rounded-card border border-white/[0.07] bg-white/[0.018] p-2.5 transition-colors',
                  dropColumn === status && 'border-[rgba(var(--accent-rgb),0.4)] bg-[rgba(var(--accent-rgb),0.045)]',
                )}
              >
                <div className="mb-2 flex items-center justify-between px-1.5 py-1">
                  <div className="flex items-center gap-1.5">
                    <span className={cn('h-1.5 w-1.5 rounded-full', status === 'done' ? 'bg-success' : status === 'review' ? 'bg-warning' : status === 'in_progress' ? 'bg-sky' : 'bg-muted')} />
                    <span className="text-[11px] font-medium text-ink">{TASK_STATUS_LABEL[status]}</span>
                    <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-muted">{list.length}</span>
                  </div>
                  <button onClick={() => setFormOpen(true)} className="text-muted hover:text-ink" aria-label={`Add task to ${TASK_STATUS_LABEL[status]}`}>
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex flex-1 flex-col gap-2">
                  <AnimatePresence initial={false}>
                    {list.map((task) => {
                      const project = data?.projects.find((entry) => entry.id === task.projectId)
                      const assignee = assigneeView(task, profileById, agents)
                      const subtasks = taskSubtasks(task.id)
                      const completedSubtasks = subtasks.filter((subtask) => subtask.completed).length
                      return (
                        <motion.div
                          key={task.id}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: dragging === task.id ? 0.5 : 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.98 }}
                          draggable
                          onDragStart={(event) => {
                            const dragEvent = event as unknown as React.DragEvent<Task>
                            dragEvent.dataTransfer?.setData('text/plain', task.id)
                            dragEvent.dataTransfer && (dragEvent.dataTransfer.effectAllowed = 'move')
                            setDragging(task.id)
                          }}
                          onDragEnd={() => {
                            setDragging(null)
                            setDropColumn(null)
                          }}
                          onClick={() => setSelectedId(task.id)}
                          className="group relative cursor-grab overflow-hidden rounded-[13px] border border-white/[0.075] bg-[#101117]/90 p-3 shadow-sm transition-all hover:border-white/[0.14] hover:bg-[#12131A] active:cursor-grabbing"
                        >
                          <span className={cn('absolute inset-y-0 left-0 w-[2px]', PRIORITY_BAR[task.priority])} />
                          <div className="flex items-start justify-between gap-2">
                            <p className={cn('min-w-0 text-[11.5px] font-medium leading-5', task.status === 'done' ? 'text-muted line-through' : 'text-ink')}>
                              {task.title}
                            </p>
                            <GripVertical className="mt-0.5 h-3 w-3 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                          </div>
                          {task.description && <p className="mt-1 line-clamp-2 text-[10px] leading-4 text-muted">{task.description}</p>}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {project && (
                              <span className="flex items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 text-[8.5px] text-sub">
                                <span className="h-1 w-1 rounded-full" style={{ background: project.color }} />
                                {project.name}
                              </span>
                            )}
                            <span className="flex items-center gap-1 text-[8.5px] text-muted">
                              <Flag className="h-2.5 w-2.5" /> {PRIORITY_LABEL[task.priority]}
                            </span>
                            {subtasks.length > 0 && (
                              <span className="flex items-center gap-1 text-[8.5px] text-muted">
                                <CheckSquare2 className="h-2.5 w-2.5" /> {completedSubtasks}/{subtasks.length}
                              </span>
                            )}
                          </div>
                          <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.05] pt-2">
                            {assignee ? <Avatar profile={assignee.profile} name={assignee.name} size={19} /> : (
                              <span className="flex h-[19px] w-[19px] items-center justify-center rounded-full border border-dashed border-white/[0.14] text-muted">
                                <UserRound className="h-2.5 w-2.5" />
                              </span>
                            )}
                            <span className={cn('flex items-center gap-1 text-[9px]', isOverdue(task.dueDate) ? 'text-danger' : 'text-muted')}>
                              <CalendarDays className="h-2.5 w-2.5" /> {friendlyDueDate(task.dueDate)}
                            </span>
                          </div>
                        </motion.div>
                      )
                    })}
                  </AnimatePresence>
                  {list.length === 0 && (
                    <div className="flex flex-1 items-center justify-center rounded-[11px] border border-dashed border-white/[0.06] py-8 text-[10px] text-muted">
                      Drop a task here
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-card glass">
          <div className="hidden grid-cols-[36px_1fr_140px_100px_110px_90px_40px] gap-2 border-b border-white/[0.06] px-4 py-2.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted md:grid">
            <span />
            <span>Task</span>
            <span>Project</span>
            <span>Assignee</span>
            <span>Due</span>
            <span>Priority</span>
            <span />
          </div>
          {filtered.map((task) => {
            const project = data?.projects.find((entry) => entry.id === task.projectId)
            const assignee = assigneeView(task, profileById, agents)
            return (
              <div
                key={task.id}
                onClick={() => setSelectedId(task.id)}
                className="group grid cursor-pointer grid-cols-[28px_1fr_auto] items-center gap-2 border-b border-white/[0.045] px-4 py-2.5 transition-colors last:border-0 hover:bg-white/[0.025] md:grid-cols-[36px_1fr_140px_100px_110px_90px_40px]"
              >
                <button
                  onClick={(event) => {
                    event.stopPropagation()
                    if (actions) void actions.updateTask(task, { status: task.status === 'done' ? 'todo' : 'done' })
                  }}
                  className="text-muted hover:text-success"
                  aria-label={task.status === 'done' ? 'Reopen task' : 'Complete task'}
                >
                  {task.status === 'done' ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4" />}
                </button>
                <div className="min-w-0">
                  <p className={cn('truncate text-[11.5px]', task.status === 'done' ? 'text-muted line-through' : 'text-sub')}>{task.title}</p>
                  <p className="mt-0.5 truncate text-[9px] text-muted md:hidden">
                    {project?.name ?? 'No project'} · {friendlyDueDate(task.dueDate)}
                  </p>
                </div>
                <span className="hidden min-w-0 items-center gap-1.5 text-[10px] text-muted md:flex">
                  {project ? (
                    <>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: project.color }} />
                      <span className="truncate">{project.name}</span>
                    </>
                  ) : '—'}
                </span>
                <span className="hidden items-center gap-1.5 md:flex">
                  {assignee ? <><Avatar profile={assignee.profile} name={assignee.name} size={18} /><span className="truncate text-[10px] text-muted">{assignee.name.split(' ')[0]}</span></> : <span className="text-[10px] text-muted">Unassigned</span>}
                </span>
                <span className={cn('hidden text-[10px] md:block', isOverdue(task.dueDate) ? 'text-danger' : 'text-muted')}>{friendlyDueDate(task.dueDate)}</span>
                <span className="hidden md:block"><Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge></span>
                <span onClick={(event) => event.stopPropagation()} className="justify-self-end">
                  <Menu
                    width={180}
                    trigger={({ toggle }) => (
                      <IconButton label="Task actions" onClick={toggle} className="h-7 w-7">
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </IconButton>
                    )}
                  >
                    <MenuItem icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setEditing(task); setFormOpen(true) }}>Edit task</MenuItem>
                    <MenuItem icon={<ArrowRight className="h-3.5 w-3.5" />} onClick={() => setSelectedId(task.id)}>Open details</MenuItem>
                    <MenuSeparator />
                    <MenuItem danger icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeleteTarget(task)}>Delete task</MenuItem>
                  </Menu>
                </span>
              </div>
            )
          })}
        </div>
      )}

      <TaskFormModal open={formOpen || Boolean(editing)} onClose={closeForm} task={editing} defaultStatus={view === 'board' ? 'todo' : undefined} />

      <Modal
        open={Boolean(selected)}
        onClose={closeDetail}
        title={selected?.title}
        description={selected ? `Created ${formatDate(selected.createdAt, 'MMM d')} · updated ${relativeTime(selected.updatedAt)}` : undefined}
        size="lg"
        footer={
          <>
            <Button
              variant="danger"
              icon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={() => selected && setDeleteTarget(selected)}
            >
              Delete
            </Button>
            <div className="flex-1" />
            <Button variant="ghost" onClick={closeDetail}>Close</Button>
            <Button variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setEditing(selected); setFormOpen(true) }}>
              Edit task
            </Button>
          </>
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-1.5">
              {TASK_STATUSES.map((status) => (
                <button
                  key={status}
                  onClick={() => void updateSelected({ status })}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors',
                    selected.status === status
                      ? 'border-[rgba(var(--accent-rgb),0.35)] bg-[rgba(var(--accent-rgb),0.14)] text-[var(--accent)]'
                      : 'border-white/[0.08] bg-white/[0.03] text-muted hover:text-sub',
                  )}
                >
                  {TASK_STATUS_LABEL[status]}
                </button>
              ))}
              {selected.status === 'done' && (
                <span className="ml-1 flex items-center gap-1 text-[10px] text-success"><CheckCircle2 className="h-3 w-3" /> Completed</span>
              )}
            </div>

            <p className={cn('whitespace-pre-wrap text-[12px] leading-6', selected.description ? 'text-sub' : 'text-muted')}>
              {selected.description || 'No description yet.'}
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-[10px] font-medium text-muted">Priority</p>
                <Select value={selected.priority} onChange={(event) => void updateSelected({ priority: event.target.value as TaskPriority })} className="h-9 text-[11.5px]">
                  {PRIORITIES.map((priority) => <option key={priority} value={priority}>{PRIORITY_LABEL[priority]}</option>)}
                </Select>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-medium text-muted">Assignee</p>
                <Select
                  value={assigneeValue(selected)}
                  onChange={(event) => void updateSelected(parseAssigneeValue(event.target.value))}
                  className="h-9 text-[11.5px]"
                >
                  <option value="">Unassigned</option>
                  {[viewer, partner].filter(Boolean).map((profile) => <option key={profile!.id} value={profile!.id}>{profile!.displayName}</option>)}
                  {agents.length > 0 && (
                    <optgroup label="Agents">
                      {agents.map((agent) => <option key={agent.id} value={`agent:${agent.id}`}>{agent.name} (@{agent.handle})</option>)}
                    </optgroup>
                  )}
                </Select>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-medium text-muted">Project</p>
                <Select value={selected.projectId ?? ''} onChange={(event) => void updateSelected({ projectId: event.target.value || null })} className="h-9 text-[11.5px]">
                  <option value="">No project</option>
                  {(data?.projects ?? []).filter((project) => !project.archived).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </Select>
              </div>
              <div>
                <p className="mb-1.5 text-[10px] font-medium text-muted">Due date</p>
                <Input
                  type="date"
                  defaultValue={selected.dueDate ? new Date(selected.dueDate).toISOString().slice(0, 10) : ''}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => {
                    const value = event.target.value
                    void updateSelected({ dueDate: value ? new Date(`${value}T17:00:00`).toISOString() : null })
                  }}
                  className="h-9 text-[11.5px]"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-medium text-ink">Subtasks</p>
                <span className="text-[9.5px] text-muted">
                  {taskSubtasks(selected.id).filter((subtask) => subtask.completed).length}/{taskSubtasks(selected.id).length}
                </span>
              </div>
              <div className="space-y-1">
                {taskSubtasks(selected.id).map((subtask) => (
                  <div key={subtask.id} className="group flex items-center gap-2 rounded-[8px] px-1.5 py-1 hover:bg-white/[0.03]">
                    <button onClick={() => void actions?.toggleSubtask(subtask)} aria-label="Toggle subtask" className="text-muted hover:text-success">
                      {subtask.completed ? <CheckCircle2 className="h-3.5 w-3.5 text-success" /> : <Circle className="h-3.5 w-3.5" />}
                    </button>
                    <span className={cn('flex-1 text-[11px]', subtask.completed ? 'text-muted line-through' : 'text-sub')}>{subtask.title}</span>
                    <button onClick={() => void actions?.deleteSubtask(subtask.id)} className="text-muted opacity-0 hover:text-danger group-hover:opacity-100" aria-label="Delete subtask">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <Input
                  value={subtaskTitle}
                  onChange={(event) => setSubtaskTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && subtaskTitle.trim() && selected) {
                      void actions?.addSubtask(selected.id, subtaskTitle).then(() => setSubtaskTitle(''))
                    }
                  }}
                  placeholder="Add a subtask"
                  className="h-8 flex-1 text-[11px]"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!subtaskTitle.trim()}
                  onClick={() => {
                    if (subtaskTitle.trim() && selected) {
                      void actions?.addSubtask(selected.id, subtaskTitle).then(() => setSubtaskTitle(''))
                    }
                  }}
                >
                  <Plus className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this task?"
        description="It is removed for both of you, along with its subtasks."
        confirmLabel="Delete task"
        loading={deleteLoading}
        onConfirm={async () => {
          if (!actions || !deleteTarget) return
          setDeleteLoading(true)
          try {
            await actions.deleteTask(deleteTarget.id)
            toast.success('Task deleted')
            setDeleteTarget(null)
            if (selectedId === deleteTarget.id) closeDetail()
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not delete the task.')
          } finally {
            setDeleteLoading(false)
          }
        }}
      />
    </div>
  )
}
