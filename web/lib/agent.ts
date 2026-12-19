import crypto from 'node:crypto'

export type AgentConfig = {
  url: string
  secret: string
  isConfigured: boolean
}

export class AgentError extends Error {
  status: number

  constructor(message: string, status = 502) {
    super(message)
    this.name = 'AgentError'
    this.status = status
  }
}

export function getAgentConfig(): AgentConfig {
  const url = process.env.AGENT_URL?.trim().replace(/\/+$/, '') || ''
  const secret = process.env.AGENT_SECRET?.trim() || ''
  return {
    url,
    secret,
    isConfigured: Boolean(url && secret.length >= 16),
  }
}

export function signAgentRequest(
  secret: string,
  timestamp: string,
  method: string,
  pathWithQuery: string,
  body: string
): string {
  const bodyHash = crypto.createHash('sha256').update(body).digest('hex')
  const payload = [
    timestamp,
    method.toUpperCase(),
    pathWithQuery,
    bodyHash,
  ].join('\n')
  return crypto.createHmac('sha256', secret).update(payload).digest('hex')
}

export async function agentFetch(
  pathWithQuery: string,
  options: {
    method?: 'GET' | 'POST'
    body?: string
    userEmail?: string
    timeoutMs?: number
  } = {}
): Promise<Response> {
  const config = getAgentConfig()
  if (!config.isConfigured) {
    throw new AgentError(
      'Agent is not configured. Set AGENT_URL and AGENT_SECRET (min 16 chars).',
      503
    )
  }

  const method = options.method ?? 'GET'
  const body = options.body ?? ''
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = signAgentRequest(
    config.secret,
    timestamp,
    method,
    pathWithQuery,
    body
  )

  const headers: Record<string, string> = {
    'X-Machine-Timestamp': timestamp,
    'X-Machine-Signature': signature,
  }
  if (options.userEmail) {
    headers['X-Machine-User'] = options.userEmail.replace(/[\r\n]+/g, '')
  }
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json'
  }

  const targetUrl = `${config.url}${pathWithQuery}`
  try {
    const res = await fetch(targetUrl, {
      method,
      headers,
      body: method === 'POST' ? body : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
    })
    return res
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Could not reach VM agent'
    throw new AgentError(`Agent request failed: ${message}`, 502)
  }
}

export async function agentJson<T>(
  pathWithQuery: string,
  options?: Parameters<typeof agentFetch>[1]
): Promise<T> {
  const res = await agentFetch(pathWithQuery, options)
  if (!res.ok) {
    let message = `Agent returned HTTP ${res.status}`
    try {
      const data = (await res.json()) as { error?: string }
      if (data.error) message = data.error
    } catch {
      // Keep default message
    }
    throw new AgentError(message, res.status)
  }
  return (await res.json()) as T
}
