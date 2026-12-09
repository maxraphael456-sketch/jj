import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  Edit3,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  MoreHorizontal,
  Bot,
  Paperclip,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react'
import { format } from 'date-fns'
import { Avatar } from '@/components/ui/Avatar'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useActions } from '@/features/workspace/useActions'
import { useToast } from '@/components/ui/Toast'
import { cn, formatBytes, formatTime, relativeTime } from '@/lib/utils'
import { validateFile } from '@/services/files'
import {
  applyMention,
  mentionParts,
  mentionQueryAt,
  mentionTargets,
  type MentionQuery,
} from '@/lib/mentions'
import type { Agent, Message, MessageAttachment } from '@/types/models'

const EMOJIS = [
  '🙂', '😌', '😄', '😅', '😍', '😘', '🤍', '✨',
  '🌙', '☕', '🍷', '🥂', '🌿', '🌊', '🔥', '💜',
  '😂', '🥹', '😭', '😮', '😴', '🤔', '🫶', '👀',
  '✅', '💡', '📌', '📎', '📷', '🎧', '💻', '⌨️',
  '🚀', '🎨', '🧠', '🪄', '📝', '📚', '🗓️', '⏳',
  '👋', '🙌', '👏', '🤝', '💪', '🫡', '🫂', '💫',
]

function dayLabel(iso: string) {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (sameDay(date, today)) return 'Today'
  if (sameDay(date, yesterday)) return 'Yesterday'
  return format(date, 'EEEE, MMMM d')
}

