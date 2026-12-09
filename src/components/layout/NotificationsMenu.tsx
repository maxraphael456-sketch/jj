import { useNavigate } from 'react-router-dom'
import {
  AtSign,
  Bell,
  Bot,
  Calendar,
  CheckCheck,
  CheckSquare2,
  Code2,
  FolderKanban,
  Github,
  Inbox,
  MessageSquare,
  Share2,
} from 'lucide-react'
import { Menu, MenuLabel } from '@/components/ui/Menu'
import { IconButton } from '@/components/ui/Button'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useActions } from '@/features/workspace/useActions'
import { cn, relativeTime } from '@/lib/utils'
import type { AppNotification } from '@/types/models'

const icons = {
  message: MessageSquare,
  task_assigned: CheckSquare2,
  task_completed: CheckCheck,
  project_updated: FolderKanban,
  file_shared: Share2,
  github: Github,
  calendar: Calendar,
  snippet: Code2,
  agent: Bot,
}

function routeFor(notification: AppNotification): string {
  switch (notification.type) {
    case 'message':
      return '/messages'
    case 'task_assigned':
    case 'task_completed':
      return '/tasks'
    case 'project_updated':
      return notification.entityType === 'project' && notification.entityId
        ? `/projects/${notification.entityId}`
        : '/projects'
    case 'file_shared':
      return '/files'
    case 'github':
      return '/github'
    case 'calendar':
      return '/calendar'
    case 'agent':
      return '/messages'
    case 'snippet':
      return '/studio'
    default:
      return '/'
  }
}

export function NotificationsMenu() {
  const { data, unreadNotifications } = useWorkspace()
  const actions = useActions()
  const navigate = useNavigate()
  const notifications = (data?.notifications ?? [])
    .filter((n) => !n.readAt || n.readAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12)

  return (
    <Menu
      width={372}
      trigger={({ toggle }) => (
        <button
          onClick={toggle}
          aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`}
          className="relative flex h-9 w-9 items-center justify-center rounded-[11px] text-sub transition-colors hover:bg-white/[0.06] hover:text-ink"
        >
          <Bell className="h-[17px] w-[17px]" strokeWidth={1.8} />
          {unreadNotifications > 0 && (
            <span className="absolute right-[7px] top-[7px] flex min-w-[15px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[8.5px] font-bold leading-[15px] text-[#0B0910] ring-2 ring-[#0D0E14]">
              {unreadNotifications > 9 ? '9+' : unreadNotifications}
            </span>
          )}
        </button>
      )}
      className="p-0"
    >
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-3">
        <div className="flex items-center gap-2">
          <span className="text-[12.5px] font-semibold text-ink">Notifications</span>
          {unreadNotifications > 0 && (
            <span className="rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[9.5px] text-sub">
              {unreadNotifications} new
            </span>
          )}
        </div>
        {unreadNotifications > 0 && (
          <button
            onClick={() => void actions?.markAllNotificationsRead()}
            className="text-[10.5px] font-medium text-[var(--accent)] hover:underline"
          >
            Mark all read
          </button>
        )}
      </div>
      <div className="max-h-[420px] overflow-y-auto p-1.5 scroll-thin">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <Inbox className="mb-2 h-5 w-5 text-muted" />
            <p className="text-[12px] text-sub">You are all caught up.</p>
            <p className="mt-1 text-[11px] text-muted">Quiet is good.</p>
          </div>
        ) : (
          notifications.map((notification) => {
            const Icon = icons[notification.type] ?? AtSign
            return (
              <button
                key={notification.id}
                onClick={() => {
                  if (!notification.readAt) void actions?.markNotificationRead(notification)
                  navigate(routeFor(notification))
                }}
                className={cn(
                  'group flex w-full items-start gap-3 rounded-[11px] px-2.5 py-2.5 text-left transition-colors hover:bg-white/[0.05]',
                  !notification.readAt && 'bg-white/[0.025]',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] border',
                    !notification.readAt
                      ? 'border-[rgba(var(--accent-rgb),0.25)] bg-[rgba(var(--accent-rgb),0.12)] text-[var(--accent)]'
                      : 'border-white/[0.07] bg-white/[0.04] text-muted',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className={cn('text-[11.5px] leading-4', notification.readAt ? 'text-sub' : 'font-medium text-ink')}>
                      {notification.title}
                    </p>
                    <span className="shrink-0 text-[9.5px] text-muted">{relativeTime(notification.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted">{notification.body}</p>
                </div>
                {!notification.readAt && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />}
              </button>
            )
          })
        )}
      </div>
      <div className="border-t border-white/[0.07] px-3 py-2">
        <MenuLabel>Updates arrive live while you are here</MenuLabel>
      </div>
    </Menu>
  )
}
