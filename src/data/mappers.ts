import type { CollectionName } from '@/types/models'

/** App collection -> Postgres table */
export const TABLE_MAP: Record<CollectionName, string> = {
  profiles: 'profiles',
  members: 'workspace_members',
  invitations: 'invitations',
  messages: 'messages',
  attachments: 'message_attachments',
  projects: 'projects',
  milestones: 'milestones',
  tasks: 'tasks',
  subtasks: 'subtasks',
  folders: 'folders',
  files: 'shared_files',
  snippets: 'code_snippets',
  events: 'calendar_events',
  notifications: 'notifications',
  activity: 'activity_logs',
  repositories: 'repositories',
  connections: 'github_connections',
  agents: 'agents',
  notes: 'notes',
  comments: 'project_comments',
  workspaces: 'workspaces',
  conversations: 'conversations',
}

/** Fields computed at runtime, never persisted. */
export const DERIVED_FIELDS: Partial<Record<CollectionName, string[]>> = {
  files: ['url'],
  attachments: ['url'],
}

export const camelToSnake = (key: string) =>
  key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)

export const snakeToCamel = (key: string) =>
  key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase())

export function toSnakeObject(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    out[camelToSnake(key)] = value
  }
  return out
}

export function toCamelObject<T = Record<string, unknown>>(input: Record<string, unknown>): T {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    out[snakeToCamel(key)] = value
  }
  return out as T
}

export function encodeRow(collection: CollectionName, row: Record<string, unknown>) {
  const derived = DERIVED_FIELDS[collection] ?? []
  const clean: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    if (derived.includes(key)) continue
    if (value === undefined) continue
    clean[key] = value
  }
  return toSnakeObject(clean)
}
