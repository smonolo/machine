import { NextResponse, type NextRequest } from 'next/server'
import { AgentError, agentJson } from '@/lib/agent'
import { getSession } from '@/lib/session'
import type { LogsResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const unit = request.nextUrl.searchParams.get('unit')?.trim() ?? ''
  const rawLines = Number.parseInt(
    request.nextUrl.searchParams.get('lines') ?? '120',
    10
  )
  const lines = Number.isFinite(rawLines)
    ? Math.max(10, Math.min(300, rawLines))
    : 120

  const params = new URLSearchParams()
  if (unit) params.set('unit', unit)
  params.set('lines', String(lines))

  try {
    const data = await agentJson<LogsResponse>(`/logs?${params.toString()}`, {
      userEmail: session.email,
      timeoutMs: 10_000,
    })
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (err) {
    if (err instanceof AgentError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
