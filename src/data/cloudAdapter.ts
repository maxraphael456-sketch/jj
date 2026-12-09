import type { CollectionName, WorkspaceData } from '@/types/models'
import type { DataAdapter, PresenceChannel, TypingChannel, UploadResult } from './adapter'
import { ConfigError, WorkspaceAccessError } from './adapter'
import { supabase } from '@/lib/supabase'
import { TABLE_MAP, encodeRow, toCamelObject } from './mappers'

const FILE_BUCKET = 'workspace-files'
const SIGNED_URL_TTL = 60 * 60 * 24 * 7

const REALTIME_TABLES = [
  'messages',
  'message_attachments',
  'projects',
  'milestones',
  'tasks',
  'subtasks',
  'folders',
  'shared_files',
  'code_snippets',
  'calendar_events',
  'notifications',
  'activity_logs',
  'repositories',
  'github_connections',
  'agents',
  'notes',
  'project_comments',
  'workspace_members',
  'invitations',
  'conversations',
  'workspaces',
  'profiles',
] as const

function client() {
  if (!supabase) throw new ConfigError('Supabase is not configured.')
  return supabase
}

async function selectWorkspaceRows(table: string, workspaceId: string) {
  const { data, error } = await client()
    .from(table)
    .select('*')
    .eq('workspace_id', workspaceId)
  if (error) throw new Error(`${table}: ${error.message}`)
  return (data ?? []).map((row) => toCamelObject(row as Record<string, unknown>))
}

export class CloudAdapter implements DataAdapter {
  mode = 'cloud' as const

  async claimWorkspace(name: string, tagline: string): Promise<string> {
    const { data, error } = await client().rpc('claim_workspace', {
      p_name: name,
      p_tagline: tagline,
    })
    if (error) throw new Error(error.message)
    return data as string
  }

  async load(userId: string): Promise<WorkspaceData> {
    const sb = client()
    const { data: membership, error: membershipError } = await sb
      .from('workspace_members')
      .select('*')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (membershipError) throw new Error(membershipError.message)
    if (!membership) throw new WorkspaceAccessError()

    const workspaceId = membership.workspace_id as string

    const [
      workspaceRes,
      members,
      projects,
      milestones,
      tasks,
      subtasks,
      folders,
      files,
      snippets,
      eventsRes,
      notifications,
      activity,
      repositories,
      connections,
      notes,
      comments,
      messages,
      attachments,
      invitations,
      conversations,
      agents,
    ] = await Promise.all([
      sb.from('workspaces').select('*').eq('id', workspaceId).single(),
      selectWorkspaceRows('workspace_members', workspaceId),
      selectWorkspaceRows('projects', workspaceId),
      selectWorkspaceRows('milestones', workspaceId),
      selectWorkspaceRows('tasks', workspaceId),
      selectWorkspaceRows('subtasks', workspaceId),
      selectWorkspaceRows('folders', workspaceId),
      selectWorkspaceRows('shared_files', workspaceId),
      selectWorkspaceRows('code_snippets', workspaceId),
      selectWorkspaceRows('calendar_events', workspaceId),
      selectWorkspaceRows('notifications', workspaceId),
      selectWorkspaceRows('activity_logs', workspaceId),
      selectWorkspaceRows('repositories', workspaceId),
      selectWorkspaceRows('github_connections', workspaceId),
      selectWorkspaceRows('notes', workspaceId),
      selectWorkspaceRows('project_comments', workspaceId),
      selectWorkspaceRows('messages', workspaceId),
      selectWorkspaceRows('message_attachments', workspaceId),
      selectWorkspaceRows('invitations', workspaceId),
      selectWorkspaceRows('conversations', workspaceId),
      selectWorkspaceRows('agents', workspaceId),
    ])

    if (workspaceRes.error) throw new Error(workspaceRes.error.message)

    const memberIds = (members as unknown as WorkspaceData['members']).map((m) => m.userId)
    const { data: profilesRes, error: profilesError } = await sb
      .from('profiles')
      .select('*')
      .in('id', memberIds.length ? memberIds : [userId])
    if (profilesError) throw new Error(profilesError.message)

    let conversation = (conversations[0] as unknown as WorkspaceData['conversation']) ?? null
    if (!conversation) {
      const { data, error } = await sb
        .from('conversations')
        .insert({ workspace_id: workspaceId })
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      conversation = toCamelObject<WorkspaceData['conversation']>(data as Record<string, unknown>)
    }

    const filesWithUrls = await this.signFiles(files as unknown as WorkspaceData['files'])
    const attachmentsWithUrls = await this.signAttachments(
      attachments as unknown as WorkspaceData['attachments'],
    )

    return {
      workspace: toCamelObject<WorkspaceData['workspace']>(
        workspaceRes.data as Record<string, unknown>,
      ),
      members: members as unknown as WorkspaceData['members'],
      profiles: (profilesRes ?? []).map((row) => toCamelObject(row as Record<string, unknown>)),
      invitations: invitations as unknown as WorkspaceData['invitations'],
      conversation,
      messages: messages as unknown as WorkspaceData['messages'],
      attachments: attachmentsWithUrls,
      projects: projects as unknown as WorkspaceData['projects'],
      milestones: milestones as unknown as WorkspaceData['milestones'],
      tasks: tasks as unknown as WorkspaceData['tasks'],
      subtasks: subtasks as unknown as WorkspaceData['subtasks'],
      folders: folders as unknown as WorkspaceData['folders'],
      files: filesWithUrls,
      snippets: snippets as unknown as WorkspaceData['snippets'],
      events: eventsRes as unknown as WorkspaceData['events'],
      notifications: notifications as unknown as WorkspaceData['notifications'],
      activity: activity as unknown as WorkspaceData['activity'],
      repositories: repositories as unknown as WorkspaceData['repositories'],
      connections: connections as unknown as WorkspaceData['connections'],
      agents: agents as unknown as WorkspaceData['agents'],
      notes: notes as unknown as WorkspaceData['notes'],
      comments: comments as unknown as WorkspaceData['comments'],
    }
  }

