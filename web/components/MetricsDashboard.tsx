'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react'
import { SparklineChart, type ChartPoint } from '@/components/SparklineChart'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatBytes, formatBytesPerSec, formatUptime } from '@/lib/format'
import type { DiskMetrics, MetricsSnapshot } from '@/lib/types'
import { cn } from '@/lib/utils'

const POLL_INTERVAL_MS = 3_000
const MAX_HISTORY = 40
const DEFAULT_PROCESS_LIMIT = 10

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function MetricsDashboard() {
  const [data, setData] = useState<MetricsSnapshot | null>(null)
  const [history, setHistory] = useState<ChartPoint[]>([])
  const [processFilter, setProcessFilter] = useState('')
  const [showAllProcesses, setShowAllProcesses] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [live, setLive] = useState(true)

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch('/api/metrics', { cache: 'no-store' })
      if (!res.ok) {
        let message = `HTTP ${res.status}`
        try {
          const json = (await res.json()) as { error?: string }
          if (json.error) message = json.error
        } catch {}
        setError(message)
        return
      }
      const snapshot = (await res.json()) as MetricsSnapshot
      setData(snapshot)
      setError(null)
      const point: ChartPoint = {
        time: formatClock(snapshot.timestamp || Date.now()),
        cpu: snapshot.cpu.usagePercent,
        mem: snapshot.memory.usagePercent,
        rx: snapshot.network?.rxPerSec ?? 0,
        tx: snapshot.network?.txPerSec ?? 0,
      }
      setHistory(prev => [...prev, point].slice(-MAX_HISTORY))
    } catch {
      setError('Failed to reach server')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchMetrics()
  }, [fetchMetrics])

  useEffect(() => {
    if (!live) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchMetrics()
      }
    }, POLL_INTERVAL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchMetrics()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [live, fetchMetrics])

  const disks: DiskMetrics[] = useMemo(() => {
    if (!data) return []
    if (data.disks && data.disks.length > 0) return data.disks
    return data.disk ? [data.disk] : []
  }, [data])

  const filteredProcesses = useMemo(() => {
    if (!data) return []
    const q = processFilter.trim().toLowerCase()
    if (!q) return data.processes
    return data.processes.filter(
      p =>
        p.command.toLowerCase().includes(q) ||
        p.user.toLowerCase().includes(q) ||
        String(p.pid).includes(q)
    )
  }, [data, processFilter])

  const hasProcessFilter = processFilter.trim().length > 0
  const visibleProcesses =
    showAllProcesses || hasProcessFilter
      ? filteredProcesses
      : filteredProcesses.slice(0, DEFAULT_PROCESS_LIMIT)

  const swapTotal = data?.memory.swapTotalBytes ?? 0
  const swapUsed = data?.memory.swapUsedBytes ?? 0

  const details: { label: string; value: React.ReactNode }[] = [
    {
      label: 'Status',
      value: error ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-danger">
          <span className="size-2 rounded-full bg-danger" />
          Error
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 font-medium text-fg">
          <span
            className={cn(
              'size-2 rounded-full',
              live ? 'bg-emerald-500' : 'bg-placeholder'
            )}
          />
          {live ? 'Connected' : 'Paused'}
        </span>
      ),
    },
    {
      label: 'Hostname',
      value: (
        <span className="font-mono font-medium text-fg">
          {data?.hostname || '—'}
        </span>
      ),
    },
    {
      label: 'System',
      value: (
        <span className="font-mono text-fg">
          {data ? `${data.os}/${data.arch}` : '—'}
        </span>
      ),
    },
    {
      label: 'Kernel',
      value: <span className="font-mono text-fg">{data?.kernel || '—'}</span>,
    },
    {
      label: 'Uptime',
      value: (
        <span className="font-mono text-fg tabular-nums">
          {data ? formatUptime(data.uptimeSeconds) : '—'}
        </span>
      ),
    },
    {
      label: 'CPU',
      value: (
        <span className="font-mono font-medium text-fg tabular-nums">
          {data
            ? `${data.cpu.usagePercent.toFixed(1)}% (${data.cpus} cores)`
            : '—'}
        </span>
      ),
    },
    {
      label: 'Memory',
      value: (
        <span className="font-mono text-fg tabular-nums">
          {data
            ? `${formatBytes(data.memory.usedBytes)} / ${formatBytes(data.memory.totalBytes)}${swapTotal > 0 ? ` · swap ${formatBytes(swapUsed)}` : ''}`
            : '—'}
        </span>
      ),
    },
    {
      label: 'Load average',
      value: (
        <span className="font-mono text-fg tabular-nums">
          {data
            ? `${data.loadAvg[0].toFixed(2)} · ${data.loadAvg[1].toFixed(2)} · ${data.loadAvg[2].toFixed(2)}`
            : '—'}
        </span>
      ),
    },
    {
      label: 'Network',
      value: (
        <span className="font-mono text-fg tabular-nums">
          {data?.network
            ? `↓ ${formatBytesPerSec(data.network.rxPerSec)} · ↑ ${formatBytesPerSec(data.network.txPerSec)}`
            : '—'}
        </span>
      ),
    },
  ]

  return (
    <div className="flex w-full flex-col gap-4">
      {error ? (
        <div className="flex items-start gap-2.5 rounded-[1rem] border border-danger/25 bg-danger-bg px-4 py-3 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Machine overview — matches database HomeOverview */}
      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <h1 className="text-[14px] font-semibold text-fg">
              Machine overview
            </h1>
            {data?.agentVersion ? (
              <Badge variant="outline" className="font-mono text-[10px]">
                agent {data.agentVersion}
              </Badge>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="xs"
              onClick={() => setLive(prev => !prev)}
            >
              {live ? (
                <>
                  <Pause className="size-3" /> Pause
                </>
              ) : (
                <>
                  <Play className="size-3" /> Resume
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="xs"
              onClick={() => void fetchMetrics()}
            >
              <RefreshCw className="size-3" /> Refresh
            </Button>
          </div>
        </div>
        <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
          {details.map(item => (
            <div
              key={item.label}
              className="flex flex-col gap-1 px-4 py-3 sm:border-r sm:border-b sm:border-border"
            >
              <dt className="text-[11px] font-medium tracking-wider text-muted uppercase">
                {item.label}
              </dt>
              <dd className="truncate text-[13px]">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Live charts (monochrome recharts) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="flex flex-col gap-2.5 rounded-[1rem] border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-fg">CPU %</span>
            <span className="font-mono text-[12px] text-muted tabular-nums">
              {data ? `${data.cpu.usagePercent.toFixed(1)}%` : '—'}
            </span>
          </div>
          <SparklineChart
            data={history}
            series={[{ key: 'cpu', label: 'CPU' }]}
            domain={[0, 100]}
            formatValue={v => `${v.toFixed(0)}%`}
          />
        </section>

        <section className="flex flex-col gap-2.5 rounded-[1rem] border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-fg">Memory %</span>
            <span className="font-mono text-[12px] text-muted tabular-nums">
              {data ? `${data.memory.usagePercent.toFixed(1)}%` : '—'}
            </span>
          </div>
          <SparklineChart
            data={history}
            series={[{ key: 'mem', label: 'Memory' }]}
            domain={[0, 100]}
            formatValue={v => `${v.toFixed(0)}%`}
          />
        </section>

        <section className="flex flex-col gap-2.5 rounded-[1rem] border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-fg">
              Network I/O
            </span>
            <span className="font-mono text-[11.5px] text-muted tabular-nums">
              {data?.network
                ? `↓ ${formatBytesPerSec(data.network.rxPerSec)} · ↑ ${formatBytesPerSec(data.network.txPerSec)}`
                : '—'}
            </span>
          </div>
          <SparklineChart
            data={history}
            series={[
              { key: 'rx', label: 'RX' },
              { key: 'tx', label: 'TX', dashed: true },
            ]}
            formatValue={v => formatBytesPerSec(v)}
          />
        </section>
      </div>

      {/* Mounted volumes */}
      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <HardDrive className="size-4 text-muted" strokeWidth={1.75} />
            <h2 className="text-[14px] font-semibold text-fg">
              Mounted volumes
            </h2>
          </div>
          <span className="font-mono text-[11.5px] text-muted tabular-nums">
            {disks.length} {disks.length === 1 ? 'volume' : 'volumes'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {disks.map(disk => {
            const pct = Math.max(0, Math.min(100, disk.usagePercent))
            return (
              <div
                key={`${disk.device ?? ''}:${disk.path}`}
                className="flex flex-col gap-2 rounded-[0.75rem] border border-border bg-canvas p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[12.5px] font-medium text-fg">
                    {disk.path}
                  </span>
                  <span className="font-mono text-[12px] text-fg tabular-nums">
                    {pct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-fg transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted">
                  <span className="tabular-nums">
                    {formatBytes(disk.usedBytes)} /{' '}
                    {formatBytes(disk.totalBytes)}
                  </span>
                  <span className="truncate">
                    {disk.fsType || disk.device || ''}
                  </span>
                </div>
              </div>
            )
          })}
          {!loading && disks.length === 0 ? (
            <p className="text-[13px] text-muted">No volumes reported.</p>
          ) : null}
        </div>
      </section>

      {/* Top processes */}
      <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-[14px] font-semibold text-fg">Top processes</h2>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-placeholder" />
            <Input
              value={processFilter}
              onChange={e => setProcessFilter(e.target.value)}
              placeholder="Filter pid, user, command…"
              className="h-8 pl-8 sm:text-[12px]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                <th className="px-4 py-2.5">PID</th>
                <th className="px-4 py-2.5">User</th>
                <th className="px-4 py-2.5 text-right">CPU %</th>
                <th className="px-4 py-2.5 text-right">Mem %</th>
                <th className="px-4 py-2.5">Command</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {loading && !data ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center font-sans text-muted"
                  >
                    Loading processes...
                  </td>
                </tr>
              ) : visibleProcesses.length > 0 ? (
                visibleProcesses.map(proc => (
                  <tr key={proc.pid} className="hover:bg-surface-hover">
                    <td className="px-4 py-2 text-muted tabular-nums">
                      {proc.pid}
                    </td>
                    <td className="px-4 py-2 text-fg">{proc.user}</td>
                    <td className="px-4 py-2 text-right text-fg tabular-nums">
                      {proc.cpu.toFixed(1)}
                    </td>
                    <td className="px-4 py-2 text-right text-fg tabular-nums">
                      {proc.memory.toFixed(1)}
                    </td>
                    <td className="px-4 py-2 text-fg">{proc.command}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-6 text-center font-sans text-muted"
                  >
                    No matching processes.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {!hasProcessFilter &&
        filteredProcesses.length > DEFAULT_PROCESS_LIMIT ? (
          <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[12px] text-muted">
            <span>
              Showing {visibleProcesses.length} of {filteredProcesses.length}{' '}
              processes
            </span>
            <Button
              variant="outline"
              size="xs"
              onClick={() => setShowAllProcesses(prev => !prev)}
            >
              {showAllProcesses
                ? `Show top ${DEFAULT_PROCESS_LIMIT}`
                : `Show all (${filteredProcesses.length})`}
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  )
}
