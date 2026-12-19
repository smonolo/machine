'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  Cpu,
  HardDrive,
  MemoryStick,
  Pause,
  Play,
  RefreshCw,
  Server,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatBytes, formatUptime } from '@/lib/format'
import type { MetricsSnapshot } from '@/lib/types'
import { cn } from '@/lib/utils'

const POLL_INTERVAL_MS = 3_000

export function MetricsDashboard() {
  const [data, setData] = useState<MetricsSnapshot | null>(null)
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
      void fetchMetrics()
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [live, fetchMetrics])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            {data ? data.hostname || 'Virtual Machine' : 'Virtual Machine'}
          </h1>
          <p className="text-[12.5px] text-muted">
            {data
              ? `${data.os}/${data.arch}${data.kernel ? ` · kernel ${data.kernel}` : ''} · up ${formatUptime(data.uptimeSeconds)}`
              : 'Real-time system metrics polled every 3s'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={live && !error ? 'default' : 'muted'}>
            <span
              className={cn(
                'size-1.5 rounded-full',
                error ? 'bg-danger' : live ? 'bg-emerald-500' : 'bg-placeholder'
              )}
            />
            {error ? 'Error' : live ? 'Live' : 'Paused'}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLive(prev => !prev)}
          >
            {live ? (
              <>
                <Pause className="size-3.5" /> Pause
              </>
            ) : (
              <>
                <Play className="size-3.5" /> Resume
              </>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchMetrics()}
          >
            <RefreshCw className="size-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-[0.875rem] border border-danger/25 bg-danger-bg px-4 py-3 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          icon={<Cpu className="size-4 text-muted" />}
          label="CPU"
          value={data ? `${data.cpu.usagePercent.toFixed(1)}%` : '—'}
          sub={data ? `${data.cpus} cores` : 'Loading...'}
          percent={data?.cpu.usagePercent}
        />
        <MetricCard
          icon={<MemoryStick className="size-4 text-muted" />}
          label="Memory"
          value={data ? `${data.memory.usagePercent.toFixed(1)}%` : '—'}
          sub={
            data
              ? `${formatBytes(data.memory.usedBytes)} / ${formatBytes(data.memory.totalBytes)}`
              : 'Loading...'
          }
          percent={data?.memory.usagePercent}
        />
        <MetricCard
          icon={<HardDrive className="size-4 text-muted" />}
          label="Disk (/)"
          value={data ? `${data.disk.usagePercent.toFixed(1)}%` : '—'}
          sub={
            data
              ? `${formatBytes(data.disk.usedBytes)} / ${formatBytes(data.disk.totalBytes)}`
              : 'Loading...'
          }
          percent={data?.disk.usagePercent}
        />
        <MetricCard
          icon={<Server className="size-4 text-muted" />}
          label="Load average"
          value={data ? data.loadAvg[0].toFixed(2) : '—'}
          sub={
            data
              ? `${data.loadAvg[0].toFixed(2)} · ${data.loadAvg[1].toFixed(2)} · ${data.loadAvg[2].toFixed(2)}`
              : '1m · 5m · 15m'
          }
        />
      </div>

      <section className="overflow-hidden rounded-[0.875rem] border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-[13.5px] font-semibold text-fg">Top processes</h2>
          <span className="font-mono text-[11.5px] text-muted">
            {data ? `${data.processes.length} shown` : ''}
          </span>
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
              ) : data && data.processes.length > 0 ? (
                data.processes.map(proc => (
                  <tr key={proc.pid} className="hover:bg-surface-hover">
                    <td className="px-4 py-2 text-muted">{proc.pid}</td>
                    <td className="px-4 py-2 text-fg">{proc.user}</td>
                    <td className="px-4 py-2 text-right text-fg">
                      {proc.cpu.toFixed(1)}
                    </td>
                    <td className="px-4 py-2 text-right text-fg">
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
                    No process data available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

function MetricCard({
  icon,
  label,
  value,
  sub,
  percent,
}: {
  icon: React.ReactNode
  label: string
  value: string
  sub: string
  percent?: number
}) {
  const clamped =
    percent !== undefined ? Math.max(0, Math.min(100, percent)) : undefined
  const barColor =
    clamped !== undefined && clamped >= 90
      ? 'bg-danger'
      : clamped !== undefined && clamped >= 75
        ? 'bg-amber-500'
        : 'bg-brand'

  return (
    <div className="flex flex-col gap-3 rounded-[0.875rem] border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-muted">{label}</span>
        {icon}
      </div>
      <div className="flex flex-col gap-1">
        <span className="font-mono text-[22px] font-semibold tracking-[-0.5px] text-fg">
          {value}
        </span>
        <span className="font-mono text-[11.5px] text-muted">{sub}</span>
      </div>
      {clamped !== undefined ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
          <div
            className={cn('h-full rounded-full transition-all', barColor)}
            style={{ width: `${clamped}%` }}
          />
        </div>
      ) : null}
    </div>
  )
}
