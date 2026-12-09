import { describe, expect, it } from 'vitest'
import {
  displayNameProblem,
  invitationTokenProblem,
  isGithubToken,
  isValidEmail,
  passwordProblem,
  workspaceNameProblem,
} from '@/lib/validation'

describe('isValidEmail', () => {
  it('accepts ordinary addresses', () => {
    expect(isValidEmail('jules@jj.studio')).toBe(true)
    expect(isValidEmail('  jordan.vale+work@example.co.ke  ')).toBe(true)
  })

  it('rejects malformed addresses', () => {
    for (const value of ['', 'jules', 'jules@', '@jj.studio', 'jules@jj', 'a b@jj.studio']) {
      expect(isValidEmail(value), value).toBe(false)
    }
  })
})

describe('passwordProblem', () => {
  it('requires length, a letter and a number', () => {
    expect(passwordProblem('short1')).toBe('Use at least 8 characters for your password.')
    expect(passwordProblem('12345678')).toBe('Include at least one letter.')
    expect(passwordProblem('abcdefgh')).toBe('Include at least one number.')
    expect(passwordProblem('abcdefg1')).toBeNull()
  })
})

describe('displayNameProblem', () => {
  it('accepts two to sixty characters after trimming', () => {
    expect(displayNameProblem('  Jo ')).toBeNull()
    expect(displayNameProblem('J')).toBe('Use at least two characters for your name.')
    expect(displayNameProblem('   ')).toBe('Use at least two characters for your name.')
    expect(displayNameProblem('x'.repeat(61))).toBe('Keep your name under 60 characters.')
  })
})

describe('workspaceNameProblem', () => {
  it('mirrors the name rule for the first-run form', () => {
    expect(workspaceNameProblem('J&J Studio')).toBeNull()
    expect(workspaceNameProblem(' ')).toBe('Give the workspace a name of at least two characters.')
    expect(workspaceNameProblem('y'.repeat(61))).toBe('Keep the workspace name under 60 characters.')
  })
})

describe('isGithubToken', () => {
  it('accepts classic and fine-grained shapes', () => {
    expect(isGithubToken('ghp_' + 'a'.repeat(36))).toBe(true)
    expect(isGithubToken('github_pat_' + 'A1b2C3d4E5'.repeat(3))).toBe(true)
    expect(isGithubToken('  gho_' + 'b'.repeat(30) + '  ')).toBe(true)
  })

  it('rejects anything else', () => {
    for (const value of ['', 'ghp_short', 'token', 'ghx_' + 'a'.repeat(40), 'github_pat_short']) {
      expect(isGithubToken(value), value).toBe(false)
    }
  })
})

describe('invitationTokenProblem', () => {
  it('requires a full token', () => {
    expect(invitationTokenProblem('')).toBe('Paste the token from your invitation link.')
    expect(invitationTokenProblem('abc')).toBe('That token looks too short. Copy the whole value.')
    expect(invitationTokenProblem('inv_' + 'a'.repeat(32))).toBeNull()
  })
})
