import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, MailCheck, ShieldCheck, UserPlus } from 'lucide-react'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { useAuth } from '@/features/auth/AuthProvider'

export default function JoinPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const { invitationPreview, signUpWithInvite, status } = useAuth()
  const navigate = useNavigate()

  const [preview, setPreview] = useState<{ email: string; workspaceName: string } | null>(null)
  const [checking, setChecking] = useState(Boolean(token))
  const [invalid, setInvalid] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    if (status === 'authenticated') navigate('/', { replace: true })
  }, [status, navigate])

  useEffect(() => {
    let alive = true
    if (!token) {
      setChecking(false)
      setInvalid(true)
      return
    }
    void invitationPreview(token).then((result) => {
      if (!alive) return
      setChecking(false)
      if (!result) {
        setInvalid(true)
        return
      }
      setPreview(result)
      setEmail(result.email)
    })
    return () => {
      alive = false
    }
  }, [token, invitationPreview])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!preview) return
    if (displayName.trim().length < 2) {
      setError('Tell us your name — at least two characters.')
      return
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setLoading(true)
    try {
      const result = await signUpWithInvite({
        token,
        email,
        password,
        displayName: displayName.trim(),
      })
      if (result.needsEmailConfirmation) {
        setSent(true)
        return
      }
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
        <Link to="/login" className="mb-7 inline-flex items-center gap-1.5 text-[11.5px] text-muted transition-colors hover:text-ink">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>

        {checking ? (
          <div className="flex flex-col items-center py-16">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
            <p className="mt-3 text-[12px] text-sub">Checking your invitation…</p>
          </div>
        ) : invalid ? (
          <div>
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-[14px] border border-danger/25 bg-danger/10">
              <AlertCircle className="h-5 w-5 text-danger" />
            </div>
            <h2 className="text-[25px] font-semibold tracking-[-0.03em] text-ink">This invitation is not valid.</h2>
            <p className="mt-3 text-[12.5px] leading-6 text-sub">
              It may have expired, been revoked, or already been used. Ask your partner to send a fresh invitation
              from Workspace settings.
            </p>
            <Button variant="secondary" className="mt-6" onClick={() => navigate('/login')}>
              Go to sign in
            </Button>
          </div>
        ) : sent ? (
          <div>
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-[14px] border border-success/25 bg-success/10">
              <MailCheck className="h-5 w-5 text-success" />
            </div>
            <h2 className="text-[25px] font-semibold tracking-[-0.03em] text-ink">Confirm your email.</h2>
            <p className="mt-3 text-[12.5px] leading-6 text-sub">
              We sent a confirmation link to <span className="text-ink">{email}</span>. Once confirmed, your invitation
              is claimed automatically and your shared workspace opens.
            </p>
            <Link to="/login" className="mt-6 inline-block text-[12px] font-medium text-[var(--accent)]">
              Continue to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="mb-7">
              <p className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                <UserPlus className="h-3 w-3" /> You are invited
              </p>
              <h2 className="text-[26px] font-semibold tracking-[-0.03em] text-ink">
                Join {preview?.workspaceName ?? 'J&J'}.
              </h2>
              <p className="mt-2 text-[12.5px] leading-5 text-sub">
                Create the second account for your shared, private workspace.
              </p>
            </div>

            <Field label="Full name" htmlFor="name">
              <Input
                id="name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Your name"
                autoComplete="name"
                required
              />
            </Field>
            <Field label="Email" htmlFor="join-email" hint="Locked by invitation">
              <Input id="join-email" value={email} readOnly className="opacity-70" />
            </Field>
            <Field label="Password" htmlFor="join-password" hint="8+ characters">
              <div className="relative">
                <Input
                  id="join-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Choose a strong password"
                  autoComplete="new-password"
                  required
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <Field label="Confirm password" htmlFor="join-confirm">
              <Input
                id="join-confirm"
                type={showPassword ? 'text' : 'password'}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="Repeat your password"
                autoComplete="new-password"
                required
              />
            </Field>

            {error && (
              <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11.5px] leading-5 text-danger">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
              Create account
            </Button>
            <p className="flex items-center justify-center gap-1.5 pt-1 text-[10px] text-muted">
              <ShieldCheck className="h-3 w-3" />
              Your account can only see this one workspace.
            </p>
          </form>
        )}

        {sent && (
          <div className="mt-6 flex items-start gap-2 rounded-[12px] border border-success/20 bg-success/[0.05] px-3 py-2.5">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
            <p className="text-[10.5px] leading-4 text-sub">
              After confirmation, sign in and the invitation will be applied to your membership automatically.
            </p>
          </div>
        )}
      </motion.div>
    </AuthLayout>
  )
}
