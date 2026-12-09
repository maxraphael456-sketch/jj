import { Logo } from '@/components/ui/Logo'

/**
 * Rendered instead of the app when the two public Supabase values are missing.
 * There is no local fallback and no sample data: without a backend there is no
 * workspace to show, so the app says exactly that.
 */
export function ConfigRequired() {
  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-10">
      <div className="ambient" aria-hidden="true" />
      <div className="noise" aria-hidden="true" />
      <div className="relative w-full max-w-[520px] rounded-modal glass p-7">
        <Logo size={34} />
        <p className="mt-6 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Configuration required</p>
        <h1 className="mt-2 text-[24px] font-semibold leading-tight tracking-[-0.03em] text-ink">
          This build has no workspace backend.
        </h1>
        <p className="mt-2.5 text-[12.5px] leading-6 text-sub">
          J&amp;J stores everything in Supabase. Set the two public values below and rebuild. There is no offline mode and
          no sample workspace to fall back to.
        </p>
        <div className="mt-5 space-y-2">
          <div className="rounded-[11px] border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
            <p className="font-mono text-[11px] text-ink">VITE_SUPABASE_URL</p>
            <p className="mt-0.5 text-[10.5px] text-muted">https://&lt;project-ref&gt;.supabase.co</p>
          </div>
          <div className="rounded-[11px] border border-white/[0.07] bg-white/[0.025] px-3 py-2.5">
            <p className="font-mono text-[11px] text-ink">VITE_SUPABASE_ANON_KEY</p>
            <p className="mt-0.5 text-[10.5px] text-muted">The public anon key. RLS enforces access.</p>
          </div>
        </div>
        <p className="mt-5 text-[10.5px] leading-5 text-muted">
          Apply <span className="font-mono text-sub">supabase/migrations</span>, deploy the{' '}
          <span className="font-mono text-sub">github</span> edge function, then create the owner account on the sign-in
          screen.
        </p>
      </div>
    </div>
  )
}
