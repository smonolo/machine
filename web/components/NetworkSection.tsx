'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertCircle, Network, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { NetworkResponse } from '@/lib/types'

type NetworkTab = 'interfaces' | 'ports'

export function NetworkSection() {
  const searchParams = useSearchParams()
  const subParam = searchParams.get('sub')
  const tab: NetworkTab = subParam === 'ports' ? 'ports' : 'interfaces'

  const [data, setData] = useState<NetworkResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/network', { cache: 'no-store' })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        setError(json.error || `HTTP ${res.status}`)
        return
      }
      setData((await res.json()) as NetworkResponse)
    } catch {
      setError('Failed to load network information')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[18px] font-semibold tracking-[-0.3px] text-fg">
            Network
          </h1>
          <p className="text-[12.5px] text-muted">
            Active interfaces, IP addresses, and listening TCP/UDP ports.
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

      {tab === 'interfaces' ? (
        <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Network className="size-4 text-muted" />
            <h2 className="text-[13.5px] font-semibold text-fg">Interfaces</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {loading ? (
              <p className="text-[13px] text-muted">Loading interfaces...</p>
            ) : data && data.interfaces.length > 0 ? (
              data.interfaces.map(iface => (
                <div
                  key={iface.name}
                  className="flex flex-col gap-2 rounded-[0.75rem] border border-border bg-canvas p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-semibold text-fg">
                      {iface.name}
                    </span>
                    {iface.mac ? (
                      <span className="font-mono text-[11px] text-muted">
                        {iface.mac}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {iface.addresses.length > 0 ? (
                      iface.addresses.map(addr => (
                        <Badge
                          key={addr}
                          variant="outline"
                          className="font-mono"
                        >
                          {addr}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-[12px] text-muted">
                        No addresses
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-[13px] text-muted">No interfaces found.</p>
            )}
          </div>
        </section>
      ) : (
        <section className="overflow-hidden rounded-[1rem] border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[13.5px] font-semibold text-fg">
              Listening ports
            </h2>
            <span className="font-mono text-[11.5px] text-muted">
              {data ? `${data.ports.length} sockets` : ''}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-[11.5px] font-medium text-muted">
                  <th className="px-4 py-2.5">Proto</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5">Local address</th>
                  <th className="px-4 py-2.5">Process</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono">
                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center font-sans text-muted"
                    >
                      Loading ports...
                    </td>
                  </tr>
                ) : data && data.ports.length > 0 ? (
                  data.ports.map((p, idx) => (
                    <tr
                      key={`${p.protocol}-${p.local}-${idx}`}
                      className="hover:bg-surface-hover"
                    >
                      <td className="px-4 py-2 text-fg uppercase">
                        {p.protocol}
                      </td>
                      <td className="px-4 py-2 text-muted">{p.state}</td>
                      <td className="px-4 py-2 text-fg">{p.local}</td>
                      <td className="px-4 py-2 text-muted">
                        {p.process || '—'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center font-sans text-muted"
                    >
                      No listening sockets reported.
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
