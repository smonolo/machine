import { NextResponse } from 'next/server'
import { AgentError, agentJson } from '@/lib/agent'
import { getSession } from '@/lib/session'
import type { ServicesResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const data = await agentJson<ServicesResponse>('/services', {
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
