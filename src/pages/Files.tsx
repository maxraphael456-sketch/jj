import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Archive,
  ArrowLeft,
  ChevronRight,
  Download,
  File as FileIcon,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  Grid2X2,
  Image as ImageIcon,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button, IconButton } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { Menu, MenuItem, MenuSeparator } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Segmented } from '@/components/ui/Controls'
import { useWorkspace } from '@/features/workspace/WorkspaceProvider'
import { useActions } from '@/features/workspace/useActions'
import { useToast } from '@/components/ui/Toast'
import { cn, formatBytes, formatDate, relativeTime } from '@/lib/utils'
import { validateFile } from '@/services/files'
import type { Folder as FolderType, SharedFile } from '@/types/models'

function fileIcon(file: SharedFile) {
  if (file.mimeType.startsWith('image/')) return ImageIcon
  if (file.mimeType === 'application/pdf') return FileText
  if (file.mimeType.includes('zip') || file.mimeType.includes('archive')) return Archive
  if (file.mimeType.includes('sheet') || file.mimeType.includes('csv')) return FileSpreadsheet
  if (/\.(ts|tsx|js|jsx|py|java|cpp|css|html|json|sh|sql|yml|yaml)$/i.test(file.name)) return FileCode2
  return FileIcon
}

function isPreviewableText(file: SharedFile) {
  return (
    file.mimeType.startsWith('text/') ||
    /\.(md|txt|csv|json|ts|tsx|js|jsx|css|html|py|java|cpp|sql|sh|yml|yaml)$/i.test(file.name)
  )
}

function TextPreview({ file }: { file: SharedFile }) {
  const [content, setContent] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    setContent(null)
    setError(false)
    if (!file.url) return
    fetch(file.url)
      .then((response) => {
        if (!response.ok) throw new Error('bad response')
        return response.text()
      })
      .then((text) => {
        if (alive) setContent(text.slice(0, 60_000))
      })
      .catch(() => {
        if (alive) setError(true)
      })
    return () => {
      alive = false
    }
  }, [file.url])

  if (error) {
    return <p className="py-12 text-center text-[11.5px] text-muted">Preview unavailable. Download the file to open it.</p>
  }
  if (content === null) {
    return <div className="skeleton h-72 w-full" />
  }
  return (
    <pre className="scroll-thin max-h-[62vh] overflow-auto rounded-xl border border-white/[0.08] bg-black/30 p-4 font-mono text-[11px] leading-5 text-sub">
      {content}
    </pre>
  )
}

