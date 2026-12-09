import { NavLink, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, LogOut, Settings, Sparkles } from 'lucide-react'
import { Bot } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { agentIsLive } from '@/lib/mentions'
import { Logo, Monogram } from '@/components/ui/Logo'
import { NAV_ITEMS, SETTINGS_ITEM } from '@/lib/navigation'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useAuth } from '@/features/auth/AuthProvider'
import { cn } from '@/lib/utils'
import type { MouseEvent } from 'react'

export function Sidebar({
  collapsed,
  onToggle,
  onNavigate,
  mobile,
}: {
  collapsed: boolean
  onToggle: () => void
  onNavigate?: () => void
  mobile?: boolean
}) {
  const { data, viewer, partner, partnerOnline, unreadMessages } = useWorkspace()
  const agents = data?.agents ?? []
  const { signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async (event: MouseEvent) => {
    event.preventDefault()
    await signOut()
    navigate('/login')
  }

  const width = collapsed && !mobile ? 82 : 268

  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden border-r border-white/[0.07] bg-[#0A0B10]/88 backdrop-blur-2xl"
      style={{ width: mobile ? 282 : width }}
    >
      <div className={cn('flex h-16 shrink-0 items-center', collapsed && !mobile ? 'justify-center px-2' : 'justify-between px-4')}>
        <button onClick={() => navigate('/')} className="flex items-center" aria-label="J&J home">
          {collapsed && !mobile ? <Monogram size={30} /> : <Logo size={30} />}
        </button>
        {!mobile && (
          <button
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-white/[0.06] hover:text-ink',
              collapsed && 'absolute left-[22px] top-[18px] opacity-0 hover:opacity-100',
            )}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="mx-3 mb-3 flex items-center gap-3 rounded-[14px] border border-white/[0.07] bg-white/[0.035] px-3 py-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#9B87F5]/30 to-[#7EA7FF]/20 text-[11px] font-semibold text-ink">
            {data?.workspace.name
              .split(/\s+/)
              .slice(0, 2)
              .map((word) => word[0])
              .join('') ?? 'J&J'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-medium text-ink">{data?.workspace.name ?? 'J&J Studio'}</p>
            <p className="flex items-center gap-1.5 text-[10.5px] text-muted">
              <span className={cn('h-1.5 w-1.5 rounded-full', partnerOnline ? 'bg-success' : 'bg-muted')} />
              Private · {data?.members.length ?? 1} of 2 members
            </p>
          </div>
        </div>
      )}

      <nav className={cn('scroll-thin flex-1 overflow-y-auto pb-3', collapsed && !mobile ? 'px-2' : 'px-3')}>
        <p className={cn('mb-2 mt-1 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.17em] text-muted', collapsed && 'sr-only')}>
          Workspace
        </p>
        <div className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const badge = item.badge === 'messages' ? unreadMessages : 0
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'group relative flex items-center rounded-[11px] text-[12.5px] font-medium transition-all duration-150',
                    collapsed && !mobile ? 'h-10 justify-center' : 'h-9 gap-2.5 px-2.5',
                    isActive
                      ? 'bg-white/[0.085] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                      : 'text-sub hover:bg-white/[0.045] hover:text-ink',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-[var(--accent)]" />
                    )}
                    <item.icon
                      className={cn(
                        'h-[16px] w-[16px] shrink-0 transition-colors',
                        isActive ? 'text-[var(--accent)]' : 'text-muted group-hover:text-sub',
                      )}
                      strokeWidth={1.8}
                    />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {!collapsed && badge > 0 && (
                      <span className="flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9.5px] font-semibold text-[#0B0910]">
                        {badge > 9 ? '9+' : badge}
                      </span>
                    )}
                    {collapsed && badge > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                    )}
                  </>
                )}
              </NavLink>
            )
          })}
        </div>

        <div className="my-4 h-px bg-white/[0.06]" />
        <NavLink
          to={SETTINGS_ITEM.to}
          onClick={onNavigate}
          title={collapsed ? 'Settings' : undefined}
          className={({ isActive }) =>
            cn(
              'flex items-center rounded-[11px] text-[12.5px] font-medium transition-all duration-150',
              collapsed && !mobile ? 'h-10 justify-center' : 'h-9 gap-2.5 px-2.5',
              isActive ? 'bg-white/[0.085] text-ink' : 'text-sub hover:bg-white/[0.045] hover:text-ink',
            )
          }
        >
          <SETTINGS_ITEM.icon className="h-[16px] w-[16px] text-muted" strokeWidth={1.8} />
          {!collapsed && <span>Settings</span>}
        </NavLink>

        {agents.length > 0 && (
          <>
            <p className={cn('mb-2 mt-4 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.17em] text-muted', collapsed && 'sr-only')}>
              Agents
            </p>
            <div className="space-y-0.5">
              {agents.map((agent) => {
                const live = agentIsLive(agent)
                return (
                  <NavLink
                    key={agent.id}
                    to="/settings?section=agents"
                    onClick={onNavigate}
                    title={collapsed ? `@${agent.handle}` : undefined}
                    className={cn(
                      'flex items-center rounded-[11px] text-[12.5px] transition-colors',
                      collapsed && !mobile ? 'h-10 justify-center' : 'h-9 gap-2.5 px-2.5',
                      'text-sub hover:bg-white/[0.045] hover:text-ink',
                    )}
                  >
                    <span className="relative flex h-[16px] w-[16px] shrink-0 items-center justify-center">
                      <Bot className="h-[15px] w-[15px] text-muted" strokeWidth={1.8} />
                      <span
                        className={cn(
                          'absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full ring-2 ring-void',
                          live ? 'bg-success' : 'bg-muted',
                        )}
                      />
                    </span>
                    {!collapsed && (
                      <span className="min-w-0 flex-1 truncate">
                        {agent.name}
                        <span className="ml-1 text-[10px] text-muted">@{agent.handle}</span>
                      </span>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </>
        )}

        {!collapsed && (
          <div className="mt-5 rounded-[14px] border border-white/[0.06] bg-gradient-to-br from-[rgba(var(--accent-rgb),0.09)] to-transparent p-3">
            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--accent)]">
              <Sparkles className="h-3 w-3" />
              Two minds. One workspace.
            </div>
            <p className="mt-1.5 text-[10.5px] leading-4 text-muted">
              Everything here belongs to the two of you. Nothing is public.
            </p>
          </div>
        )}
      </nav>

      <div className={cn('shrink-0 border-t border-white/[0.07] p-3', collapsed && !mobile && 'flex flex-col items-center gap-2')}>
        {collapsed && !mobile ? (
          <>
            <button onClick={() => navigate('/settings')} title="Account settings">
              <Avatar profile={viewer} size={32} online />
            </button>
            <button
              onClick={handleSignOut}
              title="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/[0.06] hover:text-danger"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => navigate('/settings')}
              className="flex w-full items-center gap-2.5 rounded-[11px] px-2 py-1.5 text-left transition-colors hover:bg-white/[0.05]"
            >
              <Avatar profile={viewer} size={32} online />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-ink">{viewer?.displayName ?? 'You'}</p>
                <p className="truncate text-[10px] text-muted">{viewer?.title ?? 'Member'}</p>
              </div>
              <Settings className="h-3.5 w-3.5 text-muted" />
            </button>
            <div className="mt-1 flex items-center justify-between px-2 py-1">
              <span className="flex items-center gap-1.5 text-[10px] text-muted">
                <span className={cn('h-1.5 w-1.5 rounded-full', partnerOnline ? 'bg-success' : 'bg-muted')} />
                {partner ? `${partner.displayName.split(' ')[0]} ${partnerOnline ? 'online' : 'away'}` : 'Waiting for partner'}
              </span>
              <button
                onClick={handleSignOut}
                className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-muted transition-colors hover:text-danger"
              >
                <LogOut className="h-3 w-3" />
                Sign out
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
