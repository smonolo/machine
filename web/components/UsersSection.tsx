'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertCircle, RefreshCw, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { UsersResponse } from '@/lib/types'

type UsersTab = 'login' | 'all' | 'sessions'

const VALID_TABS = new Set<UsersTab>(['login', 'all', 'sessions'])

export function UsersSection() {
  const searchParams = useSearchParams()
  const subParam = searchParams.get('sub') as UsersTab | null
  const tab: UsersTab =
    subParam && VALID_TABS.has(subParam) ? subParam : 'login'
  const showSystem = tab === 'all'

  const [data, setData] = useState<UsersResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/users', { cache: 'no-store' })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        setError(json.error || `HTTP ${res.status}`)
        return
      }
      setData((await res.json()) as UsersResponse)
    } catch {
      setError('Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const visibleUsers = useMemo(() => {
    const users = data?.users ?? []
    return showSystem ? users : users.filter(u => u.canLogin)
  }, [data, showSystem])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Users
          </h1>
          <p className="text-[12.5px] text-muted">
            Active login sessions, shell users, and group memberships.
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

      {tab === 'sessions' ? (
        <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[13.5px] font-semibold text-fg">
              Active sessions
            </h2>
            <span className="font-mono text-[11.5px] text-muted">
              {data ? `${data.sessions.length} online` : ''}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                  <th className="px-4 py-2.5">User</th>
                  <th className="px-4 py-2.5">TTY</th>
                  <th className="px-4 py-2.5">Since</th>
                  <th className="px-4 py-2.5">From</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono">
                {data && data.sessions.length > 0 ? (
                  data.sessions.map((s, idx) => (
                    <tr key={`${s.username}-${s.tty}-${idx}`}>
                      <td className="px-4 py-2 text-fg">{s.username}</td>
                      <td className="px-4 py-2 text-muted">{s.tty}</td>
                      <td className="px-4 py-2 text-muted">{s.loginAt}</td>
                      <td className="px-4 py-2 text-fg">{s.from || 'local'}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-6 text-center font-sans text-muted"
                    >
                      {loading
                        ? 'Loading sessions...'
                        : 'No interactive sessions active.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-muted" />
              <h2 className="text-[13.5px] font-semibold text-fg">
                {showSystem ? 'All users' : 'Login users'}
              </h2>
            </div>
            <span className="font-mono text-[11.5px] text-muted">
              {visibleUsers.length} shown
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                  <th className="px-4 py-2.5">Username</th>
                  <th className="px-4 py-2.5">UID</th>
                  <th className="px-4 py-2.5">Home</th>
                  <th className="px-4 py-2.5">Shell</th>
                  <th className="px-4 py-2.5">Groups</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono">
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center font-sans text-muted"
                    >
                      Loading users...
                    </td>
                  </tr>
                ) : visibleUsers.length > 0 ? (
                  visibleUsers.map(u => (
                    <tr key={u.username} className="hover:bg-surface-hover">
                      <td className="px-4 py-2 text-fg">
                        <span className="inline-flex items-center gap-2">
                          {u.username}
                          {u.loggedIn ? (
                            <Badge variant="default" className="font-sans">
                              online
                            </Badge>
                          ) : null}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-muted">{u.uid}</td>
                      <td className="px-4 py-2 text-muted">{u.home}</td>
                      <td className="px-4 py-2 text-fg">{u.shell}</td>
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap gap-1">
                          {u.groups.length > 0 ? (
                            u.groups.map(g => (
                              <Badge key={g} variant="outline">
                                {g}
                              </Badge>
                            ))
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center font-sans text-muted"
                    >
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
