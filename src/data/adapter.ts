import type { CollectionName, WorkspaceData } from '@/types/models'

export interface UploadResult {
  path: string
  url: string
}

export interface TypingChannel {
  send: () => void
  close: () => void
}

export interface PresenceChannel {
  touch: () => void
  close: () => void
}

export interface DataAdapter {
  mode: 'cloud'
  /** Creates the workspace for the first account on a fresh deployment. */
  claimWorkspace: (name: string, tagline: string) => Promise<string>
  load: (userId: string) => Promise<WorkspaceData>
  insert: (collection: CollectionName, values: Record<string, unknown>) => Promise<Record<string, unknown>>
  update: (
    collection: CollectionName,
    id: string,
    patch: Record<string, unknown>,
  ) => Promise<Record<string, unknown>>
  remove: (collection: CollectionName, id: string) => Promise<void>
  upload: (workspaceId: string, file: File, prefix: string) => Promise<UploadResult>
  removeStorage: (path: string) => Promise<void>
  /** Fires whenever shared data changes; consumers should refetch. */
  subscribe: (workspaceId: string, onChange: () => void) => () => void
  subscribeTyping: (
    workspaceId: string,
    userId: string,
    onChange: (fromUserId: string) => void,
  ) => TypingChannel
  subscribePresence: (
    workspaceId: string,
    userId: string,
    onChange: (userId: string, online: boolean) => void,
  ) => PresenceChannel
  invokeGithub: <T>(action: string, payload?: Record<string, unknown>) => Promise<T>
  invokeAgents: <T>(action: string, payload?: Record<string, unknown>) => Promise<T>
}

export class WorkspaceAccessError extends Error {
  constructor(message = 'You are not a member of this workspace.') {
    super(message)
    this.name = 'WorkspaceAccessError'
  }
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}
