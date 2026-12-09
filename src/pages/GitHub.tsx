import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  Code2,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Github,
  GitPullRequest,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Unlink,
  Unlock,
} from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Field'
import { Segmented } from '@/components/ui/Controls'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { Textarea } from '@/components/ui/Field'
import { Markdown } from '@/components/common/Markdown'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useActions } from '@/features/workspace/useActions'
import { useToast } from '@/components/ui/Toast'
import { cn, formatDate, relativeTime } from '@/lib/utils'
import { isGithubToken } from '@/lib/validation'
import {
  buildGithubAccounts,
  combineAccountRepos,
  connectedAccounts,
  ownerForRepo,
  type AccountRepoList,
} from '@/lib/githubAccounts'
import type { GithubRepoDetail, GithubRepoSummary } from '@/services/github'
import type { Profile, Repository } from '@/types/models'

type DetailTab = 'commits' | 'pulls' | 'issues' | 'code' | 'readme'

function Stat({ label, value, icon }: { label: string; value: string | number; icon?: React.ReactNode }) {
  return (
    <div className="rounded-[11px] border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.1em] text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-1 truncate text-[12px] font-medium text-sub">{value}</p>
    </div>
  )
}

export default function GitHubPage() {
  const { data, viewer, partner, profileById } = useWorkspace()
  const actions = useActions()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const connection = data?.connections.find((entry) => entry.userId === viewer?.id) ?? null
  const linked = data?.repositories ?? []

  // Each member connects their own account; the workspace reads both.
  const memberProfiles = useMemo(
    () =>
      (data?.members ?? [])
        .map((member) => profileById(member.userId))
        .filter((profile): profile is Profile => Boolean(profile)),
    [data?.members, profileById],
  )
  const accounts = useMemo(
    () => buildGithubAccounts(memberProfiles, data?.connections ?? [], viewer?.id ?? null),
    [memberProfiles, data?.connections, viewer?.id],
  )
  const activeAccounts = useMemo(() => connectedAccounts(accounts), [accounts])
  const [accountRepos, setAccountRepos] = useState<AccountRepoList[]>([])
  const [accountFilter, setAccountFilter] = useState<string | null>(null)
  const [reposLoading, setReposLoading] = useState(false)
  const [reposError, setReposError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [disconnectOpen, setDisconnectOpen] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [removing, setRemoving] = useState<Repository | null>(null)
  const [removingLoading, setRemovingLoading] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)
  const [oauthConfigured, setOauthConfigured] = useState(false)
  const [tokenOpen, setTokenOpen] = useState(false)
  const [tokenValue, setTokenValue] = useState('')
  const [tokenSaving, setTokenSaving] = useState(false)
  const [tokenError, setTokenError] = useState<string | null>(null)

  const selectedFullName = params.get('repo')
  const selectedLinked = useMemo(
    () => linked.find((repo) => repo.fullName === selectedFullName) ?? null,
    [linked, selectedFullName],
  )

  const [detail, setDetail] = useState<GithubRepoDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<DetailTab>('commits')

  const readError = useCallback((error: unknown) => (error instanceof Error ? error.message : 'GitHub request failed.'), [])

  const loadRepos = useCallback(async () => {
    if (!actions || activeAccounts.length === 0) return
    setReposLoading(true)
    setReposError(null)
    const results = await Promise.all(
      activeAccounts.map(async (account) => {
        try {
          const list = await actions.listGithubRepos(account.userId)
          return { ownerId: account.userId, username: account.username ?? account.displayName, repos: list }
        } catch (error) {
          return { ownerId: account.userId, username: account.username ?? account.displayName, repos: [], error: readError(error) }
        }
      }),
    )
    const loaded = results.filter((entry) => !('error' in entry))
    setAccountRepos(loaded.map(({ ownerId, username, repos }) => ({ ownerId, username, repos })))
    if (loaded.length === 0) {
      setReposError((results[0] as { error?: string }).error ?? 'GitHub request failed.')
    }
    setReposLoading(false)
  }, [actions, activeAccounts, readError])

  useEffect(() => {
    if (activeAccounts.length > 0 && accountRepos.length === 0 && !reposLoading) void loadRepos()
  }, [activeAccounts, accountRepos, reposLoading, loadRepos])

  const repos = useMemo(() => combineAccountRepos(accountRepos, accountFilter), [accountRepos, accountFilter])
  const reposLoaded = accountRepos.length > 0

  const loadDetail = useCallback(
    async (fullName: string) => {
      if (!actions) return
      setDetailLoading(true)
      setDetailError(null)
      try {
        const ownerId = ownerForRepo(accountRepos, fullName) ?? activeAccounts[0]?.userId
        const next = await actions.fetchGithubRepoDetail(fullName, ownerId)
        setDetail(next)
      } catch (error) {
        setDetail(null)
        setDetailError(readError(error))
      } finally {
        setDetailLoading(false)
      }
    },
    [actions, accountRepos, activeAccounts, readError],
  )

  useEffect(() => {
    if (!selectedFullName || activeAccounts.length === 0) {
      setDetail(null)
      return
    }
    void loadDetail(selectedFullName)
  }, [selectedFullName, activeAccounts, loadDetail])

  const selectRepo = (fullName: string) => {
    const copy = new URLSearchParams(params)
    copy.set('repo', fullName)
    setParams(copy, { replace: true })
    setDetail(null)
    setDetailTab('commits')
  }

  const filtered = useMemo(() => {
    if (!query.trim()) return repos
    const q = query.toLowerCase()
    return repos.filter(
      ({ repo }) =>
        repo.fullName.toLowerCase().includes(q) ||
        (repo.description ?? '').toLowerCase().includes(q) ||
        (repo.language ?? '').toLowerCase().includes(q),
    )
  }, [repos, query])

  useEffect(() => {
    let alive = true
    void actions
      ?.githubStatus()
      .then((status) => {
        if (alive) setOauthConfigured(status.oauthConfigured)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [actions])

  const saveToken = async () => {
    if (!actions) return
    setTokenError(null)
    setTokenSaving(true)
    try {
      const username = await actions.connectGithubToken(tokenValue)
      setTokenOpen(false)
      setTokenValue('')
      toast.success('GitHub connected', `@${username}`)
      setAccountRepos([])
      await loadRepos()
    } catch (error) {
      setTokenError(readError(error))
    } finally {
      setTokenSaving(false)
    }
  }

  const connect = async () => {
    if (!actions) return
    setConnecting(true)
    try {
      await actions.startGithubOAuth()
    } catch (error) {
      toast.error(readError(error))
      setConnecting(false)
    }
  }

  const add = async (repo: GithubRepoSummary) => {
    if (!actions) return
    setAdding(repo.fullName)
    try {
      await actions.addRepository(repo)
      toast.success('Repository linked', repo.fullName)
    } catch (error) {
      toast.error(readError(error))
    } finally {
      setAdding(null)
    }
  }

  const connectedNames = new Set(linked.map((repo) => repo.fullName))

  return (
    <div>
      <PageHeader
        eyebrow="GitHub"
        title="Real code, beside the work."
        description="Connect your GitHub account to see live repository data, commits, pull requests and issues. Nothing here is mocked."
        actions={
          activeAccounts.length > 0 ? (
            <>
              <Button
                variant="secondary"
                icon={<RefreshCw className={cn('h-3.5 w-3.5', reposLoading && 'animate-spin')} />}
                onClick={() => void loadRepos()}
                loading={reposLoading}
              >
                Refresh
              </Button>
              {connection && (
                <Button variant="ghost" icon={<Unlink className="h-3.5 w-3.5" />} onClick={() => setDisconnectOpen(true)}>
                  Disconnect
                </Button>
              )}
            </>
          ) : (
            <Button variant="primary" icon={<Github className="h-3.5 w-3.5" />} onClick={() => void connect()} loading={connecting}>
              Connect GitHub
            </Button>
          )
        }
      />

      {activeAccounts.length === 0 && (
        <div className="mb-5 overflow-hidden rounded-card glass">
          <div className="relative p-6">
            <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[rgba(var(--accent-rgb),0.13)] blur-[80px]" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] border border-white/[0.1] bg-white/[0.05]">
                  <Github className="h-5 w-5 text-ink" />
                </span>
                <div>
                  <p className="text-[14px] font-semibold text-ink">Connect your GitHub account</p>
                  <p className="mt-1 max-w-[520px] text-[11.5px] leading-5 text-sub">
                    {oauthConfigured
                      ? 'Authorise read access to your repositories. The token is stored server-side in a table only the edge function can read — it never reaches this browser.'
                      : 'This deployment has no GitHub OAuth app, so connect with a personal access token instead. It is verified against GitHub and stored server-side, never in this browser.'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                    <span className="flex items-center gap-1"><Lock className="h-2.5 w-2.5" /> Server-side tokens</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-2.5 w-2.5" /> Read-only scopes</span>
                    <span className="flex items-center gap-1"><Unlock className="h-2.5 w-2.5" /> Revoke anytime</span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:w-[196px]">
                {oauthConfigured && (
                  <Button variant="primary" icon={<Github className="h-3.5 w-3.5" />} onClick={() => void connect()} loading={connecting}>
                    Connect GitHub
                  </Button>
                )}
                <Button
                  variant={oauthConfigured ? 'secondary' : 'primary'}
                  icon={<KeyRound className="h-3.5 w-3.5" />}
                  onClick={() => setTokenOpen(true)}
                >
                  Use a token
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {data && (
        <div className="mb-5 grid gap-3 lg:grid-cols-[1.55fr_1fr]">
          <div className="overflow-hidden rounded-card glass">
            <div className="flex items-center justify-between border-b border-white/[0.055] px-4 py-2.5">
              <p className="text-[10px] uppercase tracking-[0.1em] text-muted">GitHub accounts</p>
              <p className="text-[9.5px] text-muted">
                {activeAccounts.length} of {accounts.length} connected
              </p>
            </div>
            <div className="divide-y divide-white/[0.045]">
              {accounts.map((account) => {
                const profile = profileById(account.userId)
                return (
                  <div key={account.userId} className="flex items-center gap-3 px-4 py-3">
                    <Avatar src={account.avatarUrl} name={account.username ?? account.displayName} size={34} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[11.5px] font-medium text-ink">
                        {profile?.displayName ?? account.displayName}
                        {account.isViewer && <span className="text-[9.5px] font-normal text-muted">(you)</span>}
                      </p>
                      <p className="mt-0.5 truncate text-[9.5px] text-muted">
                        {account.connected
                          ? `@${account.username} · connected ${account.connectedAt ? relativeTime(account.connectedAt) : 'just now'}`
                          : account.isViewer
                            ? 'Your account is not connected yet.'
                            : 'Has not connected a GitHub account yet.'}
                      </p>
                    </div>
                    {account.connected ? (
                      <Badge tone="success" dot>Connected</Badge>
                    ) : account.isViewer ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        {oauthConfigured && (
                          <Button size="sm" variant="secondary" onClick={() => void connect()} loading={connecting}>
                            Connect
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" icon={<KeyRound className="h-3 w-3" />} onClick={() => setTokenOpen(true)}>
                          Token
                        </Button>
                      </div>
                    ) : (
                      <Badge tone="muted">Not connected</Badge>
                    )}
                  </div>
                )
              })}
            </div>
            {activeAccounts.length > 0 && (
              <p className="border-t border-white/[0.055] px-4 py-2 text-[9.5px] leading-4 text-muted">
                Each account is read with its own token. Repositories from both appear below.
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 rounded-card glass px-4 py-3">
            <div className="flex-1">
              <p className="text-[10px] uppercase tracking-[0.1em] text-muted">Linked repositories</p>
              <p className="mt-1 text-[18px] font-semibold leading-none text-ink">{linked.length}</p>
            </div>
            <div className="flex -space-x-2">
              {[viewer, partner].filter(Boolean).map((profile) => (
                <Avatar key={profile!.id} profile={profile} size={26} ring />
              ))}
            </div>
          </div>
        </div>
      )}

      {activeAccounts.length > 0 && selectedFullName && (
        <section className="mb-5 overflow-hidden rounded-card glass">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.065] px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Github className="h-4 w-4 text-muted" />
                <h2 className="truncate font-mono text-[14px] font-medium text-ink">{selectedFullName}</h2>
                {selectedLinked && <Badge tone="accent">Linked</Badge>}
              </div>
              <p className="mt-1 max-w-[640px] text-[11px] leading-5 text-sub">
                {detail?.repo.description ?? (detailLoading ? 'Loading repository details…' : 'Live data from the GitHub REST API.')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <IconButton label="Refresh repository" onClick={() => void loadDetail(selectedFullName)}>
                <RefreshCw className={cn('h-4 w-4', detailLoading && 'animate-spin')} />
              </IconButton>
              <Button
                size="sm"
                variant="secondary"
                icon={<ArrowUpRight className="h-3 w-3" />}
                onClick={() => window.open(`https://github.com/${selectedFullName}`, '_blank', 'noreferrer')}
              >
                Open on GitHub
              </Button>
            </div>
          </div>

          {detailError && (
            <div className="m-4 flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3.5 py-3 text-[11.5px] leading-5 text-danger">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {detailError}
            </div>
          )}

          {detailLoading && !detail && (
            <div className="flex items-center justify-center gap-2 py-16 text-[11.5px] text-sub">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" /> Reading repository from GitHub…
            </div>
          )}

          {detail && (
            <>
              <div className="grid gap-2 px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Default branch" value={detail.repo.defaultBranch} icon={<GitBranch className="h-2.5 w-2.5" />} />
                <Stat label="Language" value={detail.repo.language ?? '—'} icon={<Code2 className="h-2.5 w-2.5" />} />
                <Stat label="Stars" value={detail.repo.stargazersCount.toLocaleString()} icon={<Star className="h-2.5 w-2.5" />} />
                <Stat label="Open issues" value={detail.repo.openIssuesCount} icon={<CircleDot className="h-2.5 w-2.5" />} />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto border-y border-white/[0.06] px-3 no-scrollbar">
                {([
                  { value: 'commits', label: 'Commits', count: detail.commits.length },
                  { value: 'pulls', label: 'Pull requests', count: detail.pulls.length },
                  { value: 'issues', label: 'Issues', count: detail.issues.length },
                  { value: 'code', label: 'Files', count: detail.tree.length },
                  { value: 'readme', label: 'README', count: undefined },
                ] as { value: DetailTab; label: string; count?: number }[]).map((tab) => (
                  <button
                    key={tab.value}
                    onClick={() => setDetailTab(tab.value)}
                    className={cn(
                      'relative flex shrink-0 items-center gap-1.5 px-2.5 py-2.5 text-[10.5px] font-medium transition-colors',
                      detailTab === tab.value ? 'text-ink' : 'text-muted hover:text-sub',
                    )}
                  >
                    {tab.label}
                    {tab.count !== undefined && <span className="text-[9px] text-muted">{tab.count}</span>}
                    {detailTab === tab.value && (
                      <motion.span layoutId="github-tab" className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-[var(--accent)]" />
                    )}
                  </button>
                ))}
              </div>

              <div className="max-h-[460px] overflow-y-auto scroll-thin">
                {detailTab === 'commits' && (
                  <div className="divide-y divide-white/[0.045]">
                    {detail.commits.length === 0 && <p className="px-5 py-10 text-center text-[11px] text-muted">No commits on the default branch yet.</p>}
                    {detail.commits.map((commit) => (
                      <a key={commit.sha} href={commit.htmlUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.025]">
                        <Avatar src={commit.avatarUrl} name={commit.authorName} size={24} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] text-sub">{commit.message.split('\n')[0]}</p>
                          <p className="mt-0.5 truncate text-[9.5px] text-muted">
                            {commit.authorLogin ? `@${commit.authorLogin}` : commit.authorName} · {commit.date ? relativeTime(commit.date) : 'unknown date'}
                          </p>
                        </div>
                        <span className="rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] text-muted">{commit.sha.slice(0, 7)}</span>
                      </a>
                    ))}
                  </div>
                )}

                {detailTab === 'pulls' && (
                  <div className="divide-y divide-white/[0.045]">
                    {detail.pulls.length === 0 && <p className="px-5 py-10 text-center text-[11px] text-muted">No open pull requests.</p>}
                    {detail.pulls.map((pull) => (
                      <a key={pull.id} href={pull.htmlUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.025]">
                        <GitPullRequest className={cn('h-4 w-4 shrink-0', pull.draft ? 'text-muted' : 'text-success')} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] text-sub">#{pull.number} {pull.title}</p>
                          <p className="mt-0.5 text-[9.5px] text-muted">{pull.user} · opened {relativeTime(pull.createdAt)}{pull.draft ? ' · draft' : ''}</p>
                        </div>
                        <ArrowUpRight className="h-3 w-3 text-muted" />
                      </a>
                    ))}
                  </div>
                )}

                {detailTab === 'issues' && (
                  <div className="divide-y divide-white/[0.045]">
                    {detail.issues.length === 0 && <p className="px-5 py-10 text-center text-[11px] text-muted">No open issues.</p>}
                    {detail.issues.map((issue) => (
                      <a key={issue.id} href={issue.htmlUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.025]">
                        <CircleDot className="h-4 w-4 shrink-0 text-warning" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] text-sub">#{issue.number} {issue.title}</p>
                          <p className="mt-0.5 text-[9.5px] text-muted">{issue.user} · {relativeTime(issue.createdAt)} · {issue.comments} comments</p>
                        </div>
                        <div className="hidden gap-1 sm:flex">
                          {issue.labels.slice(0, 2).map((label) => (
                            <span key={label.name} className="rounded-full px-1.5 py-0.5 text-[8.5px]" style={{ background: `#${label.color}25`, color: `#${label.color}` }}>
                              {label.name}
                            </span>
                          ))}
                        </div>
                      </a>
                    ))}
                  </div>
                )}

                {detailTab === 'code' && (
                  <div className="divide-y divide-white/[0.045]">
                    {detail.tree.length === 0 && <p className="px-5 py-10 text-center text-[11px] text-muted">The repository tree is empty.</p>}
                    {detail.tree.slice(0, 200).map((entry) => (
                      <div key={entry.path} className="flex items-center gap-2.5 px-4 py-2">
                        {entry.type === 'tree' ? <GitBranch className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" /> : <Code2 className="h-3.5 w-3.5 shrink-0 text-muted" />}
                        <span className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-sub">{entry.path}</span>
                        {entry.size > 0 && <span className="text-[9px] text-muted">{entry.size} B</span>}
                      </div>
                    ))}
                  </div>
                )}

                {detailTab === 'readme' && (
                  <div className="p-5">
                    {detail.readme ? (
                      <article className="max-w-[820px]">
                        <p className="mb-3 font-mono text-[10px] text-muted">{detail.readme.name}</p>
                        <Markdown source={detail.readme.content} />
                      </article>
                    ) : (
                      <p className="py-8 text-center text-[11px] text-muted">This repository has no README on the default branch.</p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {!detailLoading && !detail && !detailError && (
            <p className="px-5 py-10 text-center text-[11px] text-muted">Select the repository again to retry.</p>
          )}
        </section>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-[13px] font-semibold text-ink">Repositories</h2>
              <p className="mt-0.5 text-[10.5px] text-muted">
                {activeAccounts.length > 0
                  ? `Read live from ${activeAccounts.map((account) => `@${account.username}`).join(' and ')}.`
                  : 'Available after a GitHub account is connected.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {activeAccounts.length > 1 && (
                <Segmented
                  value={accountFilter ?? 'all'}
                  onChange={(value) => setAccountFilter(value === 'all' ? null : value)}
                  size="sm"
                  layoutId="github-account-filter"
                  options={[
                    { value: 'all', label: 'All accounts' },
                    ...activeAccounts.map((account) => ({
                      value: account.userId,
                      label: `@${account.username}`,
                    })),
                  ]}
                />
              )}
              {reposLoaded && <span className="text-[10px] text-muted">{repos.length} repos</span>}
            </div>
          </div>

          {reposLoaded ? (
            <div className="rounded-card glass">
              <div className="border-b border-white/[0.055] p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                  <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter repositories" className="h-8 pl-8 text-[11.5px]" />
                </div>
              </div>
              {reposLoading && !reposLoaded ? (
                <div className="space-y-2 p-3">
                  {[0, 1, 2, 3].map((index) => <div key={index} className="skeleton h-14 w-full" />)}
                </div>
              ) : reposError ? (
                <div className="p-4">
                  <div className="flex items-start gap-2 rounded-[10px] border border-danger/25 bg-danger/[0.07] px-3 py-2.5 text-[11px] leading-5 text-danger">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {reposError}
                  </div>
                  <Button size="sm" variant="secondary" className="mt-3" onClick={() => void loadRepos()} icon={<RefreshCw className="h-3 w-3" />}>
                    Try again
                  </Button>
                </div>
              ) : filtered.length === 0 ? (
                <p className="px-5 py-10 text-center text-[11px] text-muted">
                  {repos.length > 0 ? 'No repositories match that filter.' : 'No repositories are visible to these accounts.'}
                </p>
              ) : (
                <div className="max-h-[520px] divide-y divide-white/[0.045] overflow-y-auto scroll-thin">
                  {filtered.map(({ repo, username }) => {
                    const isLinked = connectedNames.has(repo.fullName)
                    return (
                      <div key={repo.id} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-white/[0.022]">
                        <Github className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-mono text-[11px] text-sub">{repo.fullName}</span>
                            {repo.private && <Lock className="h-2.5 w-2.5 shrink-0 text-muted" />}
                          </div>
                          <p className="mt-0.5 truncate text-[9.5px] text-muted">
                            {activeAccounts.length > 1 && !accountFilter ? `@${username} · ` : ''}
                            {repo.language ?? 'Unknown language'} · updated {repo.pushedAt ? relativeTime(repo.pushedAt) : '—'}
                          </p>
                        </div>
                        {isLinked ? (
                          <span className="flex items-center gap-1 text-[9.5px] text-success"><CheckCircle2 className="h-3 w-3" /> Linked</span>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Plus className="h-3 w-3" />}
                            loading={adding === repo.fullName}
                            onClick={() => void add(repo)}
                          >
                            Link
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-card border border-dashed border-white/[0.1] p-8 text-center">
              <Github className="mx-auto h-6 w-6 text-muted" />
              <p className="mt-3 text-[12px] font-medium text-ink">Nothing to list yet.</p>
              <p className="mx-auto mt-1 max-w-[330px] text-[10.5px] leading-5 text-muted">
                Connect your GitHub account to browse the repositories you can access.
              </p>
            </div>
          )}
        </section>

        <section>
          <div className="mb-3">
            <h2 className="text-[13px] font-semibold text-ink">Linked in J&J</h2>
            <p className="mt-0.5 text-[10.5px] text-muted">Repositories pinned to this workspace and its projects.</p>
          </div>
          <div className="rounded-card glass">
            {linked.length === 0 ? (
              <EmptyState
                icon={<Link2 className="h-5 w-5" />}
                title="No repositories linked."
                description="Link a repository to pin it here and attach it to a project."
                compact
                className="border-0 bg-transparent"
              />
            ) : (
              <div className="divide-y divide-white/[0.045]">
                {linked.map((repo) => {
                  const project = data?.projects.find((entry) => entry.repoFullName === repo.fullName)
                  return (
                    <div key={repo.id} className="group px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <button onClick={() => selectRepo(repo.fullName)} className="min-w-0 flex-1 text-left">
                          <p className="truncate font-mono text-[11.5px] text-ink group-hover:text-[var(--accent)]">{repo.fullName}</p>
                          <p className="mt-0.5 line-clamp-1 text-[9.5px] text-muted">{repo.description ?? 'No description'}</p>
                          <div className="mt-1.5 flex items-center gap-2 text-[9px] text-muted">
                            <span className="flex items-center gap-1"><Star className="h-2.5 w-2.5" /> {repo.stars}</span>
                            <span className="flex items-center gap-1"><CircleDot className="h-2.5 w-2.5" /> {repo.openIssues}</span>
                            <span>{repo.language ?? '—'}</span>
                            {project && <span className="text-sub">· {project.name}</span>}
                          </div>
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            onClick={() => selectRepo(repo.fullName)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-white/[0.06] hover:text-ink"
                            aria-label="View live repository"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setRemoving(repo)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-0 hover:bg-danger/15 hover:text-danger group-hover:opacity-100"
                            aria-label="Unlink repository"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="mt-3 rounded-card glass p-4">
            <h3 className="text-[11px] font-semibold text-ink">How the integration works</h3>
            <ul className="mt-2 space-y-2 text-[10px] leading-4 text-muted">
              <li className="flex gap-2"><GitCommitHorizontal className="mt-0.5 h-3 w-3 shrink-0" /> Facts come from the GitHub REST API at request time. J&J never fabricates commits or statistics.</li>
              <li className="flex gap-2"><Lock className="mt-0.5 h-3 w-3 shrink-0" /> OAuth tokens live in a service-role-only table. The browser only receives repository facts.</li>
              <li className="flex gap-2"><ExternalLink className="mt-0.5 h-3 w-3 shrink-0" /> Every entry links straight back to GitHub for the full context.</li>
            </ul>
          </div>
        </section>
      </div>

      <Modal
        open={tokenOpen}
        onClose={() => {
          setTokenOpen(false)
          setTokenError(null)
        }}
        title="Connect with a personal access token"
        description="Create a fine-grained token with read access to the repositories you want to share. It is checked against GitHub, then stored server-side."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTokenOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={tokenSaving} disabled={!isGithubToken(tokenValue)} onClick={() => void saveToken()}>
              Connect
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Textarea
            value={tokenValue}
            onChange={(event) => setTokenValue(event.target.value)}
            placeholder="ghp_… or github_pat_…"
            rows={3}
            className="font-mono text-[11.5px]"
          />
          {tokenError && (
            <div className="flex items-start gap-2 rounded-[11px] border border-danger/25 bg-danger/[0.08] px-3 py-2.5 text-[11px] leading-5 text-danger">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {tokenError}
            </div>
          )}
          <div className="rounded-[11px] border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 text-[10.5px] leading-5 text-muted">
            <p className="font-medium text-sub">Where to create one</p>
            <p className="mt-1">
              github.com/settings/personal-access-tokens → Fine-grained tokens → Generate new token. Grant
              <span className="text-sub"> Repository access: read-only</span> for Contents and Metadata.
            </p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        title="Disconnect GitHub?"
        description="Your token is revoked and removed from the server. Linked repository metadata stays until you unlink each repository."
        confirmLabel="Disconnect"
        loading={disconnecting}
        onConfirm={async () => {
          if (!actions) return
          setDisconnecting(true)
          try {
            await actions.disconnectGithub()
            setAccountRepos([])
            setDetail(null)
            setDisconnectOpen(false)
            toast.success('GitHub disconnected')
            if (params.get('repo')) {
              const copy = new URLSearchParams(params)
              copy.delete('repo')
              setParams(copy, { replace: true })
            }
          } catch (error) {
            toast.error(readError(error))
          } finally {
            setDisconnecting(false)
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={removing ? `Unlink ${removing.fullName}?` : 'Unlink repository?'}
        description="The repository is removed from this workspace. Projects that point to it keep the name but lose the live panel."
        confirmLabel="Unlink repository"
        loading={removingLoading}
        onConfirm={async () => {
          if (!actions || !removing) return
          setRemovingLoading(true)
          try {
            await actions.removeRepository(removing)
            if (params.get('repo') === removing.fullName) {
              const copy = new URLSearchParams(params)
              copy.delete('repo')
              setParams(copy, { replace: true })
            }
            toast.success('Repository unlinked')
            setRemoving(null)
          } catch (error) {
            toast.error(readError(error))
          } finally {
            setRemovingLoading(false)
          }
        }}
      />
    </div>
  )
}