export default function FilesPage() {
  const { data, viewer, profileById, partner } = useWorkspace()
  const actions = useActions()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [folderId, setFolderId] = useState<string | null>(null)
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [uploadOpen, setUploadOpen] = useState(params.get('upload') === '1')
  const [newFolderOpen, setNewFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [renamingFolder, setRenamingFolder] = useState<FolderType | null>(null)
  const [deletingFolder, setDeletingFolder] = useState<FolderType | null>(null)
  const [renamingFile, setRenamingFile] = useState<SharedFile | null>(null)
  const [movingFile, setMovingFile] = useState<SharedFile | null>(null)
  const [moveTarget, setMoveTarget] = useState<string>('')
  const [fileRename, setFileRename] = useState('')
  const [deletingFile, setDeletingFile] = useState<SharedFile | null>(null)
  const [previewFile, setPreviewFile] = useState<SharedFile | null>(null)
  const [busy, setBusy] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [uploadProject, setUploadProject] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const folders = data?.folders ?? []
  const files = data?.files ?? []

  const currentFolder = folders.find((folder) => folder.id === folderId) ?? null
  const folderPath = useMemo(() => {
    const path: FolderType[] = []
    let cursor = currentFolder
    let guard = 0
    while (cursor && guard < 20) {
      path.unshift(cursor)
      cursor = folders.find((folder) => folder.id === cursor?.parentId) ?? null
      guard += 1
    }
    return path
  }, [currentFolder, folders])

  const searching = query.trim().length > 0
  const visibleFiles = useMemo(() => {
    if (searching) {
      const q = query.toLowerCase()
      return files.filter((file) => file.name.toLowerCase().includes(q))
    }
    return files.filter((file) => file.folderId === folderId)
  }, [files, folderId, query, searching])

  const visibleFolders = searching ? [] : folders.filter((folder) => folder.parentId === folderId)

  useEffect(() => {
    if (params.get('upload') === '1') setUploadOpen(true)
  }, [params])

  const closeUpload = () => {
    setUploadOpen(false)
    setPendingFiles([])
    if (params.get('upload')) {
      const copy = new URLSearchParams(params)
      copy.delete('upload')
      setParams(copy, { replace: true })
    }
  }

  const addFiles = (incoming: File[]) => {
    const valid: File[] = []
    for (const file of incoming) {
      try {
        validateFile(file)
        valid.push(file)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'That file is not supported.')
      }
    }
    setPendingFiles((current) => [...current, ...valid].slice(0, 10))
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragActive(false)
    addFiles(Array.from(event.dataTransfer.files ?? []))
  }

  const upload = async () => {
    if (!actions || pendingFiles.length === 0) return
    setBusy(true)
    try {
      await actions.uploadSharedFiles({
        files: pendingFiles,
        folderId,
        projectId: uploadProject || null,
      })
      toast.success(`${pendingFiles.length} file${pendingFiles.length === 1 ? '' : 's'} shared`)
      closeUpload()
      setUploadProject('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setBusy(false)
    }
  }

  const openPreview = (file: SharedFile) => {
    if (!file.url) {
      toast.error('This file has no stored content to preview.')
      return
    }
    setPreviewFile(file)
  }

  const folderCount = (id: string) => files.filter((file) => file.folderId === id).length

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          addFiles(Array.from(event.target.files ?? []))
          event.target.value = ''
          setUploadOpen(true)
        }}
      />
      <PageHeader
        eyebrow="Shared Files"
        title="Everything you keep together."
        description="Documents, sketches, exports and code — private to this workspace and open to both of you."
        actions={
          <>
            <Button variant="secondary" icon={<FolderPlus className="h-3.5 w-3.5" />} onClick={() => { setFolderName(''); setNewFolderOpen(true) }}>
              New folder
            </Button>
            <Button variant="primary" icon={<UploadCloud className="h-3.5 w-3.5" />} onClick={() => { setUploadOpen(true); setPendingFiles([]) }}>
              Upload files
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto text-[11px] no-scrollbar">
          <button onClick={() => setFolderId(null)} className={cn('flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-white/[0.05]', folderId ? 'text-muted' : 'text-ink')}>
            <Folder className="h-3.5 w-3.5" /> All files
          </button>
          {folderPath.map((folder) => (
            <span key={folder.id} className="flex shrink-0 items-center gap-1">
              <ChevronRight className="h-3 w-3 text-muted" />
              <button
                onClick={() => setFolderId(folder.id)}
                className={cn('rounded-md px-1.5 py-1 hover:bg-white/[0.05]', folder.id === folderId ? 'text-ink' : 'text-muted')}
              >
                {folder.name}
              </button>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-[230px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search files" className="h-9 pl-8.5 text-[12px]" />
          </div>
          <Segmented
            value={view}
            onChange={setView}
            size="sm"
            layoutId="files-view"
            options={[
              { value: 'grid', label: '' },
              { value: 'list', label: '' },
            ]}
            className="h-9"
          />
        </div>
      </div>

      {visibleFolders.length > 0 && !searching && (
        <div className="mb-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleFolders.map((folder) => (
            <div
              key={folder.id}
              onClick={() => setFolderId(folder.id)}
              className="group flex cursor-pointer items-center gap-3 rounded-[14px] border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 transition-colors hover:bg-white/[0.055]"
            >
              <Folder className="h-5 w-5 shrink-0 text-[var(--accent)]" strokeWidth={1.6} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-medium text-ink">{folder.name}</p>
                <p className="text-[9.5px] text-muted">{folderCount(folder.id)} {folderCount(folder.id) === 1 ? 'file' : 'files'}</p>
              </div>
              <Menu
                width={170}
                trigger={({ toggle }) => (
                  <button onClick={(event) => { event.stopPropagation(); toggle() }} className="text-muted opacity-0 hover:text-ink group-hover:opacity-100" aria-label="Folder actions">
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                )}
              >
                <MenuItem icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setRenamingFolder(folder); setFolderName(folder.name) }}>Rename folder</MenuItem>
                <MenuSeparator />
                <MenuItem danger icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeletingFolder(folder)}>Delete folder</MenuItem>
              </Menu>
            </div>
          ))}
        </div>
      )}

      {visibleFiles.length === 0 && (!searching ? visibleFolders.length === 0 : true) ? (
        <EmptyState
          icon={<UploadCloud className="h-5 w-5" />}
          title={searching ? 'No files match that search.' : 'Nothing here yet.'}
          description={searching ? 'Try a shorter name, or clear the search to browse folders.' : 'Upload the first file and start your shared library.'}
          action={
            searching ? (
              <Button size="sm" variant="secondary" onClick={() => setQuery('')}>Clear search</Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => setUploadOpen(true)}>Upload a file</Button>
            )
          }
        />
      ) : view === 'grid' ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {visibleFiles.map((file, index) => {
            const Icon = fileIcon(file)
            return (
              <motion.div
                key={file.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.2) }}
                onClick={() => openPreview(file)}
                className="group relative cursor-pointer overflow-hidden rounded-card glass transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.14]"
              >
                <div className="relative flex h-[120px] items-center justify-center overflow-hidden border-b border-white/[0.055] bg-black/20">
                  {file.mimeType.startsWith('image/') && file.url ? (
                    <img src={file.url} alt={file.name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <span className="flex h-10 w-10 items-center justify-center rounded-[12px] border border-white/[0.08] bg-white/[0.04] text-sub">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="text-[8.5px] uppercase tracking-[0.12em] text-muted">{file.name.split('.').pop()?.slice(0, 5)}</span>
                    </div>
                  )}
                  <div className="absolute right-1.5 top-1.5 opacity-0 transition-opacity group-hover:opacity-100" onClick={(event) => event.stopPropagation()}>
                    <Menu
                      width={190}
                      trigger={({ toggle }) => (
                        <button onClick={toggle} className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-white/[0.1] bg-[#0D0E14]/80 text-sub backdrop-blur hover:text-ink" aria-label="File actions">
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      )}
                    >
                      <MenuItem icon={<Download className="h-3.5 w-3.5" />} onClick={() => window.open(file.url ?? '#', '_blank', 'noreferrer')}>Download</MenuItem>
                      <MenuItem icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => { setRenamingFile(file); setFileRename(file.name) }}>Rename</MenuItem>
                      <MenuItem icon={<Folder className="h-3.5 w-3.5" />} onClick={() => { setMovingFile(file); setMoveTarget(file.folderId ?? '') }}>Move to folder</MenuItem>
                      <MenuSeparator />
                      <MenuItem danger icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeletingFile(file)}>Delete</MenuItem>
                    </Menu>
                  </div>
                </div>
                <div className="p-3">
                  <p className="truncate text-[11.5px] font-medium text-ink">{file.name}</p>
                  <p className="mt-0.5 text-[9.5px] text-muted">{formatBytes(file.size)} · {profileById(file.uploadedBy)?.displayName.split(' ')[0]}</p>
                  <p className="mt-1 text-[9px] text-muted">{relativeTime(file.createdAt)}</p>
                </div>
              </motion.div>
            )
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-card glass">
          <div className="hidden grid-cols-[1fr_110px_110px_110px_40px] gap-2 border-b border-white/[0.06] px-4 py-2.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted md:grid">
            <span>Name</span>
            <span>Size</span>
            <span>Uploaded by</span>
            <span>Date</span>
            <span />
          </div>
          {visibleFiles.map((file) => {
            const Icon = fileIcon(file)
            return (
              <div key={file.id} onClick={() => openPreview(file)} className="group flex cursor-pointer items-center gap-3 border-b border-white/[0.045] px-4 py-2.5 last:border-0 hover:bg-white/[0.025]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-white/[0.07] bg-white/[0.035] text-muted">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[11.5px] text-sub">{file.name}</span>
                <span className="hidden w-[110px] text-[10px] text-muted md:block">{formatBytes(file.size)}</span>
                <span className="hidden w-[110px] truncate text-[10px] text-muted md:block">{profileById(file.uploadedBy)?.displayName.split(' ')[0]}</span>
                <span className="hidden w-[110px] text-[10px] text-muted md:block">{formatDate(file.createdAt, 'MMM d, yyyy')}</span>
                <span className="ml-auto text-[10px] text-muted md:hidden">{formatBytes(file.size)}</span>
              </div>
            )
          })}
        </div>
      )}

      {/* Upload modal */}
      <Modal
        open={uploadOpen}
        onClose={closeUpload}
        title="Share files"
        description="Files are stored privately and shared with your partner instantly."
        footer={
          <>
            <Button variant="ghost" onClick={closeUpload} disabled={busy}>Cancel</Button>
            <Button variant="primary" onClick={() => void upload()} loading={busy} disabled={pendingFiles.length === 0}>
              Upload {pendingFiles.length > 0 ? `(${pendingFiles.length})` : ''}
            </Button>
          </>
        }
      >
        <div
          onDragOver={(event) => { event.preventDefault(); setDragActive(true) }}
          onDragLeave={() => setDragActive(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-[16px] border border-dashed px-6 py-10 text-center transition-colors',
            dragActive ? 'border-[var(--accent)] bg-[rgba(var(--accent-rgb),0.07)]' : 'border-white/[0.13] bg-white/[0.02] hover:bg-white/[0.035]',
          )}
        >
          <UploadCloud className={cn('h-6 w-6', dragActive ? 'text-[var(--accent)]' : 'text-muted')} />
          <p className="mt-3 text-[12px] font-medium text-ink">Drop files here, or click to browse</p>
          <p className="mt-1 text-[10.5px] text-muted">Images, PDFs, documents, archives and code · up to 25 MB each</p>
        </div>

        {pendingFiles.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {pendingFiles.map((file, index) => (
              <div key={`${file.name}-${index}`} className="flex items-center gap-2.5 rounded-[10px] border border-white/[0.07] bg-white/[0.03] px-3 py-2">
                <span className="text-[11px] text-sub">{file.type.startsWith('image/') ? '🖼' : '📄'}</span>
                <span className="min-w-0 flex-1 truncate text-[11px] text-sub">{file.name}</span>
                <span className="text-[9.5px] text-muted">{formatBytes(file.size)}</span>
                <button onClick={() => setPendingFiles((current) => current.filter((_, i) => i !== index))} className="text-muted hover:text-danger" aria-label={`Remove ${file.name}`}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-[10px] font-medium text-muted">Folder</p>
            <p className="rounded-[10px] border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-[11px] text-sub">
              {currentFolder?.name ?? 'All files'}
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-[10px] font-medium text-muted">Link to project</p>
            <Select value={uploadProject} onChange={(event) => setUploadProject(event.target.value)} className="h-9 text-[11px]">
              <option value="">No project</option>
              {(data?.projects ?? []).filter((project) => !project.archived).map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </Select>
          </div>
        </div>
      </Modal>

      <Modal
        open={newFolderOpen}
        onClose={() => setNewFolderOpen(false)}
        title="New folder"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewFolderOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!folderName.trim() || busy}
              loading={busy}
              onClick={async () => {
                if (!actions) return
                setBusy(true)
                try {
                  await actions.createFolder(folderName, folderId)
                  setNewFolderOpen(false)
                  setFolderName('')
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not create the folder.')
                } finally {
                  setBusy(false)
                }
              }}
            >
              Create folder
            </Button>
          </>
        }
      >
        <Input value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="Folder name" autoFocus />
      </Modal>

      <Modal
        open={Boolean(renamingFolder)}
        onClose={() => setRenamingFolder(null)}
        title="Rename folder"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenamingFolder(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!folderName.trim() || busy}
              loading={busy}
              onClick={async () => {
                if (!actions || !renamingFolder) return
                setBusy(true)
                try {
                  await actions.renameFolder(renamingFolder, folderName)
                  setRenamingFolder(null)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not rename the folder.')
                } finally {
                  setBusy(false)
                }
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Input value={folderName} onChange={(event) => setFolderName(event.target.value)} autoFocus />
      </Modal>

      <Modal
        open={Boolean(renamingFile)}
        onClose={() => setRenamingFile(null)}
        title="Rename file"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenamingFile(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!fileRename.trim() || busy}
              loading={busy}
              onClick={async () => {
                if (!actions || !renamingFile) return
                setBusy(true)
                try {
                  await actions.renameFile(renamingFile, fileRename)
                  setRenamingFile(null)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not rename the file.')
                } finally {
                  setBusy(false)
                }
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Input value={fileRename} onChange={(event) => setFileRename(event.target.value)} autoFocus />
      </Modal>

      <Modal
        open={Boolean(movingFile)}
        onClose={() => setMovingFile(null)}
        title="Move file"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMovingFile(null)}>Cancel</Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={async () => {
                if (!actions || !movingFile) return
                setBusy(true)
                try {
                  await actions.moveFile(movingFile, moveTarget || null)
                  setMovingFile(null)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not move the file.')
                } finally {
                  setBusy(false)
                }
              }}
            >
              Move
            </Button>
          </>
        }
      >
        <Select value={moveTarget} onChange={(event) => setMoveTarget(event.target.value)}>
          <option value="">All files (root)</option>
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>{folder.name}</option>
          ))}
        </Select>
      </Modal>

      <Modal
        open={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        title={previewFile?.name}
        description={previewFile ? `${formatBytes(previewFile.size)} · uploaded by ${profileById(previewFile.uploadedBy)?.displayName ?? 'a member'} · ${formatDate(previewFile.createdAt)}` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreviewFile(null)}>Close</Button>
            {previewFile?.url && (
              <Button variant="secondary" icon={<Download className="h-3.5 w-3.5" />} onClick={() => window.open(previewFile.url ?? '#', '_blank', 'noreferrer')}>
                Download
              </Button>
            )}
          </>
        }
      >
        {previewFile && (
          previewFile.mimeType.startsWith('image/') ? (
            <img src={previewFile.url ?? ''} alt={previewFile.name} className="max-h-[62vh] w-full rounded-xl object-contain" />
          ) : previewFile.mimeType === 'application/pdf' ? (
            <iframe src={previewFile.url ?? ''} title={previewFile.name} className="h-[62vh] w-full rounded-xl border border-white/[0.08] bg-white" />
          ) : isPreviewableText(previewFile) ? (
            <TextPreview file={previewFile} />
          ) : (
            <div className="py-12 text-center">
              <FileIcon className="mx-auto h-7 w-7 text-muted" />
              <p className="mt-3 text-[12px] text-sub">No inline preview for this file type.</p>
              <p className="mt-1 text-[10.5px] text-muted">Download it to open in the right app.</p>
            </div>
          )
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingFile)}
        onClose={() => setDeletingFile(null)}
        title="Delete this file?"
        description="It is removed from the shared library and storage for both of you."
        confirmLabel="Delete file"
        loading={busy}
        onConfirm={async () => {
          if (!actions || !deletingFile) return
          setBusy(true)
          try {
            await actions.deleteFile(deletingFile)
            toast.success('File deleted')
            setDeletingFile(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not delete the file.')
          } finally {
            setBusy(false)
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingFolder)}
        onClose={() => setDeletingFolder(null)}
        title="Delete this folder?"
        description="Files inside are kept and moved to the root. Only the folder is removed."
        confirmLabel="Delete folder"
        loading={busy}
        onConfirm={async () => {
          if (!actions || !deletingFolder) return
          setBusy(true)
          try {
            await actions.deleteFolder(deletingFolder)
            setDeletingFolder(null)
            if (folderId === deletingFolder.id) setFolderId(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not delete the folder.')
          } finally {
            setBusy(false)
          }
        }}
      />
    </div>
  )
}
