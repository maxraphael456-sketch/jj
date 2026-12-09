import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, Eye, EyeOff, KeyRound, MailCheck, ShieldCheck } from 'lucide-react'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { useAuth } from '@/features/auth/AuthProvider'
import { displayNameProblem, isValidEmail, passwordProblem } from '@/lib/validation'

type Screen = 'signin' | 'first-run' | 'forgot'

export default function LoginPage() {
  const { status, signIn, signUpOwner, requestPasswordReset, workspaceExists } = useAuth()
  const navigate = useNavigate()

  const [screen, setScreen] = useState<Screen>('signin')
  const [checking, setChecking] = useState(true)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [confirmSent, setConfirmSent] = useState(false)

  useEffect(() => {
    if (status === 'authenticated') navigate('/', { replace: true })
  }, [status, navigate])

  // A deployment with no workspace yet has no accounts either, so the first
  // screen offers to create the owner instead of a sign-in that cannot work.
  useEffect(() => {
    let alive = true
    void workspaceExists()
      .then((exists) => {
        if (!alive) return
        if (!exists) setScreen('first-run')
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setChecking(false)
      })
    return () => {
      alive = false
    }
  }, [workspaceExists])

  const submitSignIn = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await signIn(email.trim(), password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.')
    } finally {
      setLoading(false)
    }
  }

  const submitFirstRun = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const nameIssue = displayNameProblem(displayName)
    if (nameIssue) {
      setError(nameIssue)
      return
    }
    if (!isValidEmail(email)) {
      setError('That email address is not valid.')
      return
    }
    const passwordIssue = passwordProblem(password)
    if (passwordIssue) {
      setError(passwordIssue)
      return
    }
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setLoading(true)
    try {
      const result = await signUpOwner({
        email: email.trim(),
        password,
        displayName: displayName.trim(),
      })
      if (result.needsEmailConfirmation) {
        setConfirmSent(true)
        return
      }
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your account.')
    } finally {
      setLoading(false)
    }
  }

  const sendReset = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!email.trim()) {
      setError('Enter the email you signed up with first.')
      return
    }
    setLoading(true)
    try {
      await requestPasswordReset(email.trim())
      setResetSent(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reset email.')
    } finally {
      setLoading(false)
    }
  }

  const heading =
    screen === 'forgot'
      ? { eyebrow: 'Password recovery', title: 'Reset your password.', body: 'We will send a secure link to the email attached to your account.' }
      : screen === 'first-run'
        ? { eyebrow: 'First run', title: 'Create the owner account.', body: 'This deployment has no workspace yet. The first account becomes the owner and claims it.' }
        : { eyebrow: 'Welcome back', title: 'Sign in to J&J.', body: 'Your shared space is exactly as you left it.' }

  return (
    <AuthLayout>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-7">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">{heading.eyebrow}</p>
          <h2 className="text-[26px] font-semibold tracking-[-0.03em] text-ink">{heading.title}</h2>
          <p className="mt-2 text-[12.5px] leading-5 text-sub">{heading.body}</p>
        </div>

        {checking ? (
          <div className="flex items-center gap-3 rounded-[14px] border border-white/[0.07] bg-white/[0.025] px-4 py-3.5">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
            <span className="text-[11.5px] text-sub">Checking this workspace…</span>
          </div>
        ) : confirmSent ? (
          <div className="rounded-[16px] border border-success/20 bg-success/[0.06] p-5">
            <MailCheck className="mb-3 h-6 w-6 text-success" />
            <p className="text-[13px] font-medium text-ink">Confirm your email.</p>
            <p className="mt-1.5 text-[12px] leading-5 text-sub">
              We sent a confirmation link to {email}. Open it, then sign in — the workspace is created for you on the
              first sign-in.
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-4"
              onClick={() => {
                setConfirmSent(false)
                setScreen('signin')
              }}
            >
              Back to sign in
            </Button>
          </div>
        ) : screen === 'first-run' ? (
          <form onSubmit={submitFirstRun} className="space-y-4">
            <Field label="Your name" htmlFor="owner-name">
              <Input
                id="owner-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Jules Avery"
                autoComplete="name"
                autoFocus
                required
              />
            </Field>
            <Field label="Email" htmlFor="owner-email">
              <Input
                id="owner-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
            </Field>
            <Field label="Password" htmlFor="owner-password">
              <div className="relative">
                <Input
                  id="owner-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="8+ characters"
                  required
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <Field label="Confirm password" htmlFor="owner-confirm">
              <Input
                id="owner-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="Repeat password"
                required
              />
            </Field>

            {error && (
              <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11.5px] leading-5 text-danger">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
              Create account
            </Button>
            <button
              type="button"
              onClick={() => setScreen('signin')}
              className="w-full pt-1 text-[11.5px] text-sub transition-colors hover:text-ink"
            >
              I already have an account
            </button>
          </form>
        ) : screen === 'signin' ? (
          <form onSubmit={submitSignIn} className="space-y-4">
            <Field label="Email" htmlFor="email">
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
            </Field>
            <Field label="Password" htmlFor="password">
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••••••"
                  required
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-ink"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            {error && (
              <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11.5px] leading-5 text-danger">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading}>
              Sign in
            </Button>
            <div className="flex items-center justify-between pt-1 text-[11.5px]">
              <button
                type="button"
                onClick={() => {
                  setScreen('forgot')
                  setError(null)
                }}
                className="text-sub transition-colors hover:text-ink"
              >
                Forgot password?
              </button>
              <span className="text-muted">
                Invited? <span className="text-sub">Use the link in your invitation.</span>
              </span>
            </div>
          </form>
        ) : resetSent ? (
          <div className="rounded-[16px] border border-success/20 bg-success/[0.06] p-5">
            <ShieldCheck className="mb-3 h-6 w-6 text-success" />
            <p className="text-[13px] font-medium text-ink">Check your inbox.</p>
            <p className="mt-1.5 text-[12px] leading-5 text-sub">
              If an account exists for {email}, a recovery link is on its way. It expires in one hour.
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-4"
              onClick={() => {
                setScreen('signin')
                setResetSent(false)
              }}
            >
              Back to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={sendReset} className="space-y-4">
            <Field label="Email" htmlFor="reset-email">
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
            </Field>
            {error && (
              <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11.5px] text-danger">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" size="lg" className="flex-1" onClick={() => setScreen('signin')}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="lg" className="flex-1" loading={loading}>
                Send link
              </Button>
            </div>
          </form>
        )}

        <div className="mt-8 flex items-center gap-2 rounded-[12px] border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
          <KeyRound className="h-3.5 w-3.5 shrink-0 text-muted" />
          <p className="text-[10.5px] leading-4 text-muted">
            Two seats only. The owner claims this workspace on first sign-in, then invites the second member from
            Settings.
          </p>
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-[10px] text-muted">
          <ShieldCheck className="h-3 w-3" />
          <Link to="/login" className="transition-colors hover:text-sub">
            J&amp;J · Two minds. One workspace.
          </Link>
        </p>
      </motion.div>
    </AuthLayout>
  )
}
