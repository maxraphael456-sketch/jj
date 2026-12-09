import type {
  TaskPriority,
  TaskStatus,
  ProjectStatus,
  NotificationType,
} from '@/types/models'

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planning: 'Planning',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
}

export const PROJECT_STATUS_TONE: Record<ProjectStatus, 'muted' | 'accent' | 'warning' | 'success'> = {
  planning: 'muted',
  in_progress: 'accent',
  on_hold: 'warning',
  completed: 'success',
}

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  review: 'Review',
  done: 'Done',
}

export const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'review', 'done']

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}

export const PRIORITY_TONE: Record<TaskPriority, 'muted' | 'sky' | 'warning' | 'danger'> = {
  low: 'muted',
  medium: 'sky',
  high: 'warning',
  urgent: 'danger',
}

export const PRIORITIES: TaskPriority[] = ['low', 'medium', 'high', 'urgent']

export const ACCENTS = {
  purple: { primary: '#9B87F5', soft: 'rgba(155,135,245,0.14)', rgb: '155,135,245' },
  blue: { primary: '#7EA7FF', soft: 'rgba(126,167,255,0.14)', rgb: '126,167,255' },
  mint: { primary: '#63D9A2', soft: 'rgba(99,217,162,0.14)', rgb: '99,217,162' },
  rose: { primary: '#FF8FA3', soft: 'rgba(255,143,163,0.14)', rgb: '255,143,163' },
} as const

export const PROJECT_COLORS = [
  '#9B87F5',
  '#7EA7FF',
  '#63D9A2',
  '#F2C879',
  '#FF8FA3',
  '#7DD3FC',
  '#C4B5FD',
  '#FCA5A5',
]

export const LANGUAGES = [
  { id: 'typescript', label: 'TypeScript', ext: 'ts' },
  { id: 'javascript', label: 'JavaScript', ext: 'js' },
  { id: 'python', label: 'Python', ext: 'py' },
  { id: 'html', label: 'HTML', ext: 'html' },
  { id: 'css', label: 'CSS', ext: 'css' },
  { id: 'json', label: 'JSON', ext: 'json' },
  { id: 'java', label: 'Java', ext: 'java' },
  { id: 'cpp', label: 'C++', ext: 'cpp' },
  { id: 'markdown', label: 'Markdown', ext: 'md' },
  { id: 'sql', label: 'SQL', ext: 'sql' },
  { id: 'bash', label: 'Shell', ext: 'sh' },
  { id: 'yaml', label: 'YAML', ext: 'yml' },
] as const

export const NOTIFICATION_ICON_TYPE: Record<NotificationType, string> = {
  message: 'message',
  task_assigned: 'task',
  task_completed: 'check',
  project_updated: 'project',
  file_shared: 'file',
  github: 'github',
  calendar: 'calendar',
  snippet: 'code',
  agent: 'agent',
}

export const MAX_FILE_SIZE = 25 * 1024 * 1024 // 25 MB
export const MAX_MESSAGE_LENGTH = 4000
export const MAX_AVATAR_BYTES = 120 * 1024

export const ALLOWED_FILE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/typescript',
  'text/javascript',
  'text/html',
  'text/css',
]

export const ALLOWED_EXTENSIONS = [
  'ts', 'tsx', 'js', 'jsx', 'json', 'md', 'txt', 'csv', 'html', 'css',
  'py', 'java', 'cpp', 'h', 'sql', 'yml', 'yaml', 'sh', 'zip', 'pdf',
  'doc', 'docx', 'xls', 'xlsx', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg',
]
