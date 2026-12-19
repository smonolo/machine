'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowUp,
  ChevronRight,
  Download,
  FileText,
  Folder,
  RefreshCw,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  formatBytes,
  formatTimestamp,
  splitPathBreadcrumbs,
} from '@/lib/format'
import type { DirectoryListing, FilePreview } from '@/lib/types'

export function FileExplorer() {
  const [listing, setListing] = useState<DirectoryListing | null>(null)
  const [currentPath, setCurrentPath] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [preview, setPreview] = useState<FilePreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const loadDirectory = useCallback(async (path: string) => {
    setLoading(true)
    setError(null)
    try {
      const qs = path ? `?path=${encodeURIComponent(path)}` : ''
      const res = await fetch(`/api/fs/list${qs}`, { cache: 'no-store' })
      if (!res.ok) {
        let message = `HTTP ${res.status}`
        try {
          const json = (await res.json()) as { error?: string }
          if (json.error) message = json.error
        } catch {}
        setError(message)
        return
      }
      const data = (await res.json()) as DirectoryListing
      setListing(data)
      setCurrentPath(data.path)
    } catch {
      setError('Failed to list directory')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDirectory('')
  }, [loadDirectory])

  useEffect(() => {
    if (!preview && !previewLoading && !previewError) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreview(null)
        setPreviewError(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [preview, previewLoading, previewError])

  const openPreview = useCallback(async (path: string) => {
    setPreviewLoading(true)
    setPreviewError(null)
    setPreview(null)
    try {
      const res = await fetch(`/api/fs/read?path=${encodeURIComponent(path)}`, {
        cache: 'no-store',
      })
      if (!res.ok) {
        let message = `HTTP ${res.status}`
        try {
          const json = (await res.json()) as { error?: string }
          if (json.error) message = json.error
        } catch {}
        setPreviewError(message)
        return
      }
      const data = (await res.json()) as FilePreview
      setPreview(data)
    } catch {
      setPreviewError('Failed to read file')
    } finally {
      setPreviewLoading(false)
    }
  }, [])

  const crumbs = listing ? splitPathBreadcrumbs(listing.path) : []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Files
          </h1>
          <p className="text-[12.5px] text-muted">
            Browse allowed directories, preview text files, and download safely.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {listing?.parent ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadDirectory(listing.parent!)}
            >
              <ArrowUp className="size-3.5" /> Up
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDirectory(currentPath)}
          >
            <RefreshCw className="size-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {listing?.allowedRoots && listing.allowedRoots.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11.5px] text-muted">Roots:</span>
          {listing.allowedRoots.map(root => (
            <Button
              key={root}
              variant={listing.path === root ? 'secondary' : 'outline'}
              size="xs"
              className="font-mono"
              onClick={() => void loadDirectory(root)}
            >
              {root}
            </Button>
          ))}
        </div>
      ) : null}

      {error ? (
        <div className="flex items-start gap-2.5 rounded-[0.875rem] border border-danger/25 bg-danger-bg px-4 py-3 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-4 py-2.5 font-mono text-[12px]">
          {crumbs.length > 0 ? (
            crumbs.map((crumb, idx) => (
              <span key={crumb.path} className="inline-flex items-center gap-1">
                {idx > 0 ? (
                  <ChevronRight className="size-3 text-placeholder" />
                ) : null}
                <button
                  type="button"
                  className="rounded px-1 py-0.5 text-fg hover:bg-surface-muted"
                  onClick={() => void loadDirectory(crumb.path)}
                >
                  {crumb.label}
                </button>
              </span>
            ))
          ) : (
            <span className="text-muted">Loading...</span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5 text-right">Size</th>
                <th className="px-4 py-2.5">Modified</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    Loading directory...
                  </td>
                </tr>
              ) : listing && listing.entries.length > 0 ? (
                listing.entries.map(entry => (
                  <tr key={entry.path} className="hover:bg-surface-hover">
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 font-mono text-fg hover:underline"
                        onClick={() => {
                          if (entry.isDir) {
                            void loadDirectory(entry.path)
                          } else {
                            void openPreview(entry.path)
                          }
                        }}
                      >
                        {entry.isDir ? (
                          <Folder className="size-4 shrink-0 text-brand" />
                        ) : (
                          <FileText className="size-4 shrink-0 text-muted" />
                        )}
                        {entry.name}
                      </button>
                    </td>
                    <td className="px-4 py-2 font-mono text-[11.5px] text-muted">
                      {entry.mode}
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-[12px] text-muted">
                      {entry.isDir ? '—' : formatBytes(entry.size)}
                    </td>
                    <td className="px-4 py-2 text-[12px] text-muted">
                      {formatTimestamp(entry.modTime)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {!entry.isDir ? (
                        <a
                          href={`/api/fs/download?path=${encodeURIComponent(entry.path)}`}
                          className="inline-flex h-7 items-center gap-1 rounded-[0.5rem] border border-border bg-surface px-2 text-[12px] font-medium text-fg hover:bg-surface-hover"
                        >
                          <Download className="size-3" /> Download
                        </a>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted">
                    Directory is empty.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {preview || previewLoading || previewError ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
            onClick={() => {
              setPreview(null)
              setPreviewError(null)
            }}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-xl">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate font-mono text-[13.5px] font-semibold text-fg">
                  {preview?.name ?? 'File preview'}
                </h2>
                {preview ? (
                  <p className="truncate font-mono text-[11.5px] text-muted">
                    {preview.path} · {formatBytes(preview.size)}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2">
                {preview ? (
                  <a
                    href={`/api/fs/download?path=${encodeURIComponent(preview.path)}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[0.625rem] border border-border bg-surface px-2.5 text-[12.5px] font-medium text-fg hover:bg-surface-hover"
                  >
                    <Download className="size-3.5" /> Download
                  </a>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close preview"
                  onClick={() => {
                    setPreview(null)
                    setPreviewError(null)
                  }}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
              {previewLoading ? (
                <p className="text-[13px] text-muted">Loading file...</p>
              ) : previewError ? (
                <div className="flex items-start gap-2 rounded-[0.75rem] border border-danger/25 bg-danger-bg px-3.5 py-2.5 text-[12.5px] text-danger">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{previewError}</span>
                </div>
              ) : preview?.isBinary ? (
                <div className="flex flex-col items-start gap-2 rounded-[0.75rem] border border-border bg-canvas p-4 text-[13px] text-muted">
                  <p>Binary file — preview disabled.</p>
                  <a
                    href={`/api/fs/download?path=${encodeURIComponent(preview.path)}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[0.625rem] bg-fg px-3 text-[12.5px] font-medium text-fg-inverse"
                  >
                    <Download className="size-3.5" /> Download file
                  </a>
                </div>
              ) : preview ? (
                <div className="flex flex-col gap-2">
                  {preview.truncated ? (
                    <Badge variant="muted" className="self-start">
                      Preview truncated to first 512 KB
                    </Badge>
                  ) : null}
                  <pre className="overflow-x-auto rounded-[0.75rem] border border-border bg-canvas p-4 font-mono text-[12px] leading-relaxed whitespace-pre text-fg">
                    {preview.content || '(empty file)'}
                  </pre>
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  )
}
