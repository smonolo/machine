import { NextResponse } from 'next/server'
import { z } from 'zod'
import { AgentError, agentJson } from '@/lib/agent'
import { isSameOriginRequest } from '@/lib/auth'
import { getSession } from '@/lib/session'
import type { ExecResult } from '@/lib/types'

export const dynamic = 'force-dynamic'

const execSchema = z.object({
  command: z.string().trim().min(1, 'Command is required').max(4_000),
  cwd: z.string().max(1_024).optional().default(''),
  timeoutSeconds: z.number().int().min(1).max(60).optional().default(15),
})

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let parsedBody: z.infer<typeof execSchema>
  try {
    const raw = await request.json()
    const result = execSchema.safeParse(raw)
    if (!result.success) {
      return NextResponse.json(
        { error: result.error.issues[0]?.message || 'Invalid request' },
        { status: 400 }
      )
    }
    parsedBody = result.data
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const execResult = await agentJson<ExecResult>('/exec', {
      method: 'POST',
      body: JSON.stringify(parsedBody),
      userEmail: session.email,
      timeoutMs: (parsedBody.timeoutSeconds + 5) * 1000,
    })
    return NextResponse.json(execResult, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (err) {
    if (err instanceof AgentError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
