import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, LogOut, RefreshCw, ShieldQuestion } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Logo, Monogram } from '@/components/ui/Logo'
import { useAuth } from '@/features/auth/AuthProvider'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { invitationTokenProblem } from '@/lib/validation'

export function Splash({ label = 'Opening your workspace…' }: { label?: string }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-void">
      <div className="ambient" aria-hidden="true" />
      <div className="noise" aria-hidden="true" />
      <div className="relative flex flex-col items-center">
        <div className="relative">
          <div className="absolute inset-0 animate-pulse rounded-[18px] bg-[var(--accent)]/20 blur-xl" />
          <Monogram size={54} className="relative" />
        </div>
        <p className="mt-6 text-[11px] font-medium uppercase tracking-[0.22em] text-muted">J&J</p>
        <p className="mt-2 text-[12.5px] text-sub">{label}</p>
        <div className="mt-5 h-[2px] w-28 overflow-hidden rounded-full bg-white/[0.07]">
          <div className="h-full w-1/2 animate-[shimmer_1.6s_infinite] rounded-full bg-[var(--accent)]" />
        </div>
      </div>
    </div>
  )
}

export function AccessPending() {
  const { user, signOut, acceptPendingInvite } = useAuth()
  const { refresh } = useWorkspace()
  const [token, setToken] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [hint, setHint] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setHint(true), 6000)
    return () => window.clearTimeout(timer)
  }, [])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const issue = invitationTokenProblem(token)
    if (issue) {
      setError(issue)
      return
    }
    setLoading(true)
    const accepted = await acceptPendingInvite(token.trim())
    setLoading(false)
    if (!accepted) {
      setError('That invitation could not be claimed. Check the token or ask your partner for a new one.')
      return
    }
    await refresh(false)
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5">
      <div className="ambient" aria-hidden="true" />
      <div className="noise" aria-hidden="true" />
      <div className="relative w-full max-w-[440px] rounded-modal glass p-7">
        <Logo size={34} />
        <div className="mt-7 flex h-11 w-11 items-center justify-center rounded-[14px] border border-white/[0.09] bg-white/[0.04]">
          <ShieldQuestion className="h-5 w-5 text-[var(--accent)]" />
        </div>
        <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.03em] text-ink">One step left.</h1>
        <p className="mt-2 text-[12.5px] leading-5 text-sub">
          You are signed in as <span className="text-ink">{user?.email}</span>, but this account is not part of a
          workspace yet. Paste the invitation token your partner shared with you.
        </p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <Field label="Invitation token" htmlFor="invite-token">
            <Input
              id="invite-token"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="Paste the token from your invite link"
              required
            />
          </Field>
          {error && (
            <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11.5px] leading-5 text-danger">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </div>
          )}
          <Button type="submit" variant="primary" className="w-full" loading={loading}>
            Claim invitation <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </form>
        {hint && (
          <p className="mt-4 rounded-[10px] border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[10.5px] leading-4 text-muted">
            Tip: opening the full invite link (which ends in <code className="font-mono text-sub">?token=…</code>)
            claims it automatically after sign-in.
          </p>
        )}
        <div className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-4 text-[11px]">
          <Link to="/login" className="text-muted hover:text-sub">Use a different account</Link>
          <button onClick={() => void signOut()} className="flex items-center gap-1 text-muted hover:text-danger">
            <LogOut className="h-3 w-3" /> Sign out
          </button>
        </div>
      </div>
    </div>
  )
}

export function WorkspaceError({ message }: { message: string }) {
  const { refresh } = useWorkspace()
  const { signOut } = useAuth()
  const [retrying, setRetrying] = useState(false)

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5">
      <div className="ambient" aria-hidden="true" />
      <div className="relative w-full max-w-[500px] rounded-modal glass p-7">
        <div className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-danger/25 bg-danger/10">
          <AlertTriangle className="h-5 w-5 text-danger" />
        </div>
        <h1 className="mt-4 text-[21px] font-semibold tracking-[-0.02em] text-ink">The workspace did not open.</h1>
        <p className="mt-2 text-[12.5px] leading-5 text-sub">
          Something on the backend rejected the request. The details are below — they usually point at the fix.
        </p>
        <pre className="mt-4 max-h-40 overflow-auto rounded-[12px] border border-white/[0.08] bg-black/30 p-3 font-mono text-[10.5px] leading-5 text-danger/90 scroll-thin">
          {message}
        </pre>
        <p className="mt-3 text-[10.5px] leading-4 text-muted">
          If this mentions a missing relation or policy, run the SQL migration in{' '}
          <code className="font-mono text-sub">supabase/migrations</code> and refresh. If it mentions RLS, make sure
          your account has a row in <code className="font-mono text-sub">workspace_members</code>.
        </p>
        <div className="mt-6 flex gap-2">
          <Button
            variant="primary"
            loading={retrying}
            onClick={async () => {
              setRetrying(true)
              await refresh(false)
              setRetrying(false)
            }}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Try again
          </Button>
          <Button variant="ghost" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  )
}
