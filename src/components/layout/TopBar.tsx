import { useNavigate, useLocation } from 'react-router-dom'
import { ChevronDown, Github, LogOut, Menu as MenuIcon, Search, Settings, Sparkles, UserRound } from 'lucide-react'
import { Menu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/Menu'
import { Kbd } from '@/components/ui/Controls'
import { Avatar } from '@/components/ui/Avatar'
import { NotificationsMenu } from './NotificationsMenu'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useAuth } from '@/features/auth/AuthProvider'
import { pageMeta } from '@/lib/navigation'
import { useEffect, useState } from 'react'

export function TopBar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { data, viewer, partnerOnline, partner } = useWorkspace()
  const { signOut, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [isMac, setIsMac] = useState(true)

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform))
  }, [])

  const meta = pageMeta(location.pathname)
  const projectMatch = location.pathname.match(/^\/projects\/([^/]+)/)
  const project = projectMatch ? data?.projects.find((p) => p.id === projectMatch[1]) : null
  const title = project ? project.name : meta.title
  const eyebrow = project ? 'Projects' : meta.eyebrow

  const openSearch = () => window.dispatchEvent(new CustomEvent('jj:open-search'))

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.065] bg-[#08090D]/72 backdrop-blur-2xl">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="flex h-9 w-9 items-center justify-center rounded-[11px] text-sub transition-colors hover:bg-white/[0.06] hover:text-ink lg:hidden"
          >
            <MenuIcon className="h-[18px] w-[18px]" />
          </button>
          <div className="min-w-0">
            {eyebrow && (
              <p className="hidden text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted sm:block">
                {eyebrow}
              </p>
            )}
            <h1 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-ink sm:text-[15px]">{title}</h1>
          </div>
          {partner && (
            <div className="ml-2 hidden items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 xl:flex">
              <span className={`h-1.5 w-1.5 rounded-full ${partnerOnline ? 'bg-success' : 'bg-muted'}`} />
              <span className="text-[10px] text-sub">
                {partner.displayName.split(' ')[0]} {partnerOnline ? 'is here' : 'is away'}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={openSearch}
            className="hidden h-9 items-center gap-2.5 rounded-[11px] border border-white/[0.08] bg-white/[0.035] pl-3 pr-2 text-[12px] text-muted transition-colors hover:border-white/[0.14] hover:bg-white/[0.055] sm:flex sm:w-[230px] md:w-[270px]"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="flex-1 text-left">Search everything</span>
            <span className="flex items-center gap-0.5">
              <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
              <Kbd>K</Kbd>
            </span>
          </button>
          <button
            onClick={openSearch}
            aria-label="Search"
            className="flex h-9 w-9 items-center justify-center rounded-[11px] text-sub hover:bg-white/[0.06] hover:text-ink sm:hidden"
          >
            <Search className="h-[17px] w-[17px]" />
          </button>

          <NotificationsMenu />

          <Menu
            width={248}
            trigger={({ toggle }) => (
              <button
                onClick={toggle}
                className="ml-1 flex items-center gap-2 rounded-[12px] border border-transparent p-0.5 pr-1.5 transition-colors hover:border-white/[0.08] hover:bg-white/[0.04]"
                aria-label="Account menu"
              >
                <Avatar profile={viewer} size={31} online />
                <ChevronDown className="hidden h-3 w-3 text-muted sm:block" />
              </button>
            )}
          >
            <div className="flex items-center gap-2.5 px-2.5 py-2.5">
              <Avatar profile={viewer} size={36} />
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-ink">{viewer?.displayName}</p>
                <p className="truncate text-[10.5px] text-muted">{user?.email}</p>
              </div>
            </div>
            <MenuSeparator />
            <MenuLabel>Account</MenuLabel>
            <MenuItem icon={<UserRound className="h-3.5 w-3.5" />} onClick={() => navigate('/settings')}>
              Profile & preferences
            </MenuItem>
            <MenuItem icon={<Settings className="h-3.5 w-3.5" />} onClick={() => navigate('/settings')}>
              Workspace settings
            </MenuItem>
            <MenuItem icon={<Github className="h-3.5 w-3.5" />} onClick={() => navigate('/github')}>
              GitHub connections
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              danger
              icon={<LogOut className="h-3.5 w-3.5" />}
              onClick={async () => {
                await signOut()
                navigate('/login')
              }}
            >
              Sign out
            </MenuItem>
          </Menu>
        </div>
      </div>
    </header>
  )
}
