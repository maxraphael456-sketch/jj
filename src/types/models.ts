/**
 * J&J domain model.
 * These camelCase models are the app's source of truth; the Supabase adapter
 * maps them to the snake_case schema defined in supabase/migrations.
 */

export type ID = string

export type ProjectStatus = 'planning' | 'in_progress' | 'on_hold' | 'completed'
export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type MemberRole = 'owner' | 'member'
export type InvitationStatus = 'pending' | 'accepted' | 'revoked'

export interface Profile {
  id: ID
  email: string
  displayName: string
  avatarUrl: string | null
  title: string | null
  bio: string | null
  accentColor: string
  githubUsername: string | null
  lastSeenAt: string | null
  preferences: UserPreferences
  createdAt: string
  updatedAt: string
}

export interface UserPreferences {
  notifications: {
    messages: boolean
    projects: boolean
    tasks: boolean
    files: boolean
    github: boolean
    calendar: boolean
  }
  appearance: {
    accent: 'purple' | 'blue' | 'mint' | 'rose'
    density: 'comfortable' | 'compact'
    reduceMotion: boolean
  }
}

export interface Workspace {
  id: ID
  name: string
  tagline: string
  ownerId: ID
  createdAt: string
  updatedAt: string
}

export interface WorkspaceMember {
  id: ID
  workspaceId: ID
  userId: ID
  role: MemberRole
  joinedAt: string
}

export interface Invitation {
  id: ID
  workspaceId: ID
  email: string
  role: MemberRole
  token: string
  invitedBy: ID
  status: InvitationStatus
  createdAt: string
  acceptedAt: string | null
}

export interface Project {
  id: ID
  workspaceId: ID
  name: string
  description: string
  status: ProjectStatus
  repoFullName: string | null
  color: string
  progress: number
  archived: boolean
  createdBy: ID
  createdAt: string
  updatedAt: string
}

export interface Milestone {
  id: ID
  projectId: ID
  workspaceId: ID
  title: string
  dueDate: string | null
  completed: boolean
  createdAt: string
}

export interface Task {
  id: ID
  workspaceId: ID
  projectId: ID | null
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  assigneeId: ID | null
  /** Set when the task is assigned to a connected agent. */
  assigneeAgentId: ID | null
  dueDate: string | null
  position: number
  createdBy: ID
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Subtask {
  id: ID
  taskId: ID
  title: string
  completed: boolean
  position: number
  createdAt: string
}

export interface Conversation {
  id: ID
  workspaceId: ID
  createdAt: string
}

export interface Message {
  id: ID
  conversationId: ID
  workspaceId: ID
  /** Null when an agent authored the message. */
  senderId: ID | null
  /** Set when an agent authored the message. */
  agentId: ID | null
  body: string
  replyToId: ID | null
  editedAt: string | null
  deletedAt: string | null
  readAt: string | null
  createdAt: string
}

export interface MessageAttachment {
  id: ID
  messageId: ID
  fileName: string
  fileSize: number
  mimeType: string
  storagePath: string
  url: string | null
  createdAt: string
}

export interface Folder {
  id: ID
  workspaceId: ID
  name: string
  parentId: ID | null
  createdBy: ID
  createdAt: string
}

export interface SharedFile {
  id: ID
  workspaceId: ID
  folderId: ID | null
  projectId: ID | null
  name: string
  mimeType: string
  size: number
  storagePath: string
  url: string | null
  uploadedBy: ID
  createdAt: string
}

export interface CodeSnippet {
  id: ID
  workspaceId: ID
  projectId: ID | null
  title: string
  description: string
  language: string
  code: string
  createdBy: ID
  updatedBy: ID
  createdAt: string
  updatedAt: string
}

export interface CalendarEvent {
  id: ID
  workspaceId: ID
  projectId: ID | null
  title: string
  description: string
  startAt: string
  endAt: string
  allDay: boolean
  location: string | null
  createdBy: ID
  createdAt: string
  updatedAt: string
}

export type NotificationType =
  | 'message'
  | 'task_assigned'
  | 'task_completed'
  | 'project_updated'
  | 'file_shared'
  | 'github'
  | 'calendar'
  | 'snippet'
  | 'agent'

export interface AppNotification {
  id: ID
  workspaceId: ID
  userId: ID
  type: NotificationType
  title: string
  body: string
  entityType: string | null
  entityId: ID | null
  readAt: string | null
  createdAt: string
}

export interface ActivityLog {
  id: ID
  workspaceId: ID
  actorId: ID
  type: string
  entityType: string
  entityId: ID | null
  summary: string
  metadata: Record<string, unknown>
  createdAt: string
}

export interface Repository {
  id: ID
  workspaceId: ID
  fullName: string
  name: string
  description: string | null
  visibility: 'public' | 'private'
  defaultBranch: string
  htmlUrl: string
  language: string | null
  stars: number
  openIssues: number
  addedBy: ID
  createdAt: string
}

/** Never stores an OAuth token client-side. Tokens live in a service-role-only table. */
export interface GithubConnection {
  id: ID
  workspaceId: ID
  userId: ID
  githubUsername: string
  avatarUrl: string | null
  scopes: string[]
  connectedAt: string
}

export type AgentKind = 'claude_code' | 'codex' | 'opencode' | 'antigravity' | 'elara' | 'custom'

export type AgentStatus = 'online' | 'idle' | 'offline'

/**
 * A connected coding agent. It is a workspace participant with its own name,
 * handle and account: it authors messages as itself and takes tasks assigned
 * by @mention. `ownerId` is the member who connected it.
 */
export interface Agent {
  id: ID
  workspaceId: ID
  ownerId: ID
  name: string
  handle: string
  kind: AgentKind
  description: string
  status: AgentStatus
  lastSeenAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AgentToken {
  id: ID
  agentId: ID
  label: string
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
}

export interface Note {
  id: ID
  workspaceId: ID
  projectId: ID | null
  title: string
  body: string
  createdBy: ID
  createdAt: string
  updatedAt: string
}

export interface ProjectComment {
  id: ID
  workspaceId: ID
  projectId: ID
  authorId: ID
  body: string
  createdAt: string
}

export interface PresenceEntry {
  userId: ID
  online: boolean
  lastSeenAt: string
}

export interface WorkspaceData {
  workspace: Workspace
  members: WorkspaceMember[]
  profiles: Profile[]
  invitations: Invitation[]
  conversation: Conversation | null
  messages: Message[]
  attachments: MessageAttachment[]
  projects: Project[]
  milestones: Milestone[]
  tasks: Task[]
  subtasks: Subtask[]
  folders: Folder[]
  files: SharedFile[]
  snippets: CodeSnippet[]
  events: CalendarEvent[]
  notifications: AppNotification[]
  activity: ActivityLog[]
  repositories: Repository[]
  connections: GithubConnection[]
  agents: Agent[]
  notes: Note[]
  comments: ProjectComment[]
}

export interface CurrentUser {
  id: ID
  email: string
}

export type CollectionName =
  | 'profiles'
  | 'members'
  | 'invitations'
  | 'messages'
  | 'attachments'
  | 'projects'
  | 'milestones'
  | 'tasks'
  | 'subtasks'
  | 'folders'
  | 'files'
  | 'snippets'
  | 'events'
  | 'notifications'
  | 'activity'
  | 'repositories'
  | 'connections'
  | 'agents'
  | 'notes'
  | 'comments'
  | 'workspaces'
  | 'conversations'
