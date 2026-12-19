import { NextResponse, type NextRequest } from 'next/server'
import { AgentError, agentFetch } from '@/lib/agent'
import { getSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rawPath = request.nextUrl.searchParams.get('path') ?? ''
  if (!rawPath) {
    return NextResponse.json({ error: 'path is required' }, { status: 400 })
  }

  try {
    const upstream = await agentFetch(
      `/fs/download?path=${encodeURIComponent(rawPath)}`,
      { userEmail: session.email, timeoutMs: 30_000 }
    )

    if (!upstream.ok) {
      let message = `Agent returned HTTP ${upstream.status}`
      try {
        const data = (await upstream.json()) as { error?: string }
        if (data.error) message = data.error
      } catch {}
      return NextResponse.json({ error: message }, { status: upstream.status })
    }

    const headers = new Headers()
    headers.set('Content-Type', 'application/octet-stream')
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Cache-Control', 'no-store, max-age=0')
    const disposition = upstream.headers.get('content-disposition')
    if (disposition) {
      headers.set('Content-Disposition', disposition)
    }
    const contentLength = upstream.headers.get('content-length')
    if (contentLength) {
      headers.set('Content-Length', contentLength)
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers,
    })
  } catch (err) {
    if (err instanceof AgentError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