  private async signFiles(files: WorkspaceData['files']) {
    return Promise.all(
      files.map(async (file) => {
        if (!file.storagePath) return file
        const { data } = await client()
          .storage.from(FILE_BUCKET)
          .createSignedUrl(file.storagePath, SIGNED_URL_TTL)
        return { ...file, url: data?.signedUrl ?? null }
      }),
    )
  }

  private async signAttachments(attachments: WorkspaceData['attachments']) {
    return Promise.all(
      attachments.map(async (attachment) => {
        if (!attachment.storagePath) return attachment
        const { data } = await client()
          .storage.from(FILE_BUCKET)
          .createSignedUrl(attachment.storagePath, SIGNED_URL_TTL)
        return { ...attachment, url: data?.signedUrl ?? null }
      }),
    )
  }

  async insert(collection: CollectionName, values: Record<string, unknown>) {
    const payload = encodeRow(collection, values)
    const { data, error } = await client().from(TABLE_MAP[collection]).insert(payload).select().single()
    if (error) throw new Error(error.message)
    return toCamelObject(data as Record<string, unknown>)
  }

  async update(collection: CollectionName, id: string, patch: Record<string, unknown>) {
    const payload = encodeRow(collection, patch)
    const { data, error } = await client()
      .from(TABLE_MAP[collection])
      .update(payload)
      .eq('id', id)
      .select()
      .single()
    if (error) throw new Error(error.message)
    return toCamelObject(data as Record<string, unknown>)
  }

  async remove(collection: CollectionName, id: string) {
    const { error } = await client().from(TABLE_MAP[collection]).delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  async upload(workspaceId: string, file: File, prefix: string): Promise<UploadResult> {
    const safeName = file.name.replace(/[^\w.\-]+/g, '_')
    const path = `${workspaceId}/${prefix}/${crypto.randomUUID()}-${safeName}`
    const { error } = await client()
      .storage.from(FILE_BUCKET)
      .upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false })
    if (error) throw new Error(error.message)
    const { data } = await client().storage.from(FILE_BUCKET).createSignedUrl(path, SIGNED_URL_TTL)
    return { path, url: data?.signedUrl ?? '' }
  }

  async removeStorage(path: string) {
    if (!path) return
    await client().storage.from(FILE_BUCKET).remove([path])
  }

  subscribe(workspaceId: string, onChange: () => void) {
    const sb = client()
    const channel = sb.channel(`workspace:${workspaceId}`)
    for (const table of REALTIME_TABLES) {
      const filter = table === 'profiles' || table === 'workspaces' ? {} : { filter: `workspace_id=eq.${workspaceId}` }
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, ...filter },
        () => onChange(),
      )
    }
    channel.subscribe()
    return () => {
      void sb.removeChannel(channel)
    }
  }

  subscribeTyping(
    workspaceId: string,
    userId: string,
    onChange: (fromUserId: string) => void,
  ): TypingChannel {
    const sb = client()
    const channel = sb.channel(`typing:${workspaceId}`, {
      config: { broadcast: { self: false } },
    })
    channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
      const from = (payload as { userId?: string })?.userId
      if (from && from !== userId) onChange(from)
    })
    channel.subscribe()
    return {
      send: () => {
        void channel.send({ type: 'broadcast', event: 'typing', payload: { userId } })
      },
      close: () => {
        void sb.removeChannel(channel)
      },
    }
  }

  subscribePresence(
    workspaceId: string,
    userId: string,
    onChange: (userId: string, online: boolean) => void,
  ): PresenceChannel {
    const sb = client()
    const channel = sb.channel(`presence:${workspaceId}`, {
      config: { presence: { key: userId } },
    })
    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<{ userId: string }>()
      for (const [key, entries] of Object.entries(state)) {
        onChange(key, entries.length > 0)
      }
    })
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        void channel.track({ userId, onlineAt: new Date().toISOString() })
      }
    })
    return {
      touch: () => {
        void channel.track({ userId, onlineAt: new Date().toISOString() })
      },
      close: () => {
        void sb.removeChannel(channel)
      },
    }
  }

  async invokeAgents<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    return this.invokeFunction<T>('agents', action, payload)
  }

  async invokeGithub<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    return this.invokeFunction<T>('github', action, payload)
  }

  private async invokeFunction<T>(
    name: string,
    action: string,
    payload: Record<string, unknown> = {},
  ): Promise<T> {
    const { data, error } = await client().functions.invoke(name, {
      body: { action, ...payload },
    })
    if (error) {
      let message = error.message
      try {
        const context = await (error as { context?: Response }).context?.json()
        if (context?.error) message = context.error
      } catch {
        /* keep original message */
      }
      throw new Error(message)
    }
    if (data?.error) throw new Error(data.error)
    return data as T
  }
}
