import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { signAgentRequest } from './agent'

describe('signAgentRequest', () => {
  it('matches the Go agent HMAC-SHA256 signing format', () => {
    const secret = 'super-secret-agent-key-12345'
    const timestamp = '1700000000'
    const method = 'POST'
    const pathWithQuery = '/exec'
    const body = '{"command":"echo hi"}'

    const bodyHash = crypto.createHash('sha256').update(body).digest('hex')
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}\n${method}\n${pathWithQuery}\n${bodyHash}`)
      .digest('hex')

    expect(
      signAgentRequest(secret, timestamp, method, pathWithQuery, body)
    ).toBe(expected)
  })
})
