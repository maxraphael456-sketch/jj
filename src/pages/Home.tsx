import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CheckSquare2,
  Clock3,
  Code2,
  FileText,
  FolderKanban,
  Github,
  MessageSquare,
  Plus,
  Share2,
  Sparkles,
  UploadCloud,
} from 'lucide-react'
import { format } from 'date-fns'
import { Avatar, AvatarStack } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Progress } from '@/components/ui/Controls'
import { PageHeader, Panel, SectionHeader, StatTile } from '@/components/layout/PageHeader'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { cn, formatTime, friendlyDueDate, isOverdue, relativeTime, truncate } from '@/lib/utils'
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from '@/lib/constants'

export default function HomePage() {
  const { data, viewer, partner, partnerOnline, profileById, unreadMessages } = useWorkspace()
  const navigate = useNavigate()

  const greeting = useMemo(() => {
    const hour = new Date().getHours()
    if (hour < 5) return 'Still up'
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }, [])

  if (!data || !viewer) return null

  const activeProjects = data.projects.filter((p) => !p.archived)
  const inProgress = activeProjects.filter((p) => p.status === 'in_progress')
  const openTasks = data.tasks.filter((t) => t.status !== 'done')
  const doneTasks = data.tasks.filter((t) => t.status === 'done')
  const overdue = openTasks.filter((t) => isOverdue(t.dueDate))
  const upcoming = data.events
    .filter((e) => new Date(e.endAt).getTime() >= Date.now())
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
    .slice(0, 3)
  const nextTasks = [...openTasks]
    .sort((a, b) => {
      if (!a.dueDate) return 1
      if (!b.dueDate) return -1
      return a.dueDate.localeCompare(b.dueDate)
    })
    .slice(0, 4)
  const recentActivity = [...data.activity]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6)
  const unread = unreadMessages

  const quickActions = [
    { label: 'New message', icon: MessageSquare, to: '/messages', accent: true },
    { label: 'Open project', icon: FolderKanban, to: '/projects' },
    { label: 'Create task', icon: CheckSquare2, to: '/tasks?new=1' },
    { label: 'Share file', icon: UploadCloud, to: '/files?upload=1' },
    { label: 'Code studio', icon: Code2, to: '/studio' },
  ]

  return (
    <div>
      <PageHeader
        eyebrow={format(new Date(), 'EEEE, MMMM d')}
        title={`${greeting}, ${viewer.displayName.split(' ')[0]}.`}
        description="Your shared space is ready. Everything below is live — nothing here is a placeholder."
        actions={
          <>
            <Button variant="secondary" icon={<Share2 className="h-3.5 w-3.5" />} onClick={() => navigate('/files?upload=1')}>
              Share a file
            </Button>
            <Button variant="primary" icon={<MessageSquare className="h-3.5 w-3.5" />} onClick={() => navigate('/messages')}>
              Message {partner?.displayName.split(' ')[0] ?? 'partner'}
            </Button>
          </>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative mb-4 overflow-hidden rounded-card border border-white/[0.085] bg-gradient-to-br from-white/[0.055] via-white/[0.032] to-transparent p-5 shadow-glass sm:p-6"
      >
        <div className="pointer-events-none absolute inset-0 grid-faint opacity-50" />
        <div className="pointer-events-none absolute -right-24 -top-32 h-[320px] w-[320px] rounded-full bg-[rgba(var(--accent-rgb),0.14)] blur-[90px]" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-[540px]">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
              <Sparkles className="h-3 w-3" /> Shared workspace
            </p>
            <h2 className="mt-2 text-balance text-[22px] font-semibold leading-snug tracking-[-0.03em] text-ink sm:text-[25px]">
              Two minds. One workspace.
            </h2>
            <p className="mt-1.5 max-w-[440px] text-[12px] leading-5 text-sub">
              {inProgress.length > 0
                ? `${inProgress.length} project${inProgress.length === 1 ? '' : 's'} in motion, ${openTasks.length} open task${openTasks.length === 1 ? '' : 's'}, and a conversation that is always warm.`
                : 'A quiet workspace, ready for whatever you two build next.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {quickActions.map((action) => (
                <button
                  key={action.label}
                  onClick={() => navigate(action.to)}
                  className={cn(
                    'group flex items-center gap-2 rounded-[11px] border px-3 py-2 text-[11.5px] font-medium transition-all duration-200 hover:-translate-y-0.5',
                    action.accent
                      ? 'border-[rgba(var(--accent-rgb),0.3)] bg-[rgba(var(--accent-rgb),0.12)] text-ink hover:bg-[rgba(var(--accent-rgb),0.18)]'
                      : 'border-white/[0.08] bg-white/[0.035] text-sub hover:border-white/[0.15] hover:bg-white/[0.07] hover:text-ink',
                  )}
                >
                  <action.icon className={cn('h-3.5 w-3.5', action.accent ? 'text-[var(--accent)]' : 'text-muted')} />
                  {action.label}
                  <ArrowRight className="h-3 w-3 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-60" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row lg:flex-col">
            {[viewer, partner].filter(Boolean).map((profile, index) => (
              <div
                key={profile!.id}
                className="flex min-w-[220px] items-center gap-2.5 rounded-[13px] border border-white/[0.075] bg-black/15 px-3 py-2.5 backdrop-blur-sm"
              >
                <Avatar
                  profile={profile}
                  size={33}
                  online={profile!.id === viewer.id ? true : partnerOnline}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-medium text-ink">{profile!.displayName}</p>
                  <p className="truncate text-[10px] text-muted">
                    {profile!.id === viewer.id
                      ? 'You · online'
                      : partnerOnline
                        ? 'Online now'
                        : profile!.lastSeenAt
                          ? `Last seen ${relativeTime(profile!.lastSeenAt)}`
                          : 'Offline'}
                  </p>
                </div>
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    profile!.id === viewer.id || partnerOnline ? 'bg-success' : 'bg-muted',
                  )}
                />
                {index === 0 && <span className="text-[9px] text-muted">01</span>}
                {index === 1 && <span className="text-[9px] text-muted">02</span>}
              </div>
            ))}
            <div className="flex items-center gap-2 px-1 text-[10px] text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              Synced with the workspace database
            </div>
          </div>
        </div>
      </motion.div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Active projects"
          value={activeProjects.length}
          hint={`${inProgress.length} in progress`}
          icon={<FolderKanban className="h-3.5 w-3.5" />}
        />
        <StatTile
          label="Open tasks"
          value={openTasks.length}
          hint={overdue.length ? `${overdue.length} overdue` : 'All on schedule'}
          icon={<CheckSquare2 className="h-3.5 w-3.5" />}
          tone={overdue.length ? 'warning' : 'sky'}
        />
        <StatTile
          label="Unread messages"
          value={unread}
          hint={unread ? 'Waiting for you' : 'You are caught up'}
          icon={<MessageSquare className="h-3.5 w-3.5" />}
          tone={unread ? 'accent' : 'success'}
        />
        <StatTile
          label="Shared files"
          value={data.files.length}
          hint="Private to the workspace"
          icon={<FileText className="h-3.5 w-3.5" />}
          tone="sky"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          <section>
            <SectionHeader
              title="Active projects"
              description={`${activeProjects.length} in this workspace`}
              action={
                <Link to="/projects" className="flex items-center gap-1 text-[11px] font-medium text-sub hover:text-ink">
                  All projects <ArrowUpRight className="h-3 w-3" />
                </Link>
              }
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {activeProjects.slice(0, 4).map((project, index) => {
                const projectTasks = data.tasks.filter((t) => t.projectId === project.id)
                const completed = projectTasks.filter((t) => t.status === 'done').length
                return (
                  <motion.button
                    key={project.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => navigate(`/projects/${project.id}`)}
                    className="group relative overflow-hidden rounded-card glass p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.14] hover:shadow-lift"
                  >
                    <span
                      className="absolute inset-x-0 top-0 h-[2px] opacity-70"
                      style={{ background: `linear-gradient(90deg, transparent, ${project.color}, transparent)` }}
                    />
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[12px] font-semibold text-ink"
                          style={{ background: `${project.color}22`, border: `1px solid ${project.color}40` }}
                        >
                          {project.name.slice(0, 1)}
                        </span>
                        <div>
                          <p className="text-[12.5px] font-medium text-ink">{project.name}</p>
                          <p className="mt-0.5 text-[9.5px] text-muted">
                            {project.repoFullName ? project.repoFullName.split('/')[1] : 'No repository'}
                          </p>
                        </div>
                      </div>
                      <Badge tone={PROJECT_STATUS_TONE[project.status]}>{PROJECT_STATUS_LABEL[project.status]}</Badge>
                    </div>
                    <p className="mt-2.5 line-clamp-2 min-h-[30px] text-[10.5px] leading-[15px] text-sub">
                      {truncate(project.description, 96)}
                    </p>
                    <div className="mt-3 flex items-center justify-between text-[9.5px] text-muted">
                      <span>{project.progress}% complete</span>
                      <span>{completed}/{projectTasks.length || 0} tasks</span>
                    </div>
                    <Progress value={project.progress} className="mt-1.5" height={4} />
                    <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-2.5">
                      <AvatarStack profiles={[viewer, partner].filter(Boolean) as typeof data.profiles} size={19} />
                      <span className="flex items-center gap-1 text-[9.5px] text-muted">
                        <Clock3 className="h-2.5 w-2.5" />
                        {relativeTime(project.updatedAt)}
                      </span>
                    </div>
                  </motion.button>
                )
              })}
              {activeProjects.length === 0 && (
                <div className="sm:col-span-2 rounded-card border border-dashed border-white/[0.1] p-6 text-center">
                  <p className="text-[12px] text-sub">Nothing here yet. Build something together.</p>
                  <Button size="sm" variant="secondary" className="mt-3" onClick={() => navigate('/projects?new=1')}>
                    <Plus className="h-3 w-3" /> New project
                  </Button>
                </div>
              )}
            </div>
          </section>

          <section>
            <SectionHeader
              title="Recent activity"
              description="Everything that moved, newest first"
              action={
                <span className="flex items-center gap-1.5 text-[9.5px] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" /> Live
                </span>
              }
            />
            <Panel padding={false} className="overflow-hidden">
              <div className="divide-y divide-white/[0.045]">
                {recentActivity.length === 0 ? (
                  <p className="px-5 py-8 text-center text-[11.5px] text-muted">The activity feed is quiet.</p>
                ) : (
                  recentActivity.map((entry) => {
                    const actor = profileById(entry.actorId)
                    const icon =
                      entry.type === 'message' ? MessageSquare
                        : entry.type === 'task' ? CheckSquare2
                        : entry.type === 'file' ? FileText
                        : entry.type === 'snippet' ? Code2
                        : entry.type === 'github' ? Github
                        : entry.type === 'calendar' ? CalendarDays
                        : FolderKanban
                    const Icon = icon
                    return (
                      <div key={entry.id} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.025]">
                        <Avatar profile={actor} size={26} />
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border border-white/[0.07] bg-white/[0.03] text-muted">
                          <Icon className="h-3 w-3" />
                        </span>
                        <p className="min-w-0 flex-1 truncate text-[11px] text-sub">
                          <span className="font-medium text-ink">{actor?.displayName.split(' ')[0] ?? 'Someone'}</span>{' '}
                          {entry.summary}
                          {typeof entry.metadata?.title === 'string' && (
                            <span className="text-muted"> · {entry.metadata.title as string}</span>
                          )}
                        </p>
                        <span className="shrink-0 text-[9.5px] text-muted">{relativeTime(entry.createdAt)}</span>
                      </div>
                    )
                  })
                )}
              </div>
            </Panel>
          </section>
        </div>

        <div className="space-y-4">
          <section>
            <SectionHeader
              title="Task overview"
              description="The shared board at a glance"
              action={
                <Link to="/tasks" className="text-[11px] text-sub hover:text-ink">
                  Board <ArrowUpRight className="h-3 w-3" />
                </Link>
              }
            />
            <Panel>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'To do', value: openTasks.filter((t) => t.status === 'todo').length, tone: 'text-ink' },
                  { label: 'In motion', value: openTasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length, tone: 'text-sky' },
                  { label: 'Done', value: doneTasks.length, tone: 'text-success' },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-[11px] border border-white/[0.06] bg-white/[0.025] px-2.5 py-2.5 text-center">
                    <p className={cn('text-[17px] font-semibold leading-none', stat.tone)}>{stat.value}</p>
                    <p className="mt-1.5 text-[9px] uppercase tracking-wide text-muted">{stat.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-1">
                {nextTasks.map((task) => (
                  <Link
                    key={task.id}
                    to={`/tasks?focus=${task.id}`}
                    className="flex items-center gap-2.5 rounded-[9px] px-1.5 py-1.5 transition-colors hover:bg-white/[0.035]"
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        task.priority === 'urgent' ? 'bg-danger' : task.priority === 'high' ? 'bg-warning' : 'bg-muted',
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate text-[11px] text-sub">{task.title}</span>
                    <span className={cn('shrink-0 text-[9.5px]', isOverdue(task.dueDate) ? 'text-danger' : 'text-muted')}>
                      {friendlyDueDate(task.dueDate)}
                    </span>
                  </Link>
                ))}
                {nextTasks.length === 0 && (
                  <p className="px-1.5 py-4 text-center text-[11px] text-muted">A fresh workspace. Add your first task.</p>
                )}
              </div>
            </Panel>
          </section>

          <section>
            <SectionHeader
              title="Upcoming"
              description="Next on the shared calendar"
              action={
                <Link to="/calendar" className="text-[11px] text-sub hover:text-ink">
                  Calendar <ArrowUpRight className="h-3 w-3" />
                </Link>
              }
            />
            <Panel padding={false}>
              {upcoming.length === 0 ? (
                <div className="px-5 py-8 text-center">
                  <CalendarDays className="mx-auto mb-2 h-4 w-4 text-muted" />
                  <p className="text-[11px] text-muted">No events ahead. Enjoy the quiet.</p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.045]">
                  {upcoming.map((event) => {
                    const start = new Date(event.startAt)
                    const project = data.projects.find((p) => p.id === event.projectId)
                    return (
                      <Link key={event.id} to="/calendar" className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.025]">
                        <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-[9px] border border-white/[0.08] bg-white/[0.035]">
                          <span className="text-[7.5px] uppercase tracking-wide text-muted">{format(start, 'MMM')}</span>
                          <span className="text-[12px] font-semibold leading-tight text-ink">{format(start, 'd')}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] font-medium text-ink">{event.title}</p>
                          <p className="mt-0.5 truncate text-[9.5px] text-muted">
                            {formatTime(event.startAt)}
                            {project ? ` · ${project.name}` : event.location ? ` · ${event.location}` : ''}
                          </p>
                        </div>
                        <ArrowRight className="h-3 w-3 text-muted" />
                      </Link>
                    )
                  })}
                </div>
              )}
            </Panel>
          </section>

          <section>
            <SectionHeader
              title="GitHub"
              description={data.repositories.length ? `${data.repositories.length} linked repositories` : 'Not connected yet'}
              action={
                <Link to="/github" className="text-[11px] text-sub hover:text-ink">
                  Open <ArrowUpRight className="h-3 w-3" />
                </Link>
              }
            />
            <Panel>
              {data.repositories.length === 0 ? (
                <div className="text-center">
                  <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-[11px] border border-white/[0.08] bg-white/[0.035]">
                    <Github className="h-4 w-4 text-muted" />
                  </div>
                  <p className="mt-2.5 text-[11.5px] font-medium text-ink">Bring your repositories into J&J.</p>
                  <p className="mx-auto mt-1 max-w-[240px] text-[10.5px] leading-4 text-muted">
                    Connect GitHub to see real commits, pull requests and issues beside your work.
                  </p>
                  <Button size="sm" variant="secondary" className="mt-3" onClick={() => navigate('/github')}>
                    Connect GitHub
                  </Button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {data.repositories.slice(0, 3).map((repo) => (
                    <Link key={repo.id} to={`/github?repo=${encodeURIComponent(repo.fullName)}`} className="flex items-center gap-2 rounded-[9px] px-1.5 py-1.5 hover:bg-white/[0.035]">
                      <Github className="h-3.5 w-3.5 text-muted" />
                      <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-sub">{repo.fullName}</span>
                      <span className="text-[9px] text-muted">{repo.language ?? '—'}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Panel>
          </section>

          {doneTasks.length > 0 && (
            <div className="flex items-center gap-2.5 rounded-[13px] border border-success/15 bg-success/[0.045] px-3.5 py-3">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
              <p className="text-[10.5px] leading-4 text-sub">
                <span className="font-medium text-success">{doneTasks.length} task{doneTasks.length === 1 ? '' : 's'} finished.</span>{' '}
                Quiet progress is still progress.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