export default function MessagesPage() {
  const { data, viewer, partner, partnerOnline, partnerTyping, sendTyping } = useWorkspace()
  const actions = useActions()
  const toast = useToast()
  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [editing, setEditing] = useState<Message | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [sending, setSending] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Message | null>(null)
  const [lightbox, setLightbox] = useState<MessageAttachment | null>(null)
  const [mobileInfo, setMobileInfo] = useState(false)
  const [nearBottom, setNearBottom] = useState(true)
  const [showJump, setShowJump] = useState(false)
  const [mention, setMention] = useState<MentionQuery | null>(null)
  const [mentionIndex, setMentionIndex] = useState(0)

  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const lastTyping = useRef(0)

  const messages = useMemo(() => {
    const all = [...(data?.messages ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    if (!query.trim()) return all
    const q = query.toLowerCase()
    return all.filter((m) => m.body.toLowerCase().includes(q))
  }, [data?.messages, query])

  const attachmentsFor = (messageId: string) =>
    (data?.attachments ?? []).filter((a) => a.messageId === messageId)

  const unreadIncoming = (data?.messages ?? []).filter(
    (m) => m.senderId !== viewer?.id && !m.readAt && !m.deletedAt,
  ).length

  // Mark incoming messages as read while the conversation is open.
  useEffect(() => {
    if (!actions || !data || unreadIncoming === 0 || editing) return
    if (document.visibilityState !== 'visible') return
    const timer = window.setTimeout(() => {
      void actions.markConversationRead(data.messages)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [unreadIncoming, actions, data, editing])

  useEffect(() => {
    const onFocus = () => {
      if (actions && data && unreadIncoming > 0) void actions.markConversationRead(data.messages)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [actions, data, unreadIncoming])

  useEffect(() => {
    if (nearBottom) bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, partnerTyping, nearBottom])

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto'
      inputRef.current.style.height = `${Math.min(160, inputRef.current.scrollHeight)}px`
    }
  }, [draft])

  useEffect(() => {
    if (editing) {
      setDraft(editing.body)
      inputRef.current?.focus()
    }
  }, [editing])

  if (!data || !viewer) return null

  const conversationMessages = messages

  const onScroll = () => {
    const node = scrollRef.current
    if (!node) return
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight
    setNearBottom(distance < 120)
    setShowJump(distance > 400)
  }

  const jumpToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    setNearBottom(true)
  }

  const notifyTyping = () => {
    const now = Date.now()
    if (now - lastTyping.current > 1800) {
      lastTyping.current = now
      sendTyping()
    }
  }

  const insertEmoji = (emoji: string) => {
    const element = inputRef.current
    if (!element) {
      setDraft((value) => value + emoji)
      return
    }
    const start = element.selectionStart
    const end = element.selectionEnd
    const next = draft.slice(0, start) + emoji + draft.slice(end)
    setDraft(next)
    setEmojiOpen(false)
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  const pickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? [])
    const valid: File[] = []
    for (const file of picked) {
      try {
        validateFile(file)
        valid.push(file)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'That file is not supported.')
      }
    }
    setFiles((current) => [...current, ...valid].slice(0, 5))
    event.target.value = ''
  }

  const agents: Agent[] = data?.agents ?? []
  const targets = useMemo(
    () => mentionTargets(data?.profiles ?? [], agents),
    [data?.profiles, agents],
  )
  const suggestions = useMemo(() => {
    if (!mention) return []
    const q = mention.query
    return targets
      .filter((target) => !q || target.handle.startsWith(q) || target.name.toLowerCase().includes(q))
      .slice(0, 6)
  }, [mention, targets])

  const agentById = (id: string | null | undefined) =>
    id ? agents.find((agent) => agent.id === id) ?? null : null

  const pickMention = (handle: string) => {
    if (!mention) return
    const next = applyMention(draft, mention, handle)
    setDraft(next.text)
    setMention(null)
    setMentionIndex(0)
    requestAnimationFrame(() => {
      const node = inputRef.current
      if (!node) return
      node.focus()
      node.setSelectionRange(next.caret, next.caret)
    })
  }

  const syncMention = (value: string, caret: number) => {
    setMention(mentionQueryAt(value, caret))
    setMentionIndex(0)
  }

  const send = async () => {
    if (!actions) return
    if (!draft.trim() && files.length === 0) return
    setSending(true)
    try {
      if (editing) {
        await actions.editMessage(editing.id, draft)
        setEditing(null)
        setDraft('')
      } else {
        await actions.sendMessage({ body: draft, replyToId: replyTo?.id ?? null, attachments: files })
        setDraft('')
        setReplyTo(null)
        setFiles([])
        setNearBottom(true)
      }
      setEmojiOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the message.')
    } finally {
      setSending(false)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mention && suggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setMentionIndex((index) => (index + 1) % suggestions.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setMentionIndex((index) => (index - 1 + suggestions.length) % suggestions.length)
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        pickMention(suggestions[mentionIndex].handle)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setMention(null)
        return
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
    if (event.key === 'Escape') {
      if (editing) {
        setEditing(null)
        setDraft('')
      }
      setEmojiOpen(false)
    }
  }

  const lastOwnMessage = [...conversationMessages].reverse().find((m) => m.senderId === viewer.id && !m.deletedAt)
  const partnerAttachments = (data.attachments ?? []).filter(
    (a) => conversationMessages.some((m) => m.id === a.messageId),
  )

  const scrollToMessage = (id: string) => {
    const element = document.getElementById(`message-${id}`)
    element?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    element?.animate(
      [
        { backgroundColor: 'rgba(155,135,245,0.18)' },
        { backgroundColor: 'transparent' },
      ],
      { duration: 1600, easing: 'ease-out' },
    )
  }

  // Group by day for separators.
  let lastDay = ''

  return (
    <div className="grid h-[calc(100dvh-150px)] min-h-[520px] grid-cols-1 gap-3 lg:h-[calc(100dvh-112px)] lg:grid-cols-[278px_1fr]">
      {/* Conversation side panel */}
      <aside className="hidden min-h-0 flex-col gap-3 lg:flex">
        <div className="rounded-card glass p-4">
          <div className="flex flex-col items-center py-3 text-center">
            <Avatar profile={partner} size={64} online={partnerOnline} />
            <p className="mt-3 text-[14px] font-semibold text-ink">{partner?.displayName ?? 'Your partner'}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{partner?.title ?? 'Member'}</p>
            <div className="mt-2 flex items-center gap-1.5">
              <span className={cn('h-1.5 w-1.5 rounded-full', partnerOnline ? 'bg-success' : 'bg-muted')} />
              <span className="text-[10px] text-sub">
                {partnerOnline ? 'Online now' : partner?.lastSeenAt ? `Last seen ${relativeTime(partner.lastSeenAt)}` : 'Away'}
              </span>
            </div>
            <div className="mt-4 flex w-full items-center justify-center gap-2 rounded-[11px] border border-white/[0.07] bg-white/[0.025] px-3 py-2">
              <MessageSquare className="h-3 w-3 text-[var(--accent)]" />
              <span className="text-[10px] text-muted">One private conversation</span>
            </div>
          </div>
          <div className="mt-2 h-px bg-white/[0.06]" />
          <div className="mt-3 space-y-1.5 text-[10.5px]">
            <div className="flex items-center justify-between px-1 py-1">
              <span className="text-muted">Messages</span>
              <span className="font-medium text-ink">{data.messages.length}</span>
            </div>
            <Link to="/files" className="flex items-center justify-between rounded-[8px] px-1 py-1 text-muted transition-colors hover:bg-white/[0.04] hover:text-ink">
              <span>Shared files</span>
              <span className="font-medium">{data.files.length}</span>
            </Link>
            <div className="flex items-center justify-between px-1 py-1">
              <span className="text-muted">Attachments</span>
              <span className="font-medium text-ink">{partnerAttachments.length}</span>
            </div>
          </div>
        </div>

        <div className="rounded-card glass p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-ink">In this conversation</p>
            <Search className="h-3 w-3 text-muted" />
          </div>
          <div className="mt-2.5 space-y-1">
            {[...conversationMessages].reverse().slice(0, 4).map((message) => (
              <button
                key={message.id}
                onClick={() => scrollToMessage(message.id)}
                className="w-full truncate rounded-[7px] px-1 py-1 text-left text-[10px] text-muted transition-colors hover:bg-white/[0.035] hover:text-sub"
              >
                {message.deletedAt ? 'Message deleted' : message.body || 'Attachment'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-auto rounded-[13px] border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
          <p className="text-[10px] leading-4 text-muted">
            Messages are stored privately and synced in realtime. Only the members of this workspace can read
            them.
          </p>
        </div>
      </aside>

      {/* Chat */}
      <section className="relative flex min-h-0 flex-col overflow-hidden rounded-card glass">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.065] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link to="/" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white/[0.05] hover:text-ink lg:hidden">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Avatar profile={partner} size={35} online={partnerOnline} />
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-semibold text-ink">{partner?.displayName ?? 'Conversation'}</p>
              <p className="flex items-center gap-1.5 text-[9.5px] text-muted">
                {partnerTyping ? (
                  <span className="flex items-center gap-1 text-[var(--accent)]">
                    <span className="flex gap-0.5">
                      <span className="h-1 w-1 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:-0.2s]" />
                      <span className="h-1 w-1 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:-0.1s]" />
                      <span className="h-1 w-1 animate-bounce rounded-full bg-[var(--accent)]" />
                    </span>
                    typing…
                  </span>
                ) : partnerOnline ? (
                  <>
                    <span className="h-1.5 w-1.5 rounded-full bg-success" /> Online now
                  </>
                ) : (
                  'Private conversation'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {searchOpen ? (
              <div className="flex items-center gap-1.5 rounded-[9px] border border-white/[0.09] bg-white/[0.04] pl-2.5">
                <Search className="h-3 w-3 text-muted" />
                <input
                  autoFocus
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search this conversation"
                  className="h-8 w-[140px] bg-transparent text-[11px] text-ink outline-none placeholder:text-muted sm:w-[190px]"
                />
                <button
                  onClick={() => {
                    setSearchOpen(false)
                    setQuery('')
                  }}
                  className="mr-1 flex h-5 w-5 items-center justify-center rounded text-muted hover:text-ink"
                  aria-label="Close search"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <IconButton label="Search messages" onClick={() => setSearchOpen(true)}>
                <Search className="h-[16px] w-[16px]" />
              </IconButton>
            )}
            <button
              onClick={() => setMobileInfo((value) => !value)}
              className="flex h-9 w-9 items-center justify-center rounded-[11px] text-sub hover:bg-white/[0.06] hover:text-ink lg:hidden"
              aria-label="Conversation details"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </div>
        </header>

        {query && (
          <div className="flex items-center justify-between border-b border-white/[0.05] bg-white/[0.025] px-4 py-1.5 text-[10px] text-muted">
            <span>{messages.length} match{messages.length === 1 ? '' : 'es'} for “{query}”</span>
            <button onClick={() => setQuery('')} className="text-sub hover:text-ink">Clear</button>
          </div>
        )}

        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="scroll-thin min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
        >
          {conversationMessages.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" />}
                title={query ? 'No messages found' : 'Your conversation starts here.'}
                description={
                  query
                    ? 'Try a different word or clear the search.'
                    : 'Say something small. This space is only ever read by the two of you.'
                }
                compact
                className="w-full max-w-[380px] border-0 bg-transparent"
              />
            </div>
          ) : (
            <div className="mx-auto max-w-[760px]">
              {conversationMessages.map((message) => {
                const agent = agentById(message.agentId)
                const mine = !agent && message.senderId === viewer.id
                const author = data.profiles.find((p) => p.id === message.senderId)
                const attachments = attachmentsFor(message.id)
                const replied = message.replyToId
                  ? data.messages.find((m) => m.id === message.replyToId)
                  : null
                const day = dayLabel(message.createdAt)
                const showDay = day !== lastDay
                lastDay = day

                return (
                  <div key={message.id} id={`message-${message.id}`}>
                    {showDay && (
                      <div className="my-4 flex items-center gap-3 first:mt-1">
                        <div className="h-px flex-1 bg-white/[0.055]" />
                        <span className="rounded-full border border-white/[0.06] bg-white/[0.025] px-2.5 py-0.5 text-[9px] font-medium uppercase tracking-[0.1em] text-muted">
                          {day}
                        </span>
                        <div className="h-px flex-1 bg-white/[0.055]" />
                      </div>
                    )}
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className={cn('group mb-2 flex gap-2.5', mine ? 'flex-row-reverse' : 'flex-row')}
                    >
                      {agent ? (
                        <Avatar name={agent.name} size={26} className="mt-auto" />
                      ) : (
                        <Avatar profile={author} size={26} className="mt-auto" />
                      )}
                      <div className={cn('flex max-w-[82%] flex-col sm:max-w-[74%]', mine ? 'items-end' : 'items-start')}>
                        {!mine && (
                          <span className="mb-1 flex items-center gap-1.5 px-1 text-[9.5px] font-medium text-muted">
                            {agent ? agent.name : author?.displayName.split(' ')[0]}
                            {agent && (
                              <span className="flex items-center gap-0.5 rounded-full border border-white/[0.1] bg-white/[0.05] px-1.5 py-[1px] text-[8.5px] uppercase tracking-[0.08em] text-sub">
                                <Bot className="h-2.5 w-2.5" /> agent
                              </span>
                            )}
                          </span>
                        )}
                        <div
                          className={cn(
                            'relative rounded-[16px] border px-3.5 py-2.5 text-[12.5px] leading-[1.55] shadow-sm transition-colors',
                            mine
                              ? 'rounded-br-[6px] border-[rgba(var(--accent-rgb),0.22)] bg-[rgba(var(--accent-rgb),0.145)] text-ink'
                              : 'rounded-bl-[6px] border-white/[0.07] bg-white/[0.055] text-ink/95',
                            message.deletedAt && 'italic text-muted',
                          )}
                        >
                          {replied && !message.deletedAt && (
                            <button
                              onClick={() => scrollToMessage(replied.id)}
                              className={cn(
                                'mb-2 flex w-full flex-col gap-0.5 rounded-[9px] border-l-2 px-2.5 py-1.5 text-left text-[10.5px] transition-colors',
                                mine
                                  ? 'border-[var(--accent)] bg-black/15 hover:bg-black/25'
                                  : 'border-sky/70 bg-black/15 hover:bg-black/25',
                              )}
                            >
                              <span className="font-medium text-sub">
                                {replied.agentId
                                  ? agentById(replied.agentId)?.name ?? 'Agent'
                                  : data.profiles.find((p) => p.id === replied.senderId)?.displayName.split(' ')[0]}
                              </span>
                              <span className="line-clamp-2 text-muted">{replied.body || 'Attachment'}</span>
                            </button>
                          )}
                          {message.deletedAt ? (
                            <span className="text-[11.5px]">This message was deleted.</span>
                          ) : (
                            <>
                              {message.body && (
                                <p className="whitespace-pre-wrap break-words">
                                  {mentionParts(message.body, targets).map((part, index) =>
                                    part.target ? (
                                      <span
                                        key={index}
                                        className="rounded-[4px] bg-[rgba(var(--accent-rgb),0.16)] px-1 font-medium text-ink"
                                        title={part.target.kind === 'agent' ? 'Agent' : 'Member'}
                                      >
                                        {part.text}
                                      </span>
                                    ) : (
                                      <span key={index}>{part.text}</span>
                                    ),
                                  )}
                                </p>
                              )}
                              {attachments.length > 0 && (
                                <div className={cn('mt-2 grid gap-1.5', attachments.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
                                  {attachments.map((attachment) =>
                                    attachment.mimeType.startsWith('image/') && attachment.url ? (
                                      <button
                                        key={attachment.id}
                                        onClick={() => setLightbox(attachment)}
                                        className="overflow-hidden rounded-[10px] border border-white/[0.1]"
                                      >
                                        <img
                                          src={attachment.url}
                                          alt={attachment.fileName}
                                          className="max-h-[220px] w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                                          loading="lazy"
                                        />
                                      </button>
                                    ) : (
                                      <a
                                        key={attachment.id}
                                        href={attachment.url ?? '#'}
                                        download={attachment.fileName}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex items-center gap-2 rounded-[10px] border border-white/[0.09] bg-black/15 px-2.5 py-2 hover:bg-black/25"
                                      >
                                        <FileText className="h-4 w-4 shrink-0 text-muted" />
                                        <span className="min-w-0 flex-1">
                                          <span className="block truncate text-[10.5px] font-medium text-ink">{attachment.fileName}</span>
                                          <span className="block text-[9px] text-muted">{formatBytes(attachment.fileSize)}</span>
                                        </span>
                                        <Download className="h-3 w-3 text-muted" />
                                      </a>
                                    ),
                                  )}
                                </div>
                              )}
                            </>
                          )}
                          <div className={cn('mt-1 flex items-center gap-1.5 text-[9px] text-muted', mine ? 'justify-end' : '')}>
                            {message.editedAt && !message.deletedAt && <span className="italic">edited</span>}
                            <span>{formatTime(message.createdAt)}</span>
                            {mine && lastOwnMessage?.id === message.id && !message.deletedAt && (
                              <span className="flex items-center gap-0.5">
                                {message.readAt ? (
                                  <>
                                    <CheckCheck className="h-3 w-3 text-[var(--accent)]" />
                                    <span>Seen</span>
                                  </>
                                ) : (
                                  <>
                                    <Check className="h-3 w-3" />
                                    <span>Sent</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>

                          {/* Hover actions */}
                          {!message.deletedAt && (
                            <div
                              className={cn(
                                'absolute -top-3 flex items-center gap-0.5 rounded-lg border border-white/[0.09] bg-[#14151C] p-0.5 opacity-0 shadow-lg transition-opacity group-hover:opacity-100',
                                mine ? 'right-0 -translate-y-0' : 'left-0',
                              )}
                            >
                              <button
                                onClick={() => {
                                  setReplyTo(message)
                                  setEditing(null)
                                  setDraft('')
                                  inputRef.current?.focus()
                                }}
                                className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-white/[0.08] hover:text-ink"
                                aria-label="Reply"
                              >
                                <Reply className="h-3 w-3" />
                              </button>
                              {mine && (
                                <>
                                  <button
                                    onClick={() => {
                                      setEditing(message)
                                      setReplyTo(null)
                                    }}
                                    className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-white/[0.08] hover:text-ink"
                                    aria-label="Edit message"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                  </button>
                                  <button
                                    onClick={() => setDeleteTarget(message)}
                                    className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-danger/15 hover:text-danger"
                                    aria-label="Delete message"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  </div>
                )
              })}

              {partnerTyping && (
                <div className="mb-2 flex items-center gap-2 pl-9">
                  <div className="flex items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.04] px-2.5 py-1.5">
                    <span className="h-1 w-1 animate-bounce rounded-full bg-sub [animation-delay:-0.2s]" />
                    <span className="h-1 w-1 animate-bounce rounded-full bg-sub [animation-delay:-0.1s]" />
                    <span className="h-1 w-1 animate-bounce rounded-full bg-sub" />
                  </div>
                  <span className="text-[9px] text-muted">{partner?.displayName.split(' ')[0]} is typing</span>
                </div>
              )}
              <div ref={bottomRef} className="h-1" />
            </div>
          )}
        </div>

        <AnimatePresence>
          {showJump && (
            <motion.button
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              onClick={jumpToBottom}
              className="absolute bottom-[92px] right-4 flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#15161D] px-3 py-1.5 text-[10px] text-sub shadow-lg hover:text-ink"
            >
              Jump to latest
            </motion.button>
          )}
        </AnimatePresence>

        {/* Composer */}
        <div className="shrink-0 border-t border-white/[0.06] bg-black/15 p-3 sm:p-4">
          <div className="relative mx-auto max-w-[760px]">
            <AnimatePresence>
              {mention && suggestions.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  className="absolute bottom-[calc(100%+6px)] left-0 z-30 w-[280px] overflow-hidden rounded-[13px] border border-white/[0.1] bg-[#14151C] p-1 shadow-modal"
                >
                  <p className="px-2 py-1.5 text-[9px] uppercase tracking-[0.1em] text-muted">Assign or mention</p>
                  {suggestions.map((target, index) => (
                    <button
                      key={`${target.kind}-${target.id}`}
                      onMouseDown={(event) => {
                        event.preventDefault()
                        pickMention(target.handle)
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-[9px] px-2 py-1.5 text-left transition-colors',
                        index === mentionIndex ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]',
                      )}
                    >
                      {target.kind === 'agent' ? <Bot className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Avatar name={target.name} size={18} />}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11.5px] font-medium text-ink">@{target.handle}</span>
                        <span className="block truncate text-[9.5px] text-muted">
                          {target.name}
                          {target.kind === 'agent' ? ' · agent' : ''}
                        </span>
                      </span>
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>
              {(replyTo || editing) && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mb-2 flex items-center gap-2 rounded-[10px] border border-white/[0.07] bg-white/[0.035] px-3 py-2">
                    {editing ? <Edit3 className="h-3 w-3 text-[var(--accent)]" /> : <Reply className="h-3 w-3 text-[var(--accent)]" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-[9.5px] font-medium uppercase tracking-wide text-[var(--accent)]">
                        {editing
                          ? 'Editing message'
                          : `Replying to ${
                              replyTo?.agentId
                                ? agentById(replyTo.agentId)?.name ?? 'Agent'
                                : data.profiles.find((p) => p.id === replyTo?.senderId)?.displayName.split(' ')[0]
                            }`}
                      </p>
                      <p className="truncate text-[10.5px] text-muted">{(editing ?? replyTo)?.body || 'Attachment'}</p>
                    </div>
                    <button
                      onClick={() => {
                        setReplyTo(null)
                        setEditing(null)
                        setDraft('')
                      }}
                      className="text-muted hover:text-ink"
                      aria-label="Cancel"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {files.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {files.map((file, index) => (
                  <span key={`${file.name}-${index}`} className="flex items-center gap-1.5 rounded-[8px] border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[10px] text-sub">
                    {file.type.startsWith('image/') ? <ImageIcon className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                    <span className="max-w-[140px] truncate">{file.name}</span>
                    <span className="text-muted">{formatBytes(file.size)}</span>
                    <button onClick={() => setFiles((current) => current.filter((_, i) => i !== index))} className="text-muted hover:text-danger" aria-label={`Remove ${file.name}`}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="relative flex items-end gap-1.5 rounded-[16px] border border-white/[0.1] bg-white/[0.05] p-1.5 pl-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors focus-within:border-[rgba(var(--accent-rgb),0.4)] focus-within:bg-white/[0.065]">
              <input ref={fileInputRef} type="file" multiple hidden onChange={pickFiles} />
              <IconButton label="Attach a file" onClick={() => fileInputRef.current?.click()} className="mb-0.5 h-8 w-8 shrink-0">
                <Paperclip className="h-4 w-4" />
              </IconButton>
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value)
                  syncMention(event.target.value, event.target.selectionStart ?? event.target.value.length)
                  notifyTyping()
                }}
                onKeyUp={(event) => {
                  if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') {
                    const node = event.currentTarget
                    syncMention(node.value, node.selectionStart ?? node.value.length)
                  }
                }}
                onBlur={() => setMention(null)}
                onKeyDown={onKeyDown}
                rows={1}
                placeholder={`Message ${partner?.displayName.split(' ')[0] ?? 'your partner'}…`}
                className="max-h-[160px] min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[12.5px] leading-5 text-ink outline-none placeholder:text-muted scroll-thin"
              />
              <div className="mb-0.5 flex shrink-0 items-center gap-0.5">
                <div className="relative">
                  <IconButton label="Emoji" onClick={() => setEmojiOpen((value) => !value)} className="h-8 w-8">
                    <Smile className="h-4 w-4" />
                  </IconButton>
                  <AnimatePresence>
                    {emojiOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.99 }}
                        className="absolute bottom-[46px] right-0 z-20 w-[268px] rounded-[14px] border border-white/[0.1] bg-[#14151C] p-2 shadow-modal"
                      >
                        <div className="grid grid-cols-8 gap-0.5">
                          {EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              onClick={() => insertEmoji(emoji)}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-[15px] hover:bg-white/[0.08]"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <button
                  onClick={() => void send()}
                  disabled={sending || (!draft.trim() && files.length === 0)}
                  className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--accent)] text-[#0B0910] transition-all hover:brightness-110 active:scale-95 disabled:opacity-35"
                  aria-label={editing ? 'Save edit' : 'Send message'}
                >
                  {sending ? (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#0B0910] border-t-transparent" />
                  ) : editing ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
            <p className="mt-1.5 px-1 text-[9px] text-muted">
              Enter to send · Shift + Enter for a new line · files up to 25 MB
            </p>
          </div>
        </div>
      </section>

      <AnimatePresence>
        {mobileInfo && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="fixed inset-x-3 bottom-[74px] z-40 rounded-[16px] border border-white/[0.1] bg-[#111218]/97 p-4 shadow-modal backdrop-blur-xl lg:hidden"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-ink">Conversation details</span>
              <button onClick={() => setMobileInfo(false)} className="text-muted"><X className="h-3.5 w-3.5" /></button>
            </div>
            <div className="mt-2.5 space-y-1 text-[10.5px]">
              <div className="flex justify-between text-muted"><span>Messages</span><span className="text-ink">{data.messages.length}</span></div>
              <div className="flex justify-between text-muted"><span>Attachments</span><span className="text-ink">{data.attachments.length}</span></div>
              <div className="flex justify-between text-muted"><span>Partner status</span><span className={partnerOnline ? 'text-success' : 'text-muted'}>{partnerOnline ? 'Online' : 'Away'}</span></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this message?"
        description="It disappears from the conversation for both of you."
        confirmLabel="Delete message"
        onConfirm={async () => {
          if (!actions || !deleteTarget) return
          try {
            await actions.deleteMessage(deleteTarget.id)
            setDeleteTarget(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not delete the message.')
          }
        }}
      />

      <Modal
        open={Boolean(lightbox)}
        onClose={() => setLightbox(null)}
        title={lightbox?.fileName}
        size="lg"
      >
        {lightbox?.url && <img src={lightbox.url} alt={lightbox.fileName} className="max-h-[70vh] w-full rounded-xl object-contain" />}
        {lightbox && (
          <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
            <span>{formatBytes(lightbox.fileSize)}</span>
            <a href={lightbox.url ?? '#'} download={lightbox.fileName} className="flex items-center gap-1 text-sub hover:text-ink">
              <Download className="h-3 w-3" /> Download
            </a>
          </div>
        )}
      </Modal>
    </div>
  )
}
