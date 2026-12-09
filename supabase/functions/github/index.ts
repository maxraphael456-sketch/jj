// ============================================================================
// J&J · GitHub edge function
//
// Actions:
//   status         -> whether OAuth is configured and an account is connected
//   oauth-url      -> returns the GitHub authorization URL + signed state
//   oauth-exchange -> exchanges the code, stores the token server-side
//   token-connect  -> stores a personal access token supplied by the member
//   repos          -> lists repositories visible to the connected token
//   repo-detail    -> live metadata, README, tree, commits, PRs, issues
//   disconnect     -> revokes and deletes the stored token
//
// OAuth needs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET. Without them the app
// falls back to `token-connect`, so the integration works on a deployment that
// has no OAuth app. Either way the token lives only in github_tokens.
//
// Secrets required:
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
//   GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET,
//   GITHUB_STATE_SECRET (optional, falls back to the client secret),
//   APP_URL (optional, used for CORS and the canonical callback URL),
//   GITHUB_REDIRECT_URL (optional, overrides APP_URL/github/callback)
//
// Deploy with: supabase functions deploy github --no-verify-jwt=false
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CLIENT_ID = Deno.env.get('GITHUB_CLIENT_ID') ?? ''
const CLIENT_SECRET = Deno.env.get('GITHUB_CLIENT_SECRET') ?? ''
const STATE_SECRET = Deno.env.get('GITHUB_STATE_SECRET') ?? CLIENT_SECRET
const OAUTH_CONFIGURED = Boolean(CLIENT_ID && CLIENT_SECRET)
const APP_URL = Deno.env.get('APP_URL') ?? ''
const REDIRECT_OVERRIDE = Deno.env.get('GITHUB_REDIRECT_URL') ?? ''

const GITHUB_API = 'https://api.github.com'
const SCOPES = 'read:user repo'

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': APP_URL || '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'origin',
  }
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
  })
}

function fail(message: string, status = 400) {
  return json({ error: message }, status)
}

function base64UrlEncode(value: string) {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlDecode(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  return atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
}

async function sign(value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(STATE_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value))
  return base64UrlEncode(String.fromCharCode(...new Uint8Array(signature)))
}

async function createState(userId: string) {
  const payload = base64UrlEncode(
    JSON.stringify({ uid: userId, exp: Date.now() + 10 * 60 * 1000, nonce: crypto.randomUUID() }),
  )
  return `${payload}.${await sign(payload)}`
}

async function verifyState(state: string, userId: string) {
  const [payload, signature] = state.split('.')
  if (!payload || !signature) return false
  if ((await sign(payload)) !== signature) return false
  try {
    const parsed = JSON.parse(base64UrlDecode(payload)) as { uid?: string; exp?: number }
    return parsed.uid === userId && typeof parsed.exp === 'number' && parsed.exp > Date.now()
  } catch {
    return false
  }
}

function redirectUriFrom(payload: Record<string, unknown>) {
  if (REDIRECT_OVERRIDE) return REDIRECT_OVERRIDE
  const requested = typeof payload.redirectUri === 'string' ? payload.redirectUri : ''
  if (APP_URL) return `${APP_URL.replace(/\/$/, '')}/github/callback`
  if (requested && /^https?:\/\//.test(requested)) return requested
  throw new Error('A redirect URI is required. Set APP_URL or GITHUB_REDIRECT_URL.')
}

function adminClient() {
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

async function authenticate(req: Request) {
  const authorization = req.headers.get('Authorization') ?? ''
  if (!authorization.startsWith('Bearer ')) {
    throw new Error('Missing Authorization bearer token.')
  }
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await userClient.auth.getUser()
  if (error || !data.user) throw new Error('Your session is not valid.')
  return data.user
}

async function github(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'J&J-Workspace',
      ...(init.headers ?? {}),
    },
  })
  if (!response.ok) {
    let detail = ''
    try {
      const body = await response.json()
      detail = body?.message ?? ''
    } catch {
      /* ignore */
    }
    if (response.status === 401) throw new Error('GitHub rejected the stored token. Reconnect the account.')
    if (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0') {
      throw new Error('GitHub rate limit reached. Try again in a few minutes.')
    }
    if (response.status === 404) throw new Error('GitHub could not find that resource. Check repository access.')
    throw new Error(`GitHub request failed (${response.status})${detail ? `: ${detail}` : ''}.`)
  }
  return response
}

