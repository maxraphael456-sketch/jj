import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { useAuth } from '@/features/auth/AuthProvider'

export default function ResetPasswordPage() {
  const { status, updatePassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await updatePassword(password)
      setDone(true)
      window.setTimeout(() => navigate(status === 'authenticated' ? '/' : '/login', { replace: true }), 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <Link to="/login" className="mb-7 inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
      </Link>
      <div className="mb-6 flex h-11 w-11 items-center justify-center rounded-[14px] border border-white/[0.09] bg-white/[0.04]">
        <KeyRound className="h-5 w-5 text-[var(--accent)]" />
      </div>
      <h2 className="text-[25px] font-semibold tracking-[-0.03em] text-ink">Set a new password.</h2>
      <p className="mt-2 text-[12.5px] leading-5 text-sub">
        Choose something only you know. Your partner will never see it.
      </p>

      {done ? (
        <div className="mt-6 rounded-[16px] border border-success/20 bg-success/[0.06] p-5">
          <ShieldCheck className="mb-2 h-5 w-5 text-success" />
          <p className="text-[13px] font-medium text-ink">Password updated.</p>
          <p className="mt-1 text-[11.5px] text-sub">Taking you back into the workspace…</p>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="New password" htmlFor="new-password">
            <Input
              id="new-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="8+ characters"
              autoComplete="new-password"
              required
            />
          </Field>
          <Field label="Confirm password" htmlFor="new-confirm">
            <Input
              id="new-confirm"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="Repeat password"
              autoComplete="new-password"
              required
            />
          </Field>
          {error && (
            <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11.5px] text-danger">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </div>
          )}
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
            Update password
          </Button>
          {status !== 'authenticated' && (
            <p className="text-center text-[10.5px] leading-4 text-muted">
              If this page was not opened from a recovery email, request a new link from the sign-in screen.
            </p>
          )}
        </form>
      )}
    </AuthLayout>
  )
}
