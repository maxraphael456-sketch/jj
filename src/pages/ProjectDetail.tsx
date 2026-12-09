import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Code2,
  FileText,
  FolderKanban,
  Github,
  GitBranch,
  Image as ImageIcon,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Star,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react'
import { format } from 'date-fns'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { Progress } from '@/components/ui/Controls'
import { Input, Textarea } from '@/components/ui/Field'
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Markdown } from '@/components/common/Markdown'
import { ProjectFormModal } from '@/components/projects/ProjectFormModal'
import { TaskFormModal } from '@/components/tasks/TaskFormModal'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useActions } from '@/features/workspace/useActions'
import { useToast } from '@/components/ui/Toast'
import { assigneeView } from '@/lib/assignee'
import {
  PRIORITY_LABEL,
  PRIORITY_TONE,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUS_TONE,
  TASK_STATUSES,
  TASK_STATUS_LABEL,
} from '@/lib/constants'
import { cn, formatBytes, formatDate, friendlyDueDate, isOverdue, relativeTime, truncate } from '@/lib/utils'
import type { Note, Task } from '@/types/models'

type Tab = 'overview' | 'tasks' | 'notes' | 'files' | 'github' | 'discussion'

const TABS: { value: Tab; label: string; icon: typeof FolderKanban }[] = [
  { value: 'overview', label: 'Overview', icon: FolderKanban },
  { value: 'tasks', label: 'Tasks', icon: CheckCircle2 },
  { value: 'notes', label: 'Notes', icon: FileText },
  { value: 'files', label: 'Files', icon: UploadCloud },
  { value: 'github', label: 'GitHub', icon: Github },
  { value: 'discussion', label: 'Discussion', icon: MessageSquare },
]

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const { data, viewer, partner, profileById } = useWorkspace()
  const agents = data?.agents ?? []
  const actions = useActions()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'
  const setTab = (next: Tab) => {
    const copy = new URLSearchParams(params)
    if (next === 'overview') copy.delete('tab')
    else copy.set('tab', next)
    setParams(copy, { replace: true })
  }

  const project = data?.projects.find((p) => p.id === projectId)

  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [taskFormOpen, setTaskFormOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [milestoneDate, setMilestoneDate] = useState('')
  const [addingMilestone, setAddingMilestone] = useState(false)
  const [noteEditing, setNoteEditing] = useState<Note | 'new' | null>(null)
  const [noteTitle, setNoteTitle] = useState('')
  const [noteBody, setNoteBody] = useState('')
  const [notePreview, setNotePreview] = useState(false)
  const [noteSaving, setNoteSaving] = useState(false)
  const [comment, setComment] = useState('')
  const [commentSending, setCommentSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const projectTasks = useMemo(
    () => (data?.tasks ?? []).filter((task) => task.projectId === project?.id),
    [data?.tasks, project?.id],
  )
  const milestones = useMemo(
    () => (data?.milestones ?? []).filter((milestone) => milestone.projectId === project?.id),
    [data?.milestones, project?.id],
  )
  const notes = useMemo(
    () => (data?.notes ?? []).filter((note) => note.projectId === project?.id),
    [data?.notes, project?.id],
  )
  const files = useMemo(
    () => (data?.files ?? []).filter((file) => file.projectId === project?.id),
    [data?.files, project?.id],
  )
  const comments = useMemo(
    () =>
      (data?.comments ?? [])
        .filter((entry) => entry.projectId === project?.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [data?.comments, project?.id],
  )
  const projectActivity = useMemo(
    () => (data?.activity ?? []).filter((entry) => entry.entityId === project?.id).slice(0, 8),
    [data?.activity, project?.id],
  )

  if (!project) {
    return (
      <div>
        <PageHeader eyebrow="Projects" title="Project not found" description="This project may have been deleted." />
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title="This room is empty."
          description="The project you opened no longer exists in your workspace."
          action={<Button variant="secondary" onClick={() => navigate('/projects')}>Back to projects</Button>}
        />
      </div>
    )
  }

  const doneTasks = projectTasks.filter((task) => task.status === 'done')
  const overdueTasks = projectTasks.filter((task) => isOverdue(task.dueDate) && task.status !== 'done')
  const repo = project.repoFullName
    ? (data?.repositories ?? []).find((entry) => entry.fullName === project.repoFullName)
    : null
  const owner = profileById(project.createdBy)
  const other = (data?.profiles ?? []).filter((profile) => profile.id !== viewer?.id)

  const openNote = (note: Note | 'new') => {
    setNoteEditing(note)
    setNoteTitle(note === 'new' ? '' : note.title)
    setNoteBody(note === 'new' ? '' : note.body)
    setNotePreview(false)
  }

  const saveNote = async () => {
    if (!actions) return
    setNoteSaving(true)
    try {
      await actions.saveNote({
        id: noteEditing !== 'new' && noteEditing ? noteEditing.id : undefined,
        projectId: project.id,
        title: noteTitle,
        body: noteBody,
      })
      setNoteEditing(null)
      toast.success('Note saved')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the note.')
    } finally {
      setNoteSaving(false)
    }
  }

  const addMilestone = async () => {
    if (!actions || !milestoneTitle.trim()) return
    setAddingMilestone(true)
    try {
      await actions.addMilestone(project, {
        title: milestoneTitle,
        dueDate: milestoneDate ? new Date(`${milestoneDate}T17:00:00`).toISOString() : null,
      })
      setMilestoneTitle('')
      setMilestoneDate('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add the milestone.')
    } finally {
      setAddingMilestone(false)
    }
  }

  const uploadFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!actions || picked.length === 0) return
    setUploading(true)
    try {
      await actions.uploadSharedFiles({ files: picked, folderId: null, projectId: project.id })
      toast.success(`${picked.length} file${picked.length === 1 ? '' : 's'} added to ${project.name}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  const postComment = async () => {
    if (!actions || !comment.trim()) return
    setCommentSending(true)
    try {
      await actions.addProjectComment(project, comment)
      setComment('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not post the comment.')
    } finally {
      setCommentSending(false)
    }
  }

  return (
    <div>
      <Link to="/projects" className="mb-4 inline-flex items-center gap-1.5 text-[11.5px] text-muted transition-colors hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> All projects
      </Link>

      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[15px] text-[18px] font-semibold"
            style={{ background: `${project.color}1F`, border: `1px solid ${project.color}40`, color: project.color }}
          >
            {project.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] font-semibold tracking-[-0.03em] text-ink">{project.name}</h1>
              <Badge tone={PROJECT_STATUS_TONE[project.status]} dot>
                {PROJECT_STATUS_LABEL[project.status]}
              </Badge>
              {project.archived && <Badge tone="muted">Archived</Badge>}
            </div>
            <p className="mt-1.5 max-w-[640px] text-[12px] leading-5 text-sub">
              {project.description || 'No description yet.'}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[10px] text-muted">
              {project.repoFullName ? (
                <a
                  href={`https://github.com/${project.repoFullName}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 font-mono hover:text-ink"
                >
                  <Github className="h-3 w-3" /> {project.repoFullName}
                </a>
              ) : (
                <span className="flex items-center gap-1"><GitBranch className="h-3 w-3" /> No repository linked</span>
              )}
              <span className="flex items-center gap-1"><Clock3 className="h-3 w-3" /> Updated {relativeTime(project.updatedAt)}</span>
              <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {owner?.displayName.split(' ')[0]} started it</span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {project.repoFullName && (
            <Button
              variant="secondary"
              icon={<Github className="h-3.5 w-3.5" />}
              onClick={() => window.open(`https://github.com/${project.repoFullName}`, '_blank', 'noreferrer')}
            >
              Repository
            </Button>
          )}
          <Button variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditOpen(true)}>
            Edit
          </Button>
          <Menu
            width={200}
            trigger={({ toggle }) => (
              <IconButton label="More project actions" onClick={toggle} className="border border-white/[0.09] bg-white/[0.03]">
                <MoreHorizontal className="h-4 w-4" />
              </IconButton>
            )}
          >
            <MenuItem
              icon={<Archive className="h-3.5 w-3.5" />}
              onClick={() => void actions?.archiveProject(project, !project.archived).then(() => toast.success(project.archived ? 'Project restored' : 'Project archived'))}
            >
              {project.archived ? 'Restore project' : 'Archive project'}
            </MenuItem>
            <MenuSeparator />
            <MenuItem danger icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeleteOpen(true)}>
              Delete project
            </MenuItem>
          </Menu>
        </div>
      </div>

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-white/[0.07] no-scrollbar">
        {TABS.map((entry) => {
          const count =
            entry.value === 'tasks' ? projectTasks.length
              : entry.value === 'notes' ? notes.length
              : entry.value === 'files' ? files.length
              : entry.value === 'discussion' ? comments.length
              : undefined
          const active = tab === entry.value
          return (
            <button
              key={entry.value}
              onClick={() => setTab(entry.value)}
              className={cn(
                'relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-[11.5px] font-medium transition-colors',
                active ? 'text-ink' : 'text-muted hover:text-sub',
              )}
            >
              <entry.icon className="h-3.5 w-3.5" />
              {entry.label}
              {count !== undefined && count > 0 && (
                <span className={cn('rounded-full px-1.5 py-0.5 text-[9px]', active ? 'bg-white/[0.09] text-sub' : 'text-muted')}>{count}</span>
              )}
              {active && (
                <motion.span layoutId="project-tab" className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-[var(--accent)]" />
              )}
            </button>
          )
        })}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <div className="space-y-4">
            <div className="rounded-card glass p-5">
              <h2 className="text-[12.5px] font-semibold text-ink">About this project</h2>
              <p className="mt-2 whitespace-pre-wrap text-[12px] leading-6 text-sub">
                {project.description || 'No description yet. Edit the project to give it a sentence.'}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { label: 'Tasks done', value: `${doneTasks.length}/${projectTasks.length}` },
                  { label: 'Milestones', value: `${milestones.filter((m) => m.completed).length}/${milestones.length}` },
                  { label: 'Discussions', value: comments.length },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-[10px] border border-white/[0.06] bg-white/[0.025] px-3 py-2">
                    <p className="text-[14px] font-semibold text-ink">{stat.value}</p>
                    <p className="mt-0.5 text-[9.5px] text-muted">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-card glass p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[12.5px] font-semibold text-ink">Milestones</h2>
                <span className="text-[9.5px] text-muted">{milestones.filter((m) => m.completed).length} of {milestones.length} complete</span>
              </div>
              <div className="space-y-1">
                {milestones.map((milestone) => (
                  <div key={milestone.id} className="group flex items-center gap-2.5 rounded-[9px] px-2 py-1.5 transition-colors hover:bg-white/[0.03]">
                    <button
                      onClick={() => void actions?.toggleMilestone(project, milestone)}
                      className="shrink-0 text-muted transition-colors hover:text-success"
                      aria-label={milestone.completed ? 'Reopen milestone' : 'Complete milestone'}
                    >
                      {milestone.completed ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4" />}
                    </button>
                    <span className={cn('min-w-0 flex-1 truncate text-[11.5px]', milestone.completed ? 'text-muted line-through' : 'text-sub')}>
                      {milestone.title}
                    </span>
                    <span className={cn('shrink-0 text-[9.5px]', milestone.dueDate && isOverdue(milestone.dueDate, milestone.completed) ? 'text-danger' : 'text-muted')}>
                      {milestone.dueDate ? friendlyDueDate(milestone.dueDate) : 'No date'}
                    </span>
                    <button
                      onClick={() => void actions?.deleteMilestone(milestone.id)}
                      className="shrink-0 text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                      aria-label="Delete milestone"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {milestones.length === 0 && <p className="py-3 text-center text-[11px] text-muted">No milestones yet. Give the work a horizon.</p>}
              </div>
              <div className="mt-3 flex flex-col gap-2 border-t border-white/[0.06] pt-3 sm:flex-row">
                <Input
                  value={milestoneTitle}
                  onChange={(event) => setMilestoneTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void addMilestone()
                  }}
                  placeholder="Add a milestone"
                  className="h-8 flex-1 text-[11.5px]"
                />
                <Input type="date" value={milestoneDate} onChange={(event) => setMilestoneDate(event.target.value)} className="h-8 w-full text-[11.5px] sm:w-[142px]" />
                <Button size="sm" variant="secondary" onClick={() => void addMilestone()} loading={addingMilestone} disabled={!milestoneTitle.trim()}>
                  <Plus className="h-3 w-3" />
                </Button>
              </div>
            </div>

            <div className="rounded-card glass p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[12.5px] font-semibold text-ink">Open tasks</h2>
                <button onClick={() => setTab('tasks')} className="text-[10.5px] text-sub hover:text-ink">See all</button>
              </div>
              <div className="space-y-1">
                {projectTasks.filter((task) => task.status !== 'done').slice(0, 5).map((task) => {
                  const assignee = assigneeView(task, profileById, agents)
                  return (
                    <div key={task.id} className="flex items-center gap-2.5 rounded-[9px] px-2 py-1.5 hover:bg-white/[0.03]">
                      <Circle className="h-3.5 w-3.5 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-sub">{task.title}</span>
                      <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
                      {assignee && <Avatar profile={assignee.profile} name={assignee.name} size={19} />}
                    </div>
                  )
                })}
                {projectTasks.filter((task) => task.status !== 'done').length === 0 && (
                  <p className="py-3 text-center text-[11px] text-muted">The board is clear.</p>
                )}
              </div>
              <Button variant="ghost" size="sm" className="mt-2 w-full" icon={<Plus className="h-3 w-3" />} onClick={() => setTaskFormOpen(true)}>
                Add task to {project.name}
              </Button>
            </div>

            <div className="rounded-card glass p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[12.5px] font-semibold text-ink">Project activity</h2>
                <span className="text-[9.5px] text-muted">Live from your workspace</span>
              </div>
              {projectActivity.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-muted">No activity logged for this project yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {projectActivity.map((entry) => {
                    const actor = profileById(entry.actorId)
                    return (
                      <div key={entry.id} className="flex items-center gap-2.5">
                        <Avatar profile={actor} size={24} />
                        <p className="min-w-0 flex-1 truncate text-[11px] text-sub">
                          <span className="text-ink">{actor?.displayName.split(' ')[0]}</span> {entry.summary}
                        </p>
                        <span className="text-[9px] text-muted">{relativeTime(entry.createdAt)}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-card glass p-5">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted">Progress</p>
                  <p className="mt-1 text-[32px] font-semibold leading-none tracking-[-0.04em] text-ink">{project.progress}%</p>
                </div>
                <Badge tone={overdueTasks.length ? 'danger' : 'success'} dot>
                  {overdueTasks.length ? `${overdueTasks.length} overdue` : 'On track'}
                </Badge>
              </div>
              <Progress value={project.progress} className="mt-4" height={6} tone={project.status === 'completed' ? 'success' : 'accent'} />
              <div className="mt-4 space-y-2">
                {TASK_STATUSES.map((status) => {
                  const count = projectTasks.filter((task) => task.status === status).length
                  return (
                    <div key={status} className="flex items-center justify-between text-[10.5px]">
                      <span className="text-muted">{TASK_STATUS_LABEL[status]}</span>
                      <span className="text-sub">{count}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="rounded-card glass p-5">
              <h2 className="mb-3 text-[12px] font-semibold text-ink">Details</h2>
              <dl className="space-y-2.5 text-[10.5px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Status</dt>
                  <dd><Badge tone={PROJECT_STATUS_TONE[project.status]}>{PROJECT_STATUS_LABEL[project.status]}</Badge></dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Repository</dt>
                  <dd className="truncate font-mono text-sub">{project.repoFullName ?? '—'}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Created</dt>
                  <dd className="text-sub">{formatDate(project.createdAt)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Last updated</dt>
                  <dd className="text-sub">{relativeTime(project.updatedAt)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Created by</dt>
                  <dd className="flex items-center gap-1.5 text-sub"><Avatar profile={owner} size={17} /> {owner?.displayName.split(' ')[0]}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-card glass p-5">
              <h2 className="mb-3 text-[12px] font-semibold text-ink">Working on it</h2>
              <div className="space-y-2">
                {[viewer, ...other].filter(Boolean).map((profile) => (
                  <div key={profile!.id} className="flex items-center gap-2.5">
                    <Avatar profile={profile} size={28} online={profile!.id === viewer?.id} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] text-ink">{profile!.displayName}{profile!.id === viewer?.id ? ' (you)' : ''}</p>
                      <p className="truncate text-[9.5px] text-muted">{profile!.title ?? 'Member'}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-[13px] border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
              <CalendarDays className="h-4 w-4 shrink-0 text-muted" />
              <p className="text-[10px] leading-4 text-muted">
                {milestones.filter((m) => !m.completed && m.dueDate).length > 0
                  ? `Next milestone due ${friendlyDueDate(milestones.filter((m) => !m.completed && m.dueDate).sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))[0]?.dueDate ?? null)}.`
                  : 'No dated milestones ahead. A calm horizon.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'tasks' && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11.5px] text-sub">{projectTasks.length} tasks in this project · {overdueTasks.length} overdue</p>
            <Button size="sm" variant="primary" icon={<Plus className="h-3 w-3" />} onClick={() => setTaskFormOpen(true)}>
              Add task
            </Button>
          </div>
          {projectTasks.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="A fresh project board."
              description="Add the first task and give this project a next action."
              action={<Button size="sm" variant="secondary" onClick={() => setTaskFormOpen(true)}>Add a task</Button>}
            />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {TASK_STATUSES.map((status) => {
                const list = projectTasks.filter((task) => task.status === status)
                return (
                  <div key={status} className="rounded-card glass p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-ink">{TASK_STATUS_LABEL[status]}</span>
                      <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-muted">{list.length}</span>
                    </div>
                    <div className="space-y-1.5">
                      {list.map((task) => {
                        const assignee = assigneeView(task, profileById, agents)
                        return (
                          <button
                            key={task.id}
                            onClick={() => setEditingTask(task)}
                            className="flex w-full items-center gap-2 rounded-[9px] border border-white/[0.055] bg-white/[0.025] px-2.5 py-2 text-left transition-colors hover:bg-white/[0.055]"
                          >
                            {task.status === 'done' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                            ) : (
                              <Circle className="h-3.5 w-3.5 shrink-0 text-muted" />
                            )}
                            <span className={cn('min-w-0 flex-1 truncate text-[11px]', task.status === 'done' ? 'text-muted line-through' : 'text-sub')}>{task.title}</span>
                            <Badge tone={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority]}</Badge>
                            {assignee && <Avatar profile={assignee.profile} name={assignee.name} size={18} />}
                          </button>
                        )
                      })}
                      {list.length === 0 && <p className="py-2 text-center text-[10px] text-muted">Empty</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'notes' && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11.5px] text-sub">Shared notes live beside the work.</p>
            <Button size="sm" variant="primary" icon={<Plus className="h-3 w-3" />} onClick={() => openNote('new')}>
              New note
            </Button>
          </div>
          {notes.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No notes yet."
              description="Capture a decision, a tone of voice, or the thing you both keep re-explaining."
              action={<Button size="sm" variant="secondary" onClick={() => openNote('new')}>Write the first note</Button>}
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {notes.map((note) => (
                <div
                  key={note.id}
                  onClick={() => openNote(note)}
                  className="group cursor-pointer rounded-card glass p-4 transition-all hover:-translate-y-0.5 hover:border-white/[0.13]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[12px] font-medium text-ink">{note.title}</h3>
                    <button
                      onClick={(event) => {
                        event.stopPropagation()
                        void actions?.deleteNote(note.id).then(() => toast.success('Note deleted'))
                      }}
                      className="text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                      aria-label="Delete note"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="mt-2 line-clamp-3 text-[10.5px] leading-5 text-muted">{truncate(note.body, 180)}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-white/[0.05] pt-2 text-[9px] text-muted">
                    <span>{profileById(note.createdBy)?.displayName}</span>
                    <span>{relativeTime(note.updatedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'files' && (
        <div>
          <input ref={fileInput} type="file" multiple hidden onChange={uploadFiles} />
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11.5px] text-sub">{files.length} files attached to this project.</p>
            <Button size="sm" variant="primary" icon={<UploadCloud className="h-3 w-3" />} loading={uploading} onClick={() => fileInput.current?.click()}>
              Upload file
            </Button>
          </div>
          {files.length === 0 ? (
            <EmptyState
              icon={<UploadCloud className="h-5 w-5" />}
              title="No files here yet."
              description="Sketches, specs, exports — keep the project's artifacts in one quiet place."
              action={<Button size="sm" variant="secondary" onClick={() => fileInput.current?.click()}>Upload the first file</Button>}
            />
          ) : (
            <div className="overflow-hidden rounded-card glass">
              {files.map((file, index) => (
                <div key={file.id} className={cn('flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/[0.025]', index > 0 && 'border-t border-white/[0.045]')}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/[0.07] bg-white/[0.035] text-muted">
                    {file.mimeType.startsWith('image/') ? <ImageIcon className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-medium text-ink">{file.name}</p>
                    <p className="text-[9.5px] text-muted">{formatBytes(file.size)} · {profileById(file.uploadedBy)?.displayName} · {relativeTime(file.createdAt)}</p>
                  </div>
                  {file.url && (
                    <a href={file.url} target="_blank" rel="noreferrer" className="flex h-7 items-center gap-1 rounded-md px-2 text-[10px] text-sub hover:bg-white/[0.06] hover:text-ink">
                      Open <ArrowUpRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'github' && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-card glass p-5">
            <div className="flex items-center gap-2">
              <Github className="h-4 w-4 text-muted" />
              <h2 className="text-[12.5px] font-semibold text-ink">Repository</h2>
            </div>
            {!project.repoFullName ? (
              <div className="mt-4">
                <p className="text-[12px] text-sub">No repository is linked to this project yet.</p>
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => setEditOpen(true)}>
                  Link a repository
                </Button>
              </div>
            ) : repo ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="font-mono text-[13px] text-ink hover:text-[var(--accent)]">
                    {repo.fullName}
                  </a>
                  <Badge tone={repo.visibility === 'private' ? 'muted' : 'sky'}>{repo.visibility}</Badge>
                </div>
                <p className="mt-2 text-[11.5px] leading-5 text-sub">{repo.description || 'No repository description.'}</p>
                <dl className="mt-4 grid grid-cols-2 gap-2">
                  {[
                    { label: 'Default branch', value: repo.defaultBranch },
                    { label: 'Language', value: repo.language ?? '—' },
                    { label: 'Stars', value: String(repo.stars) },
                    { label: 'Open issues', value: String(repo.openIssues) },
                  ].map((item) => (
                    <div key={item.label} className="rounded-[9px] border border-white/[0.06] bg-white/[0.025] px-3 py-2">
                      <dt className="text-[9px] uppercase tracking-wide text-muted">{item.label}</dt>
                      <dd className="mt-0.5 truncate text-[11px] text-sub">{item.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={<Github className="h-3 w-3" />} onClick={() => window.open(repo.htmlUrl, '_blank', 'noreferrer')}>
                    Open on GitHub
                  </Button>
                  <Button size="sm" variant="ghost" icon={<ArrowUpRight className="h-3 w-3" />} onClick={() => navigate(`/github?repo=${encodeURIComponent(repo.fullName)}`)}>
                    Live commits & PRs
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <p className="text-[12px] leading-5 text-sub">
                  This project points to <span className="font-mono text-ink">{project.repoFullName}</span>, but the
                  repository is not in your selected GitHub workspace yet.
                </p>
                <p className="mt-1.5 text-[10.5px] leading-4 text-muted">
                  When GitHub is connected, add it from the GitHub page to see real commits, pull requests and issues.
                </p>
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => navigate('/github')} icon={<Github className="h-3 w-3" />}>
                  Open GitHub integration
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-card glass p-5">
            <h2 className="text-[12px] font-semibold text-ink">How this works</h2>
            <ul className="mt-2.5 space-y-2.5 text-[10.5px] leading-4 text-muted">
              <li className="flex gap-2"><Star className="mt-0.5 h-3 w-3 shrink-0 text-muted" /> Repository details come from the GitHub REST API. Nothing is invented or estimated.</li>
              <li className="flex gap-2"><GitBranch className="mt-0.5 h-3 w-3 shrink-0 text-muted" /> Each member connects their own GitHub account. Tokens are stored server-side and never sent to the browser.</li>
              <li className="flex gap-2"><Code2 className="mt-0.5 h-3 w-3 shrink-0 text-muted" /> Commits, pull requests and issues are read live when you open the GitHub page.</li>
            </ul>
            <div className="mt-4 rounded-[10px] border border-white/[0.07] bg-white/[0.025] p-3">
              <p className="text-[10px] leading-4 text-muted">
                {data?.connections.length
                  ? `${data.connections.length} GitHub account${data.connections.length === 1 ? '' : 's'} connected in this workspace.`
                  : 'No GitHub account is connected yet. Connect one from the GitHub page.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'discussion' && (
        <div className="mx-auto max-w-[760px]">
          <div className="rounded-card glass p-5">
            <h2 className="text-[12.5px] font-semibold text-ink">Discussion</h2>
            <p className="mt-1 text-[10.5px] text-muted">A project-scoped thread. Messages still live in your main conversation.</p>
            <div className="mt-4 space-y-4">
              {comments.length === 0 && (
                <p className="py-6 text-center text-[11px] text-muted">No comments yet. Start the thread.</p>
              )}
              {comments.map((entry) => {
                const author = profileById(entry.authorId)
                const mine = entry.authorId === viewer?.id
                return (
                  <div key={entry.id} className="group flex gap-3">
                    <Avatar profile={author} size={28} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-ink">{author?.displayName ?? 'Member'}</span>
                        <span className="text-[9px] text-muted">{relativeTime(entry.createdAt)}</span>
                        {mine && (
                          <button
                            onClick={() => void actions?.deleteProjectComment(entry.id)}
                            className="ml-auto text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                            aria-label="Delete comment"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap rounded-[10px] border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-[11.5px] leading-5 text-sub">
                        {entry.body}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mt-5 border-t border-white/[0.06] pt-4">
              <div className="flex gap-2.5">
                <Avatar profile={viewer} size={28} className="mt-1" />
                <div className="flex-1">
                  <Textarea
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                        event.preventDefault()
                        void postComment()
                      }
                    }}
                    rows={2}
                    placeholder="Add to the discussion…"
                    className="text-[11.5px]"
                  />
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[9px] text-muted">⌘ + Enter to post</span>
                    <Button size="sm" variant="primary" icon={<Send className="h-3 w-3" />} loading={commentSending} disabled={!comment.trim()} onClick={() => void postComment()}>
                      Post
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProjectFormModal open={editOpen} onClose={() => setEditOpen(false)} project={project} />
      <TaskFormModal
        open={taskFormOpen || Boolean(editingTask)}
        onClose={() => {
          setTaskFormOpen(false)
          setEditingTask(null)
        }}
        task={editingTask}
        defaultProjectId={project.id}
      />

      <Modal
        open={noteEditing !== null}
        onClose={() => setNoteEditing(null)}
        title={noteEditing === 'new' ? 'New note' : 'Edit note'}
        description={`Saved to ${project.name} for both of you.`}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNotePreview((value) => !value)}>
              {notePreview ? 'Write' : 'Preview'}
            </Button>
            <Button variant="primary" onClick={() => void saveNote()} loading={noteSaving} disabled={!noteTitle.trim()}>
              Save note
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            value={noteTitle}
            onChange={(event) => setNoteTitle(event.target.value)}
            placeholder="Note title"
            className="text-[14px] font-medium"
          />
          {notePreview ? (
            <div className="min-h-[280px] rounded-[12px] border border-white/[0.08] bg-black/20 p-4">
              <Markdown source={noteBody || '*Nothing written yet.*'} />
            </div>
          ) : (
            <Textarea
              value={noteBody}
              onChange={(event) => setNoteBody(event.target.value)}
              rows={14}
              placeholder="Markdown is supported. Headings, lists, code, quotes…"
              className="font-mono text-[12px] leading-6"
            />
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={`Delete “${project.name}”?`}
        description="Milestones, notes and discussions are removed. Tasks and files stay, unlinked."
        confirmLabel="Delete project"
        loading={deleteLoading}
        onConfirm={async () => {
          if (!actions) return
          setDeleteLoading(true)
          try {
            await actions.deleteProject(project)
            toast.success('Project deleted')
            navigate('/projects')
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not delete the project.')
          } finally {
            setDeleteLoading(false)
          }
        }}
      />
    </div>
  )
}