async function getToken(admin: ReturnType<typeof adminClient>, userId: string) {
  const { data, error } = await admin
    .from('github_tokens')
    .select('access_token, scopes, github_username')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data?.access_token) throw new Error('No GitHub account is connected yet.')
  return data as { access_token: string; scopes: string[]; github_username: string }
}

/**
 * GitHub is connected per member. The caller may read the other member's
 * repositories, but only if both are in the same workspace: the request is
 * checked against workspace_members before their token is used.
 */
async function tokenFor(
  admin: ReturnType<typeof adminClient>,
  requesterId: string,
  ownerId: unknown,
): Promise<{ access_token: string; scopes: string[]; github_username: string }> {
  const requested = typeof ownerId === 'string' && ownerId ? ownerId : requesterId
  if (requested === requesterId) return getToken(admin, requesterId)

  const mine = await workspaceFor(admin, requesterId)
  const { data: theirs, error } = await admin
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', requested)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!theirs?.workspace_id || theirs.workspace_id !== mine) {
    throw new Error('That GitHub account belongs to someone outside this workspace.')
  }
  return getToken(admin, requested)
}

async function workspaceFor(admin: ReturnType<typeof adminClient>, userId: string) {
  const { data, error } = await admin
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data?.workspace_id) throw new Error('You are not a member of a workspace yet.')
  return data.workspace_id as string
}

function mapRepo(repo: Record<string, unknown>) {
  return {
    id: repo.id,
    fullName: repo.full_name,
    name: repo.name,
    description: repo.description ?? null,
    private: Boolean(repo.private),
    defaultBranch: repo.default_branch ?? 'main',
    htmlUrl: repo.html_url,
    language: repo.language ?? null,
    stargazersCount: repo.stargazers_count ?? 0,
    openIssuesCount: repo.open_issues_count ?? 0,
    updatedAt: repo.updated_at,
    pushedAt: repo.pushed_at ?? null,
  }
}

interface GithubProfile {
  id: number
  login: string
  avatar_url?: string
  name?: string
}

