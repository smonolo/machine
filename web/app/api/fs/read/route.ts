import { NextResponse, type NextRequest } from 'next/server'
import { AgentError, agentJson } from '@/lib/agent'
import { getSession } from '@/lib/session'
import type { FilePreview } from '@/lib/types'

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
    const preview = await agentJson<FilePreview>(
      `/fs/read?path=${encodeURIComponent(rawPath)}`,
      { userEmail: session.email }
    )
    return NextResponse.json(preview, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (err) {
    if (err instanceof AgentError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
