import { describe, expect, it } from 'vitest'
import {
  buildGithubAccounts,
  combineAccountRepos,
  connectedAccounts,
  ownerForRepo,
  type AccountRepoList,
} from '@/lib/githubAccounts'
import type { GithubConnection, Profile } from '@/types/models'

function profile(id: string, displayName: string, githubUsername: string | null = null): Profile {
  return { id, displayName, githubUsername } as unknown as Profile
}

function connection(userId: string, githubUsername: string, connectedAt = '2026-12-01T10:00:00.000Z'): GithubConnection {
  return {
    id: `gh_${userId}`,
    workspaceId: 'ws_1',
    userId,
    githubUsername,
    avatarUrl: null,
    scopes: ['repo'],
    connectedAt,
  } as GithubConnection
}

function repo(fullName: string, pushedAt: string | null, id = Math.abs(fullName.length * 7)) {
  return {
    id,
    fullName,
    name: fullName.split('/')[1],
    description: null,
    private: false,
    defaultBranch: 'main',
    htmlUrl: `https://github.com/${fullName}`,
    language: 'TypeScript',
    stargazersCount: 0,
    openIssuesCount: 0,
    updatedAt: pushedAt ?? '2026-01-01T00:00:00.000Z',
    pushedAt,
  }
}

describe('buildGithubAccounts', () => {
  it('lists the viewer first and marks each member as connected or not', () => {
    const accounts = buildGithubAccounts(
      [profile('u1', 'Jules'), profile('u2', 'Rae')],
      [connection('u2', 'rae-codes')],
      'u1',
    )
    expect(accounts.map((account) => account.userId)).toEqual(['u1', 'u2'])
    expect(accounts[0]).toMatchObject({ isViewer: true, connected: false, username: null })
    expect(accounts[1]).toMatchObject({ isViewer: false, connected: true, username: 'rae-codes' })
  })

  it('prefers the connection username and falls back to the profile handle', () => {
    const [viewerAccount, partnerAccount] = buildGithubAccounts(
      [profile('u1', 'Jules', 'jules-legacy'), profile('u2', 'Rae')],
      [connection('u1', 'jules-codes')],
      'u1',
    )
    expect(viewerAccount.username).toBe('jules-codes')
    expect(partnerAccount.username).toBeNull()
  })
})

describe('connectedAccounts', () => {
  it('keeps only members with a stored connection', () => {
    const accounts = buildGithubAccounts(
      [profile('u1', 'Jules'), profile('u2', 'Rae')],
      [connection('u1', 'jules-codes'), connection('u2', 'rae-codes')],
      'u1',
    )
    expect(connectedAccounts(accounts)).toHaveLength(2)
    expect(connectedAccounts(accounts.slice(0, 1))).toHaveLength(1)
  })
})

describe('combineAccountRepos', () => {
  const lists: AccountRepoList[] = [
    { ownerId: 'u1', username: 'jules-codes', repos: [repo('jules/alpha', '2026-12-02T00:00:00.000Z'), repo('shared/tool', '2026-11-01T00:00:00.000Z', 1)] },
    { ownerId: 'u2', username: 'rae-codes', repos: [repo('rae/beta', '2026-12-03T00:00:00.000Z'), repo('shared/tool', '2026-12-05T00:00:00.000Z', 1)] },
  ]

  it('merges both accounts into one list ordered by the last push', () => {
    const merged = combineAccountRepos(lists)
    expect(merged.map((entry) => entry.repo.fullName)).toEqual(['shared/tool', 'rae/beta', 'jules/alpha'])
  })

  it('shows a repository both accounts can reach once, credited to the freshest one', () => {
    const merged = combineAccountRepos(lists)
    const shared = merged.find((entry) => entry.repo.fullName === 'shared/tool')
    expect(merged.filter((entry) => entry.repo.fullName === 'shared/tool')).toHaveLength(1)
    expect(shared?.username).toBe('rae-codes')
    expect(shared?.ownerId).toBe('u2')
  })

  it('narrows to one account when asked', () => {
    const mine = combineAccountRepos(lists, 'u1')
    expect(mine.map((entry) => entry.repo.fullName).sort()).toEqual(['jules/alpha', 'shared/tool'])
    expect(mine.every((entry) => entry.ownerId === 'u1')).toBe(true)
  })

  it('returns nothing when no account is connected', () => {
    expect(combineAccountRepos([])).toEqual([])
  })
})

describe('ownerForRepo', () => {
  const lists: AccountRepoList[] = [
    { ownerId: 'u1', username: 'jules-codes', repos: [repo('jules/alpha', null)] },
    { ownerId: 'u2', username: 'rae-codes', repos: [repo('rae/beta', null)] },
  ]

  it('finds the account whose token can read the repository', () => {
    expect(ownerForRepo(lists, 'rae/beta')).toBe('u2')
    expect(ownerForRepo(lists, 'jules/alpha')).toBe('u1')
  })

  it('returns null for a repository outside both accounts', () => {
    expect(ownerForRepo(lists, 'nobody/none')).toBeNull()
  })
})
