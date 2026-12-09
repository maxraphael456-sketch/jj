import { useMemo } from 'react'
import { useWorkspace } from './WorkspaceProvider'
import { useAuth } from '@/features/auth/AuthProvider'
import type { ActionContext } from '@/services/common'
import * as messaging from '@/services/messaging'
import * as tasks from '@/services/tasks'
import * as collab from '@/services/collab'
import * as files from '@/services/files'
import * as workspaceService from '@/services/workspace'
import * as notifications from '@/services/notifications'
import * as github from '@/services/github'
import * as agents from '@/services/agents'
import type { Agent, Task } from '@/types/models'
import { assigneeAgentFromMentions } from '@/lib/mentions'

export function useActions() {
  const { data, viewer, partner, refresh } = useWorkspace()
  const { user } = useAuth()

  const ctx = useMemo<ActionContext | null>(() => {
    if (!data || !viewer || !user) return null
    return {
      workspaceId: data.workspace.id,
      userId: user.id,
      actorName: viewer.displayName,
      conversationId: data.conversation?.id ?? null,
      partner,
      refresh,
    }
  }, [data, viewer, user, partner, refresh])

  return useMemo(() => {
    if (!ctx) return null
    const tasksList: Task[] = data?.tasks ?? []
    const agentList: Agent[] = data?.agents ?? []
    /** An @mention of an agent in the title or description assigns the task. */
    const withMentionAssignment = <T extends { title?: string; description?: string; assigneeAgentId?: string | null; assigneeId?: string | null }>(input: T): T => {
      if (input.assigneeAgentId) return input
      const mentioned = assigneeAgentFromMentions(`${input.title ?? ''} ${input.description ?? ''}`, agentList)
      if (!mentioned) return input
      return { ...input, assigneeAgentId: mentioned, assigneeId: null }
    }
    return {
      sendMessage: (input: Parameters<typeof messaging.sendMessage>[1]) =>
        messaging.sendMessage(ctx, input),
      editMessage: (id: string, body: string) => messaging.editMessage(ctx, id, body),
      deleteMessage: (id: string) => messaging.deleteMessage(ctx, id),
      markConversationRead: (messages: Parameters<typeof messaging.markConversationRead>[1]) =>
        messaging.markConversationRead(ctx, messages),
      createTask: (input: Parameters<typeof tasks.createTask>[1]) =>
        tasks.createTask(ctx, withMentionAssignment(input), tasksList),
      updateTask: (task: Task, patch: Parameters<typeof tasks.updateTask>[2]) =>
        tasks.updateTask(ctx, task, withMentionAssignment(patch)),
      deleteTask: (id: string) => tasks.deleteTask(ctx, id),
      addSubtask: (taskId: string, title: string) =>
        tasks.addSubtask(ctx, taskId, title, data?.subtasks ?? []),
      toggleSubtask: (subtask: Parameters<typeof tasks.toggleSubtask>[1]) =>
        tasks.toggleSubtask(ctx, subtask),
      deleteSubtask: (id: string) => tasks.deleteSubtask(ctx, id),
      createProject: (input: Parameters<typeof collab.createProject>[1]) =>
        collab.createProject(ctx, input),
      updateProject: (project: Parameters<typeof collab.updateProject>[1], patch: Parameters<typeof collab.updateProject>[2]) =>
        collab.updateProject(ctx, project, patch),
      archiveProject: (project: Parameters<typeof collab.archiveProject>[1], archived: boolean) =>
        collab.archiveProject(ctx, project, archived),
      deleteProject: (project: Parameters<typeof collab.deleteProject>[1]) =>
        collab.deleteProject(ctx, project),
      addMilestone: (project: Parameters<typeof collab.addMilestone>[1], input: Parameters<typeof collab.addMilestone>[2]) =>
        collab.addMilestone(ctx, project, input),
      toggleMilestone: (project: Parameters<typeof collab.toggleMilestone>[1], milestone: Parameters<typeof collab.toggleMilestone>[2]) =>
        collab.toggleMilestone(ctx, project, milestone),
      deleteMilestone: (id: string) => collab.deleteMilestone(ctx, id),
      saveNote: (input: Parameters<typeof collab.saveNote>[1]) => collab.saveNote(ctx, input),
      deleteNote: (id: string) => collab.deleteNote(ctx, id),
      addProjectComment: (project: Parameters<typeof collab.addProjectComment>[1], body: string) =>
        collab.addProjectComment(ctx, project, body),
      deleteProjectComment: (id: string) => collab.deleteProjectComment(ctx, id),
      saveSnippet: (input: Parameters<typeof collab.saveSnippet>[1]) => collab.saveSnippet(ctx, input),
      deleteSnippet: (id: string) => collab.deleteSnippet(ctx, id),
      saveEvent: (input: Parameters<typeof collab.saveEvent>[1]) => collab.saveEvent(ctx, input),
      deleteEvent: (id: string) => collab.deleteEvent(ctx, id),
      uploadSharedFiles: (input: Parameters<typeof files.uploadSharedFiles>[1]) =>
        files.uploadSharedFiles(ctx, input),
      createFolder: (name: string, parentId: string | null) => files.createFolder(ctx, name, parentId),
      renameFolder: (folder: Parameters<typeof files.renameFolder>[1], name: string) =>
        files.renameFolder(ctx, folder, name),
      deleteFolder: (folder: Parameters<typeof files.deleteFolder>[1]) =>
        files.deleteFolder(ctx, folder, data?.folders ?? [], data?.files ?? []),
      renameFile: (file: Parameters<typeof files.renameFile>[1], name: string) =>
        files.renameFile(ctx, file, name),
      moveFile: (file: Parameters<typeof files.moveFile>[1], folderId: string | null) =>
        files.moveFile(ctx, file, folderId),
      deleteFile: (file: Parameters<typeof files.deleteFile>[1]) => files.deleteFile(ctx, file),
      updateProfile: (profile: Parameters<typeof workspaceService.updateProfile>[1], patch: Parameters<typeof workspaceService.updateProfile>[2]) =>
        workspaceService.updateProfile(ctx, profile, patch),
      updatePreferences: (profile: Parameters<typeof workspaceService.updatePreferences>[1], preferences: Parameters<typeof workspaceService.updatePreferences>[2]) =>
        workspaceService.updatePreferences(ctx, profile, preferences),
      updateWorkspace: (patch: Parameters<typeof workspaceService.updateWorkspace>[2]) =>
        workspaceService.updateWorkspace(ctx, data!.workspace, patch),
      createInvitation: (email: string) =>
        workspaceService.createInvitation(ctx, email, data?.invitations ?? []),
      revokeInvitation: (id: string) => workspaceService.revokeInvitation(ctx, id),
      markNotificationRead: (notification: Parameters<typeof notifications.markNotificationRead>[1]) =>
        notifications.markNotificationRead(ctx, notification),
      markAllNotificationsRead: () => notifications.markAllNotificationsRead(ctx),
      dismissNotification: (id: string) => notifications.dismissNotification(ctx, id),
      githubStatus: github.githubStatus,
      connectGithubToken: (token: string) => github.connectGithubToken(ctx, token),
      startGithubOAuth: github.startGithubOAuth,
      completeGithubOAuth: github.completeGithubOAuth,
      listGithubRepos: github.listGithubRepos,
      fetchGithubRepoDetail: github.fetchGithubRepoDetail,
      addRepository: (repo: Parameters<typeof github.addRepository>[1]) =>
        github.addRepository(ctx, repo, data?.repositories ?? []),
      removeRepository: (repo: Parameters<typeof github.removeRepository>[1]) =>
        github.removeRepository(ctx, repo),
      createAgent: (input: Parameters<typeof agents.createAgent>[1]) =>
        agents.createAgent(ctx, input),
      rotateAgentToken: (agent: Parameters<typeof agents.rotateAgentToken>[1]) =>
        agents.rotateAgentToken(ctx, agent),
      revokeAgentToken: (agent: Parameters<typeof agents.revokeAgentToken>[1]) =>
        agents.revokeAgentToken(ctx, agent),
      updateAgent: (agent: Parameters<typeof agents.updateAgent>[1], patch: Parameters<typeof agents.updateAgent>[2]) =>
        agents.updateAgent(ctx, agent, patch),
      deleteAgent: (agent: Parameters<typeof agents.deleteAgent>[1]) => agents.deleteAgent(ctx, agent),
      listAgentTokens: agents.listAgentTokens,
      disconnectGithub: () => {
        const connection = data?.connections.find((c) => c.userId === ctx.userId) ?? null
        return github.disconnectGithub(ctx, connection?.id ?? null)
      },
    }
  }, [ctx, data])
}

export type Actions = NonNullable<ReturnType<typeof useActions>>
