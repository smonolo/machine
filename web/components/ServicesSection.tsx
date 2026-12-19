'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, RefreshCw, ScrollText, Search, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { LogsResponse, ServicesResponse } from '@/lib/types'

type StatusFilter = 'all' | 'active' | 'failed' | 'inactive'

export function ServicesSection() {
  const [data, setData] = useState<ServicesResponse | null>(null)
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedUnit, setSelectedUnit] = useState<string | null>(null)
  const [logs, setLogs] = useState<string[]>([])
  const [logsLoading, setLogsLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/services', { cache: 'no-store' })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        setError(json.error || `HTTP ${res.status}`)
        return
      }
      setData((await res.json()) as ServicesResponse)
    } catch {
      setError('Failed to load services')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!selectedUnit) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedUnit(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedUnit])

  const openLogs = useCallback(async (unit: string) => {
    setSelectedUnit(unit)
    setLogsLoading(true)
    setLogs([])
    try {
      const res = await fetch(
        `/api/logs?unit=${encodeURIComponent(unit)}&lines=120`,
        { cache: 'no-store' }
      )
      if (!res.ok) {
        setLogs([`Failed to load logs (HTTP ${res.status}).`])
        return
      }
      const data = (await res.json()) as LogsResponse
      setLogs(data.lines)
    } catch {
      setLogs(['Failed to reach server.'])
    } finally {
      setLogsLoading(false)
    }
  }, [])

  const counts = useMemo(() => {
    const services = data?.services ?? []
    return {
      all: services.length,
      active: services.filter(s => s.active === 'active').length,
      failed: services.filter(s => s.active === 'failed').length,
      inactive: services.filter(s => s.active === 'inactive').length,
    }
  }, [data])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.services ?? []).filter(s => {
      if (filter !== 'all' && s.active !== filter) return false
      if (!q) return true
      return (
        s.unit.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      )
    })
  }, [data, filter, query])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Services
          </h1>
          <p className="text-[12.5px] text-muted">
            Inspect systemd service states and jump straight to unit logs.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="size-3.5" /> Refresh
        </Button>
      </div>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-[0.875rem] border border-danger/25 bg-danger-bg px-4 py-3 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'active', 'failed', 'inactive'] as StatusFilter[]).map(
            key => (
              <Button
                key={key}
                variant={filter === key ? 'secondary' : 'outline'}
                size="xs"
                onClick={() => setFilter(key)}
                className="capitalize"
              >
                {key} ({counts[key]})
              </Button>
            )
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-placeholder" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Filter services…"
            className="h-8 pl-8 sm:text-[12px]"
          />
        </div>
      </div>

      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                <th className="px-4 py-2.5">Unit</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5 text-right">Logs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted">
                    Loading services...
                  </td>
                </tr>
              ) : filtered.length > 0 ? (
                filtered.map(svc => (
                  <tr key={svc.unit} className="hover:bg-surface-hover">
                    <td className="px-4 py-2 font-mono text-fg">{svc.unit}</td>
                    <td className="px-4 py-2">
                      <Badge
                        variant={
                          svc.active === 'failed'
                            ? 'danger'
                            : svc.active === 'active'
                              ? 'default'
                              : 'muted'
                        }
                      >
                        {svc.active}/{svc.sub}
                      </Badge>
                    </td>
                    <td className="px-4 py-2 text-muted">{svc.description}</td>
                    <td className="px-4 py-2 text-right">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => void openLogs(svc.unit)}
                      >
                        <ScrollText className="size-3" /> Logs
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted">
                    No matching services.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedUnit ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
            onClick={() => setSelectedUnit(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate font-mono text-[13.5px] font-semibold text-fg">
                  {selectedUnit}
                </h2>
                <p className="text-[11.5px] text-muted">
                  Recent journalctl output
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => void openLogs(selectedUnit)}
                >
                  <RefreshCw className="size-3" /> Refresh
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Close logs"
                  onClick={() => setSelectedUnit(null)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-4">
              {logsLoading ? (
                <p className="text-[13px] text-muted">Loading logs…</p>
              ) : (
                <pre className="overflow-x-auto rounded-[0.75rem] border border-border bg-canvas p-3.5 font-mono text-[11.5px] leading-relaxed whitespace-pre text-fg">
                  {logs.length > 0 ? logs.join('\n') : '(no log entries)'}
                </pre>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  )
}
