import { adapter } from '@/data'
import type { Repository } from '@/types/models'
import { uid } from '@/lib/utils'
import type { ActionContext } from './common'
import { logActivity, notifyPartner } from './common'

export interface GithubRepoSummary {
  id: number
  fullName: string
  name: string
  description: string | null
  private: boolean
  defaultBranch: string
  htmlUrl: string
  language: string | null
  stargazersCount: number
  openIssuesCount: number
  updatedAt: string
  pushedAt: string | null
}

export interface GithubCommit {
  sha: string
  message: string
  authorName: string
  authorLogin: string | null
  avatarUrl: string | null
  date: string | null
  htmlUrl: string
}

export interface GithubTreeEntry {
  path: string
  type: 'blob' | 'tree'
  size: number
}

export interface GithubPull {
  id: number
  number: number
  title: string
  state: string
  draft: boolean
  user: string
  avatarUrl: string | null
  createdAt: string
  htmlUrl: string
}

export interface GithubIssue {
  id: number
  number: number
  title: string
  state: string
  user: string
  createdAt: string
  htmlUrl: string
  labels: { name: string; color: string }[]
  comments: number
}

export interface GithubContributor {
  login: string
  avatarUrl: string | null
  contributions: number
  htmlUrl: string
}

export interface GithubRepoDetail {
  repo: GithubRepoSummary
  branches: string[]
  readme: { name: string; content: string } | null
  tree: GithubTreeEntry[]
  commits: GithubCommit[]
  pulls: GithubPull[]
  issues: GithubIssue[]
  contributors: GithubContributor[]
}

export interface GithubStatus {
  oauthConfigured: boolean
  connected: boolean
  username: string | null
  userId?: string
}

const OAUTH_STATE_KEY = 'jj.github.oauth.state'

export async function githubStatus(): Promise<GithubStatus> {
  return adapter.invokeGithub<GithubStatus>('status')
}

/**
 * Fallback for deployments without a GitHub OAuth app: the member pastes a
 * personal access token, the edge function verifies it against /user and stores
 * it server-side in `github_tokens`, which no browser role can read.
 */
export async function connectGithubToken(ctx: ActionContext, token: string): Promise<string> {
  const result = await adapter.invokeGithub<{ username: string }>('token-connect', { token: token.trim() })
  await ctx.refresh(true)
  return result.username
}

export async function startGithubOAuth(): Promise<void> {
  const redirectUri = `${window.location.origin}/github/callback`
  const result = await adapter.invokeGithub<{ url: string; state?: string }>('oauth-url', { redirectUri })
  if (!result?.url) throw new Error('GitHub did not return an authorization URL.')
  try {
    if (result.state) sessionStorage.setItem(OAUTH_STATE_KEY, result.state)
  } catch {
    /* state is also present in the callback URL */
  }
  window.location.assign(result.url)
}

export async function completeGithubOAuth(code: string, state?: string): Promise<void> {
  const redirectUri = `${window.location.origin}/github/callback`
  let resolvedState = state
  if (!resolvedState) {
    try {
      resolvedState = sessionStorage.getItem(OAUTH_STATE_KEY) ?? undefined
    } catch {
      resolvedState = undefined
    }
  }
  if (!resolvedState) {
    throw new Error('The GitHub authorization state is missing. Start the connection again.')
  }
  await adapter.invokeGithub('oauth-exchange', { code, redirectUri, state: resolvedState })
  try {
    sessionStorage.removeItem(OAUTH_STATE_KEY)
  } catch {
    /* noop */
  }
}

/**
 * Each member connects their own account, so the repository list is read per
 * account. Omitting `ownerId` reads the caller's own token; passing the other
 * member's id reads theirs, which the edge function allows only inside the
 * same workspace.
 */
export async function listGithubRepos(ownerId?: string): Promise<GithubRepoSummary[]> {
  const result = await adapter.invokeGithub<{ repos: GithubRepoSummary[]; username?: string }>('repos', {
    ownerId: ownerId ?? null,
  })
  return result.repos ?? []
}

export async function fetchGithubRepoDetail(fullName: string, ownerId?: string): Promise<GithubRepoDetail> {
  return adapter.invokeGithub<GithubRepoDetail>('repo-detail', { fullName, ownerId: ownerId ?? null })
}

export async function disconnectGithub(ctx: ActionContext, connectionId: string | null) {
  await adapter.invokeGithub('disconnect')
  if (connectionId) await adapter.remove('connections', connectionId)
  await ctx.refresh(true)
}

export async function addRepository(ctx: ActionContext, repo: GithubRepoSummary, existing: Repository[]) {
  if (existing.some((r) => r.fullName === repo.fullName)) {
    throw new Error('That repository is already in your workspace.')
  }
  const row = (await adapter.insert('repositories', {
    id: uid('repo'),
    workspaceId: ctx.workspaceId,
    fullName: repo.fullName,
    name: repo.name,
    description: repo.description,
    visibility: repo.private ? 'private' : 'public',
    defaultBranch: repo.defaultBranch,
    htmlUrl: repo.htmlUrl,
    language: repo.language,
    stars: repo.stargazersCount,
    openIssues: repo.openIssuesCount,
    addedBy: ctx.userId,
    createdAt: new Date().toISOString(),
  })) as unknown as Repository
  await logActivity(ctx, {
    type: 'github',
    entityType: 'repository',
    entityId: row.id,
    summary: `connected ${repo.fullName}`,
    metadata: { visibility: row.visibility },
  })
  await notifyPartner(ctx, {
    type: 'github',
    title: 'Repository connected',
    body: repo.fullName,
    entityType: 'repository',
    entityId: row.id,
  })
  await ctx.refresh(true)
  return row
}

export async function removeRepository(ctx: ActionContext, repo: Repository) {
  await adapter.remove('repositories', repo.id)
  await ctx.refresh(true)
}
