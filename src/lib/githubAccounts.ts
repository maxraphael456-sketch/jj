import type { GithubConnection, ID, Profile } from '@/types/models'

/**
 * GitHub is connected per member, not per workspace: each person authorises
 * their own account, and the workspace can read repositories from either of
 * them. These helpers turn the two members plus their connection rows into the
 * shape the GitHub screen renders, and merge the per-account repository lists
 * into one deduplicated list.
 */

export interface GithubAccountView {
  userId: ID
  displayName: string
  isViewer: boolean
  connected: boolean
  username: string | null
  avatarUrl: string | null
  connectedAt: string | null
  scopes: string[]
}

export interface AccountRepo {
  ownerId: ID
  username: string
  repo: {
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
}

export interface AccountRepoList {
  ownerId: ID
  username: string
  repos: AccountRepo['repo'][]
}

/** Members of the workspace, in viewer-first order, with their own connection. */
export function buildGithubAccounts(
  members: Profile[],
  connections: GithubConnection[],
  viewerId: ID | null,
): GithubAccountView[] {
  return members
    .map((member) => {
      const connection = connections.find((entry) => entry.userId === member.id) ?? null
      return {
        userId: member.id,
        displayName: member.displayName,
        isViewer: member.id === viewerId,
        connected: Boolean(connection),
        username: connection?.githubUsername ?? member.githubUsername ?? null,
        avatarUrl: connection?.avatarUrl ?? null,
        connectedAt: connection?.connectedAt ?? null,
        scopes: connection?.scopes ?? [],
      }
    })
    .sort((a, b) => Number(b.isViewer) - Number(a.isViewer))
}

export function connectedAccounts(accounts: GithubAccountView[]): GithubAccountView[] {
  return accounts.filter((account) => account.connected && account.username)
}

/**
 * Merge the per-account repository lists. A repository both accounts can reach
 * appears once, keeping the most recent push and the account that provided it.
 * Passing `ownerId` narrows the result to one account.
 */
export function combineAccountRepos(lists: AccountRepoList[], ownerId: ID | null = null): AccountRepo[] {
  const byName = new Map<string, AccountRepo>()
  for (const list of lists) {
    if (ownerId && list.ownerId !== ownerId) continue
    for (const repo of list.repos) {
      const existing = byName.get(repo.fullName)
      if (!existing || (repo.pushedAt ?? '') > (existing.repo.pushedAt ?? '')) {
        byName.set(repo.fullName, { ownerId: list.ownerId, username: list.username, repo })
      }
    }
  }
  return [...byName.values()].sort((a, b) =>
    (b.repo.pushedAt ?? '').localeCompare(a.repo.pushedAt ?? ''),
  )
}

/** Which account's token can read a given repository. */
export function ownerForRepo(lists: AccountRepoList[], fullName: string): ID | null {
  return lists.find((list) => list.repos.some((repo) => repo.fullName === fullName))?.ownerId ?? null
}
