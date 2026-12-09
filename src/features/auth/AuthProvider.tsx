import { createContext, useContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { get, remove, set } from '@/lib/storage'
import type { CurrentUser } from '@/types/models'

const PENDING_INVITE_KEY = 'jj.pending.invite'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

interface SignUpInput {
  token: string
  email: string
  password: string
  displayName: string
}

interface OwnerSignUpInput {
  email: string
  password: string
  displayName: string
}

interface SignUpResult {
  needsEmailConfirmation: boolean
}

interface AuthContextValue {
  status: AuthStatus
  user: CurrentUser | null
  signIn: (email: string, password: string) => Promise<void>
  signUpOwner: (input: OwnerSignUpInput) => Promise<SignUpResult>
  signUpWithInvite: (input: SignUpInput) => Promise<SignUpResult>
  signOut: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
  invitationPreview: (token: string) => Promise<{ email: string; workspaceName: string } | null>
  acceptPendingInvite: (token?: string) => Promise<boolean>
  /** True once any workspace exists. Until then the first account claims it. */
  workspaceExists: () => Promise<boolean>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function client() {
  if (!supabase) throw new Error('The workspace backend is not configured.')
  return supabase
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<CurrentUser | null>(null)

  useEffect(() => {
    const sb = client()
    let mounted = true
    void sb.auth.getSession().then(({ data }) => {
      if (!mounted) return
      if (data.session?.user) {
        setUser({ id: data.session.user.id, email: data.session.user.email ?? '' })
        setStatus('authenticated')
      } else {
        setStatus('unauthenticated')
      }
    })
    const { data: subscription } = sb.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? '' })
        setStatus('authenticated')
      } else {
        setUser(null)
        setStatus('unauthenticated')
      }
    })
    return () => {
      mounted = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  const workspaceExists = useCallback(async () => {
    const { data, error } = await client().rpc('workspace_exists')
    if (error) throw new Error(error.message)
    return Boolean(data)
  }, [])

  const acceptPendingInvite = useCallback(async (tokenOverride?: string) => {
    const token = tokenOverride ?? get<string>(PENDING_INVITE_KEY)
    if (!token) return false
    const { data, error } = await client().rpc('accept_invitation', { p_token: token })
    if (error) return false
    if (!data) return false
    remove(PENDING_INVITE_KEY)
    return true
  }, [])

  // A freshly confirmed account may have an invitation waiting to be claimed.
  useEffect(() => {
    if (status !== 'authenticated') return
    void acceptPendingInvite()
  }, [status, acceptPendingInvite])

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await client().auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message)
  }, [])

  /**
   * Creates the first account of a fresh deployment. The matching
   * `claim_workspace` RPC then creates the workspace and makes this user the
   * owner. Once a workspace exists the RPC refuses, so this cannot be used to
   * take over a live workspace.
   */
  const signUpOwner = useCallback(async (input: OwnerSignUpInput) => {
    const { data, error } = await client().auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: { display_name: input.displayName },
      },
    })
    if (error) throw new Error(error.message)
    return { needsEmailConfirmation: !data.session }
  }, [])

  const signUpWithInvite = useCallback(async (input: SignUpInput) => {
    set(PENDING_INVITE_KEY, input.token)
    const { data, error } = await client().auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: { display_name: input.displayName },
      },
    })
    if (error) {
      remove(PENDING_INVITE_KEY)
      throw new Error(error.message)
    }
    if (data.session) {
      const accepted = await acceptPendingInvite()
      if (!accepted) {
        throw new Error('This invitation link is invalid or has already been used.')
      }
      return { needsEmailConfirmation: false }
    }
    return { needsEmailConfirmation: true }
  }, [acceptPendingInvite])

  const signOut = useCallback(async () => {
    await client().auth.signOut()
    setUser(null)
    setStatus('unauthenticated')
  }, [])

  const requestPasswordReset = useCallback(async (email: string) => {
    const { error } = await client().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw new Error(error.message)
  }, [])

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await client().auth.updateUser({ password })
    if (error) throw new Error(error.message)
  }, [])

  const invitationPreview = useCallback(async (token: string) => {
    const { data, error } = await client().rpc('invitation_preview', { p_token: token })
    if (error) return null
    const row = Array.isArray(data) ? data[0] : data
    if (!row) return null
    return { email: row.email as string, workspaceName: row.workspace_name as string }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      signIn,
      signUpOwner,
      signUpWithInvite,
      signOut,
      requestPasswordReset,
      updatePassword,
      invitationPreview,
      acceptPendingInvite,
      workspaceExists,
    }),
    [
      status,
      user,
      signIn,
      signUpOwner,
      signUpWithInvite,
      signOut,
      requestPasswordReset,
      updatePassword,
      invitationPreview,
      acceptPendingInvite,
      workspaceExists,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
