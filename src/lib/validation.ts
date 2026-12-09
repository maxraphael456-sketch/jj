/**
 * Shared input rules. The UI and the tests use the same functions so the copy
 * in a form and the rule behind it cannot drift apart.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function isValidEmail(value: string): boolean {
  return EMAIL.test(value.trim())
}

export function passwordProblem(value: string): string | null {
  if (value.length < 8) return 'Use at least 8 characters for your password.'
  if (!/[a-zA-Z]/.test(value)) return 'Include at least one letter.'
  if (!/[0-9]/.test(value)) return 'Include at least one number.'
  return null
}

export function displayNameProblem(value: string): string | null {
  const name = value.trim()
  if (name.length < 2) return 'Use at least two characters for your name.'
  if (name.length > 60) return 'Keep your name under 60 characters.'
  return null
}

export function workspaceNameProblem(value: string): string | null {
  const name = value.trim()
  if (name.length < 2) return 'Give the workspace a name of at least two characters.'
  if (name.length > 60) return 'Keep the workspace name under 60 characters.'
  return null
}

/**
 * GitHub personal access tokens: classic (`ghp_`, `gho_`, `ghu_`, `ghs_`,
 * `ghr_`) and fine-grained (`github_pat_`). The edge function re-checks the
 * token against the GitHub API; this only rejects obvious pastes.
 */
export function isGithubToken(value: string): boolean {
  return /^(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})$/.test(value.trim())
}

export function invitationTokenProblem(value: string): string | null {
  const token = value.trim()
  if (!token) return 'Paste the token from your invitation link.'
  if (token.length < 16) return 'That token looks too short. Copy the whole value.'
  return null
}
