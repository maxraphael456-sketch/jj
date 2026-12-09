import { adapter } from '@/data'
import type { AppNotification } from '@/types/models'
import type { ActionContext } from './common'

export async function markNotificationRead(_ctx: ActionContext, notification: AppNotification) {
  if (notification.readAt) return
  await adapter.update('notifications', notification.id, { readAt: new Date().toISOString() })
}

export async function markAllNotificationsRead(ctx: ActionContext) {
  const now = new Date().toISOString()
  // The RLS policy keeps this scoped to the signed-in member.
  const { supabase } = await import('@/lib/supabase')
  await supabase!
    .from('notifications')
    .update({ read_at: now })
    .eq('workspace_id', ctx.workspaceId)
    .eq('user_id', ctx.userId)
    .is('read_at', null)
  await ctx.refresh(true)
}

export async function dismissNotification(_ctx: ActionContext, notificationId: string) {
  await adapter.remove('notifications', notificationId)
}
