import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, LogOut, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Logo } from '@/components/ui/Logo'
import { useAuth } from '@/features/auth/AuthProvider'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { adapter } from '@/data'
import { workspaceNameProblem } from '@/lib/validation'

/**
 * Shown once, on a deployment where no workspace exists yet. The signed-in
 * account becomes the owner; the second seat is then filled by invitation.
 */
export default function SetupPage() {
  const { user, signOut } = useAuth()
  const { refresh } = useWorkspace()
  const [name, setName] = useState('J&J Studio')
  const [tagline, setTagline] = useState('Two minds. One workspace.')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const issue = workspaceNameProblem(name)
    if (issue) {
      setError(issue)
      return
    }
    setLoading(true)
    try {
      await adapter.claimWorkspace(name.trim(), tagline.trim())
      await refresh(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the workspace.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-10">
      <div className="ambient" aria-hidden="true" />
      <div className="noise" aria-hidden="true" />
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[480px]"
      >
        <div className="mb-7 flex items-center justify-between">
          <Logo size={34} />
          <button
            onClick={() => void signOut()}
            className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[10.5px] text-muted transition-colors hover:text-ink"
          >
            <LogOut className="h-3 w-3" />
            {user?.email ?? 'Sign out'}
          </button>
        </div>

        <div className="rounded-modal glass p-7">
          <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-[14px] border border-[rgba(var(--accent-rgb),0.28)] bg-[rgba(var(--accent-rgb),0.12)]">
            <ShieldCheck className="h-5 w-5 text-[var(--accent)]" />
          </div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">First run</p>
          <h1 className="mt-2 text-[25px] font-semibold leading-tight tracking-[-0.03em] text-ink">
            Claim this workspace.
          </h1>
          <p className="mt-2.5 text-[12.5px] leading-6 text-sub">
            This account is the first one here, so it becomes the owner. Name the workspace now — you can rename it
            later. The second seat is filled by invitation from Settings, and the database refuses a third member.
          </p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label="Workspace name" htmlFor="setup-name">
              <Input
                id="setup-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={60}
                autoFocus
                placeholder="J&J Studio"
              />
            </Field>
            <Field label="Tagline" htmlFor="setup-tagline" hint="One line, shown on the workspace home.">
              <Input
                id="setup-tagline"
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                maxLength={120}
                placeholder="Two minds. One workspace."
              />
            </Field>

            {error && (
              <div className="rounded-[12px] border border-danger/25 bg-danger/[0.07] px-3 py-2.5 text-[11.5px] leading-5 text-danger">
                {error}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={loading}
              disabled={name.trim().length < 2}
              icon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Create the workspace
            </Button>
          </form>
        </div>

        <p className="mt-5 text-center text-[10.5px] leading-5 text-muted">
          Nothing is pre-filled with sample data. Everything in the workspace is written by its two members.
        </p>
      </motion.div>
    </div>
  )
}
