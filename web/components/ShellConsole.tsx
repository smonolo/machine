'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Terminal, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { consumeShellDraft } from '@/lib/shell-draft'
import type { ExecResult } from '@/lib/types'
import { cn } from '@/lib/utils'

type TerminalEntry =
  | { id: number; kind: 'info'; text: string }
  | { id: number; kind: 'error'; text: string }
  | { id: number; kind: 'exec'; result: ExecResult }

const QUICK_COMMANDS = [
  'uname -a && uptime',
  'df -h',
  'free -h',
  'systemctl --failed',
  'whoami && id',
]

let nextId = 1

export function ShellConsole() {
  const [command, setCommand] = useState('')
  const [cwd, setCwd] = useState('')
  const [running, setRunning] = useState(false)
  const [cmdHistory, setCmdHistory] = useState<string[]>([])
  const [historyIdx, setHistoryIdx] = useState<number>(-1)
  const [entries, setEntries] = useState<TerminalEntry[]>([
    {
      id: nextId++,
      kind: 'info',
      text: 'Connected to machine-agent web console. Use ↑/↓ for history, Ctrl+L or "clear" to clear.',
    },
  ])

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const draft = consumeShellDraft()
    if (draft) {
      setCommand(draft)
    }
    if (window.matchMedia('(min-width: 640px)').matches) {
      inputRef.current?.focus()
    }
  }, [])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [entries, running])

  async function runCommand(rawCmd: string) {
    const trimmed = rawCmd.trim()
    if (!trimmed || running) return

    if (trimmed === 'clear') {
      setEntries([])
      setCommand('')
      setHistoryIdx(-1)
      return
    }

    setCmdHistory(prev => {
      const next = [trimmed, ...prev.filter(c => c !== trimmed)]
      return next.slice(0, 50)
    })
    setHistoryIdx(-1)
    setCommand('')
    setRunning(true)

    // Handle standalone `cd <dir>` by resolving it via pwd on the VM so cwd persists across commands.
    const cdMatch = trimmed.match(/^cd(?:\s+(.+))?$/)
    const execCommand = cdMatch ? `cd ${cdMatch[1] || '~'} && pwd` : trimmed

    try {
      const res = await fetch('/api/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: execCommand,
          cwd: cwd.trim(),
          timeoutSeconds: 20,
        }),
      })

      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        setEntries(prev => [
          ...prev,
          {
            id: nextId++,
            kind: 'error',
            text: json.error || `HTTP ${res.status}`,
          },
        ])
        return
      }

      const result = (await res.json()) as ExecResult
      if (cdMatch && result.exitCode === 0) {
        const nextCwd = result.stdout.trim().split('\n').pop()?.trim()
        if (nextCwd) {
          setCwd(nextCwd)
        }
      }

      setEntries(prev => [
        ...prev,
        {
          id: nextId++,
          kind: 'exec',
          result: { ...result, command: trimmed },
        },
      ])
    } catch {
      setEntries(prev => [
        ...prev,
        { id: nextId++, kind: 'error', text: 'Failed to execute command.' },
      ])
    } finally {
      setRunning(false)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault()
      setEntries([])
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (cmdHistory.length === 0) return
      const nextIdx = Math.min(historyIdx + 1, cmdHistory.length - 1)
      setHistoryIdx(nextIdx)
      setCommand(cmdHistory[nextIdx])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIdx <= 0) {
        setHistoryIdx(-1)
        setCommand('')
      } else {
        const nextIdx = historyIdx - 1
        setHistoryIdx(nextIdx)
        setCommand(cmdHistory[nextIdx])
      }
    }
  }

  const promptLabel = cwd || '~'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Shell
          </h1>
          <p className="text-[12.5px] text-muted">
            Interactive web console backed by bounded, audited agent execution.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => setEntries([])}>
          <Trash2 className="size-3.5" /> Clear
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11.5px] text-muted">Quick:</span>
        {QUICK_COMMANDS.map(cmd => (
          <Button
            key={cmd}
            variant="outline"
            size="xs"
            className="font-mono"
            disabled={running}
            onClick={() => void runCommand(cmd)}
          >
            {cmd}
          </Button>
        ))}
      </div>

      <div
        className="flex h-[calc(100dvh-14rem)] min-h-[340px] flex-col overflow-hidden rounded-[0.875rem] border border-border bg-[#0a0a0a] text-[#fafafa] shadow-sm sm:h-[68vh] sm:min-h-[420px]"
        onClick={() => inputRef.current?.focus()}
      >
        {/* Terminal chrome */}
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-4 py-2 text-[11.5px] text-white/60">
          <div className="flex items-center gap-2 font-mono">
            <Terminal className="size-3.5 text-white/70" />
            <span>machine-shell</span>
            <span className="text-white/30">·</span>
            <span className="truncate text-white/80">{promptLabel}</span>
          </div>
          <span className="font-mono text-[11px] text-white/40">
            {running ? 'running…' : 'ready'}
          </span>
        </div>

        {/* Scrollback */}
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto p-4 font-mono text-[12.5px] leading-relaxed"
        >
          <div className="flex flex-col gap-3">
            {entries.map(entry => {
              if (entry.kind === 'info') {
                return (
                  <div key={entry.id} className="text-white/45">
                    {entry.text}
                  </div>
                )
              }
              if (entry.kind === 'error') {
                return (
                  <div key={entry.id} className="text-red-400">
                    error: {entry.text}
                  </div>
                )
              }
              const { result } = entry
              return (
                <div key={entry.id} className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 break-all">
                      <span className="text-white/65">{result.cwd || '~'}</span>
                      <span className="mx-1.5 text-white/35">$</span>
                      <span className="text-white">{result.command}</span>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 text-[11px]',
                        result.exitCode === 0
                          ? 'text-white/40'
                          : 'text-white/80 underline decoration-white/40'
                      )}
                    >
                      exit {result.exitCode} · {result.durationMs}ms
                      {result.timedOut ? ' · timed out' : ''}
                      {result.truncated ? ' · truncated' : ''}
                    </span>
                  </div>
                  {result.stdout ? (
                    <pre className="break-words whitespace-pre-wrap text-[#fafafa]">
                      {result.stdout}
                    </pre>
                  ) : null}
                  {result.stderr ? (
                    <pre className="break-words whitespace-pre-wrap text-white/75">
                      {result.stderr}
                    </pre>
                  ) : null}
                </div>
              )
            })}
            {running ? (
              <div className="animate-pulse text-white/50">Running…</div>
            ) : null}
          </div>
        </div>

        {/* Prompt input */}
        <form
          onSubmit={e => {
            e.preventDefault()
            void runCommand(command)
          }}
          className="flex items-center gap-2 border-t border-white/10 bg-white/[0.02] px-4 py-2.5 font-mono text-[13px]"
        >
          <span className="max-w-[35%] shrink-0 truncate text-white/65">
            {promptLabel}
          </span>
          <span className="shrink-0 text-white/40">$</span>
          <input
            ref={inputRef}
            type="text"
            enterKeyHint="send"
            value={command}
            onChange={e => setCommand(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={running}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="type a command…"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-white/25 disabled:opacity-50 sm:text-[13px]"
          />
        </form>
      </div>
    </div>
  )
}
