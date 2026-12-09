import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { adapter, WorkspaceAccessError, type PresenceChannel } from '@/data'
import { useAuth } from '@/features/auth/AuthProvider'
import type { Profile, WorkspaceData } from '@/types/models'

interface WorkspaceContextValue {
  data: WorkspaceData | null
  viewer: Profile | null
  partner: Profile | null
  profileById: (id: string | null | undefined) => Profile | null
  loading: boolean
  accessDenied: boolean
  /** No workspace exists yet, so the signed-in user can claim it. */
  setupRequired: boolean
  error: string | null
  refresh: (silent?: boolean) => Promise<void>
  presence: Record<string, boolean>
  partnerOnline: boolean
  partnerTyping: boolean
  sendTyping: () => void
  unreadNotifications: number
  unreadMessages: number
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, status, workspaceExists } = useAuth()
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [setupRequired, setSetupRequired] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [presence, setPresence] = useState<Record<string, boolean>>({})
  const [partnerTyping, setPartnerTyping] = useState(false)
  const typingChannel = useRef<{ send: () => void; close: () => void } | null>(null)
  const typingTimeout = useRef<number | undefined>(undefined)
  const presenceChannel = useRef<PresenceChannel | null>(null)
  const inFlight = useRef(false)

  const refresh = useCallback(
    async (silent = false) => {
      if (!user) return
      if (inFlight.current) return
      inFlight.current = true
      if (!silent) setLoading(true)
      try {
        const next = await adapter.load(user.id)
        setData(next)
        setError(null)
        setAccessDenied(false)
        setSetupRequired(false)
      } catch (err) {
        if (err instanceof WorkspaceAccessError) {
          const exists = await workspaceExists().catch(() => true)
          setSetupRequired(!exists)
          setAccessDenied(exists)
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load your workspace.')
        }
      } finally {
        inFlight.current = false
        setLoading(false)
      }
    },
    [user, workspaceExists],
  )

  useEffect(() => {
    if (status !== 'authenticated' || !user) {
      setData(null)
      setLoading(false)
      return
    }
    void refresh(false)
  }, [status, user, refresh])

  const workspaceId = data?.workspace.id

  useEffect(() => {
    if (!workspaceId || !user) return
    let timer: number | undefined
    const unsubscribe = adapter.subscribe(workspaceId, () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void refresh(true), 180)
    })
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [workspaceId, user, refresh])

  useEffect(() => {
    if (!workspaceId || !user) return
    const channel = adapter.subscribePresence(workspaceId, user.id, (userId, online) => {
      setPresence((current) => ({ ...current, [userId]: online }))
    })
    presenceChannel.current = channel
    return () => {
      channel.close()
      presenceChannel.current = null
    }
  }, [workspaceId, user])

  useEffect(() => {
    if (!workspaceId || !user) return
    const channel = adapter.subscribeTyping(workspaceId, user.id, () => {
      setPartnerTyping(true)
      window.clearTimeout(typingTimeout.current)
      typingTimeout.current = window.setTimeout(() => setPartnerTyping(false), 2800)
    })
    typingChannel.current = channel
    return () => {
      channel.close()
      typingChannel.current = null
      window.clearTimeout(typingTimeout.current)
    }
  }, [workspaceId, user])

  const sendTyping = useCallback(() => {
    typingChannel.current?.send()
  }, [])

  const viewer = useMemo(
    () => data?.profiles.find((p) => p.id === user?.id) ?? null,
    [data?.profiles, user?.id],
  )

  const partner = useMemo(() => {
    if (!data) return null
    return data.profiles.find((p) => p.id !== user?.id) ?? null
  }, [data, user?.id])

  const profileById = useCallback(
    (id: string | null | undefined) => (id ? data?.profiles.find((p) => p.id === id) ?? null : null),
    [data?.profiles],
  )

  const unreadNotifications = useMemo(() => {
    if (!data || !user) return 0
    return data.notifications.filter((n) => n.userId === user.id && !n.readAt).length
  }, [data, user])

  const unreadMessages = useMemo(() => {
    if (!data || !user) return 0
    return data.messages.filter((m) => m.senderId !== user.id && !m.readAt && !m.deletedAt).length
  }, [data, user])

  const partnerOnline = partner ? Boolean(presence[partner.id]) : false

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      data,
      viewer,
      partner,
      profileById,
      loading,
      accessDenied,
      setupRequired,
      error,
      refresh,
      presence,
      partnerOnline,
      partnerTyping,
      sendTyping,
      unreadNotifications,
      unreadMessages,
    }),
    [
      data,
      viewer,
      partner,
      profileById,
      loading,
      accessDenied,
      setupRequired,
      error,
      refresh,
      presence,
      partnerOnline,
      partnerTyping,
      sendTyping,
      unreadNotifications,
      unreadMessages,
    ],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