async function storeConnection(
  admin: ReturnType<typeof adminClient>,
  userId: string,
  accessToken: string,
  scopes: string[],
  profile: GithubProfile,
) {
  const workspaceId = await workspaceFor(admin, userId)
  const now = new Date().toISOString()

  const { error: tokenError } = await admin.from('github_tokens').upsert(
    {
      user_id: userId,
      access_token: accessToken,
      scopes,
      github_username: profile.login,
      updated_at: now,
    },
    { onConflict: 'user_id' },
  )
  if (tokenError) throw new Error(tokenError.message)

  const { error: connectionError } = await admin.from('github_connections').upsert(
    {
      workspace_id: workspaceId,
      user_id: userId,
      github_username: profile.login,
      avatar_url: profile.avatar_url ?? null,
      scopes,
      connected_at: now,
    },
    { onConflict: 'workspace_id,user_id' },
  )
  if (connectionError) throw new Error(connectionError.message)

  return profile.login
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders() })
  }
  if (req.method !== 'POST') {
    return fail('Method not allowed.', 405)
  }

  try {
    const user = await authenticate(req)
    const admin = adminClient()
    const payload = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const action = String(payload.action ?? '')

    if (action === 'status') {
      const { data: stored } = await admin
        .from('github_tokens')
        .select('github_username')
        .eq('user_id', user.id)
        .maybeSingle()
      return json({
        oauthConfigured: OAUTH_CONFIGURED,
        connected: Boolean(stored?.github_username),
        username: stored?.github_username ?? null,
        userId: user.id,
      })
    }

    if (action === 'token-connect') {
      const raw = typeof payload.token === 'string' ? payload.token.trim() : ''
      if (!raw) return fail('Paste a GitHub token first.')
      if (!/^(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})$/.test(raw)) {
        return fail('That does not look like a GitHub token. Classic tokens start with ghp_ and fine-grained tokens with github_pat_.')
      }

      const profileResponse = await github('/user', raw)
      const profile = (await profileResponse.json()) as GithubProfile
      const granted = profileResponse.headers.get('x-oauth-scopes') ?? ''
      const scopes = granted.split(/[,\s]+/).filter(Boolean)
      const username = await storeConnection(admin, user.id, raw, scopes, profile)
      return json({ ok: true, username, scopes })
    }

    if (action === 'oauth-url') {
      if (!OAUTH_CONFIGURED) {
        return fail('GitHub OAuth is not configured on this deployment. Connect with a personal access token instead.', 400)
      }
      const redirectUri = redirectUriFrom(payload)
      const state = await createState(user.id)
      const url = new URL('https://github.com/login/oauth/authorize')
      url.searchParams.set('client_id', CLIENT_ID)
      url.searchParams.set('redirect_uri', redirectUri)
      url.searchParams.set('scope', SCOPES)
      url.searchParams.set('state', state)
      url.searchParams.set('allow_signup', 'false')
      return json({ url: url.toString(), state })
    }

    if (action === 'oauth-exchange') {
      const code = typeof payload.code === 'string' ? payload.code : ''
      const state = typeof payload.state === 'string' ? payload.state : ''
      if (!code) return fail('Missing GitHub authorization code.')
      if (!(await verifyState(state, user.id))) {
        return fail('The GitHub authorization state is invalid or expired. Start again.', 403)
      }
      const redirectUri = redirectUriFrom(payload)

      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          code,
          redirect_uri: redirectUri,
        }),
      })
      const tokenBody = (await tokenResponse.json()) as {
        access_token?: string
        scope?: string
        error?: string
        error_description?: string
      }
      if (!tokenResponse.ok || !tokenBody.access_token) {
        return fail(tokenBody.error_description ?? tokenBody.error ?? 'GitHub did not return an access token.')
      }

      const profileResponse = await github('/user', tokenBody.access_token)
      const profile = (await profileResponse.json()) as GithubProfile

      const scopes = (tokenBody.scope ?? SCOPES).split(/[,\s]+/).filter(Boolean)
      const username = await storeConnection(admin, user.id, tokenBody.access_token, scopes, profile)
      return json({ ok: true, username })
    }

    if (action === 'repos') {
      const token = await tokenFor(admin, user.id, payload.ownerId)
      const response = await github(
        '/user/repos?per_page=100&sort=pushed&direction=desc&affiliation=owner,collaborator,organization_member',
        token.access_token,
      )
      const repos = (await response.json()) as Record<string, unknown>[]
      return json({ repos: repos.map(mapRepo), username: token.github_username })
    }

    if (action === 'repo-detail') {
      const fullName = typeof payload.fullName === 'string' ? payload.fullName : ''
      if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) return fail('A valid owner/repository name is required.')
      const token = await tokenFor(admin, user.id, payload.ownerId)

      const repoResponse = await github(`/repos/${fullName}`, token.access_token)
      const repo = (await repoResponse.json()) as Record<string, unknown>

      const [branchesResult, readmeResult, treeResult, commitsResult, pullsResult, issuesResult, contributorsResult] =
        await Promise.allSettled([
          github(`/repos/${fullName}/branches?per_page=100`, token.access_token).then((response) => response.json()),
          github(`/repos/${fullName}/readme`, token.access_token, {
            headers: { Accept: 'application/vnd.github.raw+json' },
          }).then((response) => response.text()),
          github(
            `/repos/${fullName}/git/trees/${encodeURIComponent(String(repo.default_branch ?? 'main'))}?recursive=1`,
            token.access_token,
          ).then((response) => response.json()),
          github(`/repos/${fullName}/commits?per_page=30`, token.access_token).then((response) => response.json()),
          github(`/repos/${fullName}/pulls?state=open&per_page=30`, token.access_token).then((response) => response.json()),
          github(`/repos/${fullName}/issues?state=open&per_page=30`, token.access_token).then((response) => response.json()),
          github(`/repos/${fullName}/contributors?per_page=10`, token.access_token).then((response) => response.json()),
        ])

      const branches =
        branchesResult.status === 'fulfilled'
          ? (branchesResult.value as { name?: string }[]).map((entry) => entry.name ?? '').filter(Boolean)
          : []

      const readmeText = readmeResult.status === 'fulfilled' ? readmeResult.value : null
      const readmeName = readmeResult.status === 'fulfilled' ? 'README' : null

      const tree =
        treeResult.status === 'fulfilled'
          ? ((treeResult.value as { tree?: { path: string; type: string; size?: number }[] }).tree ?? [])
              .filter((entry) => entry.type === 'blob' || entry.type === 'tree')
              .slice(0, 500)
              .map((entry) => ({ path: entry.path, type: entry.type as 'blob' | 'tree', size: entry.size ?? 0 }))
          : []

      const commits =
        commitsResult.status === 'fulfilled'
          ? (commitsResult.value as Record<string, unknown>[]).map((entry) => {
              const commit = (entry.commit ?? {}) as Record<string, unknown>
              const author = (commit.author ?? {}) as Record<string, unknown>
              const user = (entry.author ?? {}) as Record<string, unknown>
              return {
                sha: String(entry.sha ?? ''),
                message: String(commit.message ?? ''),
                authorName: String(author.name ?? 'Unknown'),
                authorLogin: user.login ? String(user.login) : null,
                avatarUrl: user.avatar_url ? String(user.avatar_url) : null,
                date: author.date ? String(author.date) : null,
                htmlUrl: String(entry.html_url ?? ''),
              }
            })
          : []

      const pulls =
        pullsResult.status === 'fulfilled'
          ? (pullsResult.value as Record<string, unknown>[]).map((entry) => {
              const user = (entry.user ?? {}) as Record<string, unknown>
              return {
                id: Number(entry.id ?? 0),
                number: Number(entry.number ?? 0),
                title: String(entry.title ?? ''),
                state: String(entry.state ?? 'open'),
                draft: Boolean(entry.draft),
                user: String(user.login ?? 'unknown'),
                avatarUrl: user.avatar_url ? String(user.avatar_url) : null,
                createdAt: String(entry.created_at ?? ''),
                htmlUrl: String(entry.html_url ?? ''),
              }
            })
          : []

      const issues =
        issuesResult.status === 'fulfilled'
          ? (issuesResult.value as Record<string, unknown>[])
              .filter((entry) => !entry.pull_request)
              .map((entry) => {
                const user = (entry.user ?? {}) as Record<string, unknown>
                const labels = Array.isArray(entry.labels)
                  ? (entry.labels as Record<string, unknown>[]).map((label) => ({
                      name: String(label.name ?? ''),
                      color: String(label.color ?? '888888'),
                    }))
                  : []
                return {
                  id: Number(entry.id ?? 0),
                  number: Number(entry.number ?? 0),
                  title: String(entry.title ?? ''),
                  state: String(entry.state ?? 'open'),
                  user: String(user.login ?? 'unknown'),
                  createdAt: String(entry.created_at ?? ''),
                  htmlUrl: String(entry.html_url ?? ''),
                  labels,
                  comments: Number(entry.comments ?? 0),
                }
              })
          : []

      const contributors =
        contributorsResult.status === 'fulfilled'
          ? (contributorsResult.value as Record<string, unknown>[]).map((entry) => ({
              login: String(entry.login ?? 'unknown'),
              avatarUrl: entry.avatar_url ? String(entry.avatar_url) : null,
              contributions: Number(entry.contributions ?? 0),
              htmlUrl: String(entry.html_url ?? ''),
            }))
          : []

      return json({
        repo: mapRepo(repo),
        branches,
        readme:
          readmeText && readmeText.trim()
            ? { name: readmeName ?? 'README', content: readmeText.slice(0, 120_000) }
            : null,
        tree,
        commits,
        pulls,
        issues,
        contributors,
      })
    }

    if (action === 'disconnect') {
      const { data: stored } = await admin
        .from('github_tokens')
        .select('access_token')
        .eq('user_id', user.id)
        .maybeSingle()

      if (stored?.access_token && OAUTH_CONFIGURED) {
        try {
          await fetch(`https://api.github.com/applications/${CLIENT_ID}/token`, {
            method: 'DELETE',
            headers: {
              Authorization: `Basic ${btoa(`${CLIENT_ID}:${CLIENT_SECRET}`)}`,
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
              'User-Agent': 'J&J-Workspace',
            },
            body: JSON.stringify({ access_token: stored.access_token }),
          })
        } catch {
          /* Remote revocation is best effort; local deletion still happens. */
        }
      }

      await admin.from('github_tokens').delete().eq('user_id', user.id)
      await admin.from('github_connections').delete().eq('user_id', user.id)
      return json({ ok: true })
    }

    return fail('Unknown GitHub action.', 404)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected GitHub function error.'
    console.error('github function:', message)
    return fail(message, 400)
  }
})
