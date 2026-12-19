'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Pause, Play, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { LogsResponse } from '@/lib/types'

export function LogsSection() {
  const [unit, setUnit] = useState('')
  const [linesCount, setLinesCount] = useState('120')
  const [lines, setLines] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const params = new URLSearchParams()
      if (unit.trim()) params.set('unit', unit.trim())
      params.set('lines', linesCount)
      const res = await fetch(`/api/logs?${params.toString()}`, {
        cache: 'no-store',
      })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        setError(json.error || `HTTP ${res.status}`)
        return
      }
      const data = (await res.json()) as LogsResponse
      setLines(data.lines)
    } catch {
      setError('Failed to load logs')
    } finally {
      setLoading(false)
    }
  }, [unit, linesCount])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!autoRefresh) return
    const id = window.setInterval(() => {
      void load()
    }, 4_000)
    return () => window.clearInterval(id)
  }, [autoRefresh, load])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Logs
          </h1>
          <p className="text-[12.5px] text-muted">
            Inspect recent systemd journal entries across the VM or per unit.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh(prev => !prev)}
          >
            {autoRefresh ? (
              <>
                <Pause className="size-3.5" /> Pause
              </>
            ) : (
              <>
                <Play className="size-3.5" /> Auto-refresh
              </>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-3.5" /> Refresh
          </Button>
        </div>
      </div>

      <form
        onSubmit={e => {
          e.preventDefault()
          void load()
        }}
        className="flex flex-wrap items-end gap-3 rounded-[0.875rem] border border-border bg-surface p-4"
      >
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <label htmlFor="log-unit" className="text-[12px] text-muted">
            Unit filter (optional)
          </label>
          <Input
            id="log-unit"
            value={unit}
            onChange={e => setUnit(e.target.value)}
            placeholder="machine-agent.service, nginx, ssh…"
            className="font-mono sm:text-[12.5px]"
          />
        </div>
        <div className="flex w-28 flex-col gap-1">
          <label htmlFor="log-lines" className="text-[12px] text-muted">
            Lines
          </label>
          <select
            id="log-lines"
            value={linesCount}
            onChange={e => setLinesCount(e.target.value)}
            className="h-9 rounded-[0.75rem] border border-border bg-surface px-2.5 font-mono text-[16px] text-fg outline-none focus-visible:border-border-strong sm:text-[12.5px]"
          >
            <option value="50">50</option>
            <option value="120">120</option>
            <option value="200">200</option>
            <option value="300">300</option>
          </select>
        </div>
        <Button type="submit" size="default">
          Apply
        </Button>
      </form>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-[0.875rem] border border-danger/25 bg-danger-bg px-4 py-3 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-[0.875rem] border border-border bg-surface">
        <pre className="max-h-[65vh] overflow-auto p-4 font-mono text-[11.5px] leading-relaxed whitespace-pre text-fg">
          {loading
            ? 'Loading logs…'
            : lines.length > 0
              ? lines.join('\n')
              : '(no log entries)'}
        </pre>
      </section>
    </div>
  )
}
