'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, RefreshCw, Search } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { CronResponse } from '@/lib/types'

type CronTab = 'jobs' | 'timers' | 'scripts'

export function CronSection() {
  const [data, setData] = useState<CronResponse | null>(null)
  const [tab, setTab] = useState<CronTab>('jobs')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/cron', { cache: 'no-store' })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        setError(json.error || `HTTP ${res.status}`)
        return
      }
      setData((await res.json()) as CronResponse)
    } catch {
      setError('Failed to load cron jobs')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const counts = useMemo(
    () => ({
      jobs: data?.jobs.length ?? 0,
      timers: data?.timers.length ?? 0,
      scripts: data?.dirEntries.length ?? 0,
    }),
    [data]
  )

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.jobs ?? []).filter(job => {
      if (!q) return true
      return (
        job.schedule.toLowerCase().includes(q) ||
        job.user.toLowerCase().includes(q) ||
        job.command.toLowerCase().includes(q) ||
        job.source.toLowerCase().includes(q)
      )
    })
  }, [data, query])

  const filteredTimers = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.timers ?? []).filter(t => {
      if (!q) return true
      return (
        t.unit.toLowerCase().includes(q) ||
        t.activates.toLowerCase().includes(q)
      )
    })
  }, [data, query])

  const filteredScripts = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data?.dirEntries ?? []).filter(e => {
      if (!q) return true
      return (
        e.period.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.path.toLowerCase().includes(q)
      )
    })
  }, [data, query])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Cron
          </h1>
          <p className="text-[12.5px] text-muted">
            Read-only view of system crontabs, user crontabs, periodic scripts,
            and systemd timers.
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
          {(
            [
              ['jobs', 'Cron jobs'],
              ['timers', 'Systemd timers'],
              ['scripts', 'Periodic dirs'],
            ] as [CronTab, string][]
          ).map(([key, label]) => (
            <Button
              key={key}
              variant={tab === key ? 'secondary' : 'outline'}
              size="xs"
              onClick={() => setTab(key)}
            >
              {label} ({counts[key]})
            </Button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-placeholder" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Filter…"
            className="h-8 pl-8 sm:text-[12px]"
          />
        </div>
      </div>

      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="overflow-x-auto">
          {tab === 'jobs' ? (
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                  <th className="px-4 py-2.5">Schedule</th>
                  <th className="px-4 py-2.5">User</th>
                  <th className="px-4 py-2.5">Command</th>
                  <th className="px-4 py-2.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-muted"
                    >
                      Loading cron jobs...
                    </td>
                  </tr>
                ) : filteredJobs.length > 0 ? (
                  filteredJobs.map((job, idx) => (
                    <tr
                      key={`${job.source}-${idx}`}
                      className="hover:bg-surface-hover"
                    >
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-fg">
                        {job.schedule}
                      </td>
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-muted">
                        {job.user || '-'}
                      </td>
                      <td className="max-w-md px-4 py-2 font-mono break-all text-fg">
                        {job.command}
                      </td>
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-muted">
                        {job.source}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-muted"
                    >
                      No matching cron jobs.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : tab === 'timers' ? (
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                  <th className="px-4 py-2.5">Timer</th>
                  <th className="px-4 py-2.5">Activates</th>
                  <th className="px-4 py-2.5">Next run</th>
                  <th className="px-4 py-2.5">Last run</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-muted"
                    >
                      Loading systemd timers...
                    </td>
                  </tr>
                ) : filteredTimers.length > 0 ? (
                  filteredTimers.map(timer => (
                    <tr key={timer.unit} className="hover:bg-surface-hover">
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-fg">
                        {timer.unit}
                      </td>
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-muted">
                        {timer.activates || '-'}
                      </td>
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-fg">
                        {timer.next}
                      </td>
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-muted">
                        {timer.last}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-muted"
                    >
                      No matching systemd timers.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-muted"
                    >
                      Loading periodic scripts...
                    </td>
                  </tr>
                ) : filteredScripts.length > 0 ? (
                  filteredScripts.map(entry => (
                    <tr key={entry.path} className="hover:bg-surface-hover">
                      <td className="px-4 py-2 whitespace-nowrap text-muted capitalize">
                        {entry.period}
                      </td>
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-fg">
                        {entry.name}
                      </td>
                      <td className="px-4 py-2 whitespace-nowrap">
                        <Badge variant={entry.enabled ? 'default' : 'muted'}>
                          {entry.enabled ? 'executable' : 'not executable'}
                        </Badge>
                      </td>
                      <td className="px-4 py-2 font-mono whitespace-nowrap text-muted">
                        {entry.path}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-muted"
                    >
                      No matching periodic scripts.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
