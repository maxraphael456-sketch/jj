import { describe, expect, it } from 'vitest'
import { DERIVED_FIELDS, TABLE_MAP, camelToSnake, encodeRow, snakeToCamel, toCamelObject } from '@/data/mappers'

describe('camelToSnake / snakeToCamel', () => {
  it('round-trips every app field name', () => {
    const fields = ['workspaceId', 'replyToId', 'acceptedAt', 'displayName', 'reduceMotion', 'githubUsername', 'id']
    for (const field of fields) {
      expect(snakeToCamel(camelToSnake(field))).toBe(field)
    }
  })

  it('handles consecutive capitals predictably', () => {
    expect(camelToSnake('avatarUrl')).toBe('avatar_url')
    expect(camelToSnake('repoFullName')).toBe('repo_full_name')
    expect(snakeToCamel('repo_full_name')).toBe('repoFullName')
  })
})

describe('encodeRow', () => {
  it('drops runtime-only fields so they never reach Postgres', () => {
    const encoded = encodeRow('files', { id: 'f1', name: 'brief.pdf', url: 'https://signed', folderId: null })
    expect(encoded).toEqual({ id: 'f1', name: 'brief.pdf', folder_id: null })
    expect(encoded).not.toHaveProperty('url')
  })

  it('drops undefined values but keeps null and false', () => {
    const encoded = encodeRow('tasks', {
      id: 't1',
      completedAt: null,
      title: 'Ship it',
      position: 0,
      dueDate: undefined,
    })
    expect(encoded).toEqual({ id: 't1', completed_at: null, title: 'Ship it', position: 0 })
  })

  it('only treats the derived fields of that collection as derived', () => {
    expect(DERIVED_FIELDS.files).toContain('url')
    expect(encodeRow('attachments', { id: 'a1', url: 'x', messageId: 'm1' })).toEqual({ id: 'a1', message_id: 'm1' })
    expect(encodeRow('projects', { id: 'p1', url: 'kept' })).toEqual({ id: 'p1', url: 'kept' })
  })
})

describe('toCamelObject', () => {
  it('converts a database row into the app model shape', () => {
    const row = {
      id: 'ws_1',
      workspace_id: 'ws_1',
      created_at: '2026-01-01T00:00:00.000Z',
      read_at: null,
    }
    expect(toCamelObject(row)).toEqual({
      id: 'ws_1',
      workspaceId: 'ws_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      readAt: null,
    })
  })
})

describe('TABLE_MAP', () => {
  it('maps every collection to a snake_case table', () => {
    for (const [collection, table] of Object.entries(TABLE_MAP)) {
      expect(table, collection).toMatch(/^[a-z][a-z0-9_]*$/)
    }
  })

  it('covers the collections the workspace loads', () => {
    for (const collection of [
      'messages',
      'projects',
      'tasks',
      'subtasks',
      'files',
      'folders',
      'snippets',
      'events',
      'notifications',
      'repositories',
      'connections',
      'notes',
      'comments',
      'workspaces',
      'conversations',
      'profiles',
      'members',
      'invitations',
      'activity',
      'attachments',
    ] as const) {
      expect(TABLE_MAP[collection], collection).toBeTruthy()
    }
  })
})
