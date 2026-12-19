'use client'

import { useState } from 'react'
import { AlertCircle, Play, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { ExecResult } from '@/lib/types'

type HistoryEntry = {
  id: number
  result: ExecResult
}

let nextId = 1

export function ShellConsole() {
  const [command, setCommand] = useState('')
  const [cwd, setCwd] = useState('')
  const [timeoutSeconds, setTimeoutSeconds] = useState('15')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])

  async function run(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = command.trim()
    if (!trimmed || running) return

    setRunning(true)
    setError(null)
    try {
      const parsedTimeout = Math.max(
        1,
        Math.min(60, Number.parseInt(timeoutSeconds, 10) || 15)
      )
      const res = await fetch('/api/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: trimmed,
          cwd: cwd.trim(),
          timeoutSeconds: parsedTimeout,
        }),
      })

      if (!res.ok) {
        let message = `HTTP ${res.status}`
        try {
          const json = (await res.json()) as { error?: string }
          if (json.error) message = json.error
        } catch {}
        setError(message)
        return
      }

      const result = (await res.json()) as ExecResult
      setHistory(prev => [{ id: nextId++, result }, ...prev])
      setCommand('')
    } catch {
      setError('Failed to execute command')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Shell
          </h1>
          <p className="text-[12.5px] text-muted">
            Run bounded, audited commands on the VM via the Go agent.
          </p>
        </div>

        {history.length > 0 ? (
          <Button variant="outline" size="sm" onClick={() => setHistory([])}>
            <Trash2 className="size-3.5" /> Clear history
          </Button>
        ) : null}
      </div>

      <form
        onSubmit={run}
        className="flex flex-col gap-3 rounded-[0.875rem] border border-border bg-surface p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
          <div className="flex flex-col gap-1">
            <label htmlFor="shell-cwd" className="text-[12px] text-muted">
              Working directory (optional)
            </label>
            <Input
              id="shell-cwd"
              value={cwd}
              onChange={e => setCwd(e.target.value)}
              placeholder="/home"
              className="font-mono text-[12.5px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="shell-timeout" className="text-[12px] text-muted">
              Timeout (1–60s)
            </label>
            <Input
              id="shell-timeout"
              type="number"
              min={1}
              max={60}
              value={timeoutSeconds}
              onChange={e => setTimeoutSeconds(e.target.value)}
              className="font-mono text-[12.5px]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="shell-cmd" className="text-[12px] text-muted">
            Command
          </label>
          <div className="flex gap-2">
            <Input
              id="shell-cmd"
              value={command}
              onChange={e => setCommand(e.target.value)}
              placeholder="uname -a && uptime"
              className="font-mono text-[12.5px]"
              autoFocus
            />
            <Button type="submit" disabled={running || !command.trim()}>
              <Play className="size-3.5" />
              {running ? 'Running...' : 'Run'}
            </Button>
          </div>
        </div>
      </form>

      {error ? (
        <div className="flex items-start gap-2.5 rounded-[0.875rem] border border-danger/25 bg-danger-bg px-4 py-3 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {history.length === 0 ? (
          <div className="rounded-[0.875rem] border border-dashed border-border bg-surface p-8 text-center text-[13px] text-muted">
            Run a command above to see stdout, stderr, exit code, and timing.
          </div>
        ) : (
          history.map(({ id, result }) => (
            <section
              key={id}
              className="overflow-hidden rounded-[0.875rem] border border-border bg-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                <div className="min-w-0 font-mono text-[12.5px] font-medium text-fg">
                  <span className="mr-2 text-muted">$</span>
                  {result.command}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={result.exitCode === 0 ? 'default' : 'danger'}>
                    exit {result.exitCode}
                  </Badge>
                  {result.timedOut ? (
                    <Badge variant="danger">timed out</Badge>
                  ) : null}
                  {result.truncated ? (
                    <Badge variant="muted">truncated</Badge>
                  ) : null}
                  <span className="font-mono text-[11.5px] text-muted">
                    {result.durationMs}ms
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2 p-4">
                {result.cwd ? (
                  <span className="font-mono text-[11px] text-muted">
                    cwd: {result.cwd}
                  </span>
                ) : null}

                {result.stdout ? (
                  <pre className="overflow-x-auto rounded-[0.625rem] border border-border bg-canvas p-3 font-mono text-[12px] leading-relaxed whitespace-pre text-fg">
                    {result.stdout}
                  </pre>
                ) : null}

                {result.stderr ? (
                  <pre className="overflow-x-auto rounded-[0.625rem] border border-danger/25 bg-danger-bg p-3 font-mono text-[12px] leading-relaxed whitespace-pre text-danger">
                    {result.stderr}
                  </pre>
                ) : null}

                {!result.stdout && !result.stderr ? (
                  <span className="font-mono text-[12px] text-muted">
                    (no output)
                  </span>
                ) : null}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  )
}
