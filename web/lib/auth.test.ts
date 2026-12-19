import { afterEach, describe, expect, it } from 'vitest'
import {
  createSessionToken,
  isEmailAllowed,
  sanitizeNextPath,
  verifySessionToken,
} from './auth'

const ORIGINAL_SECRET = process.env.AUTH_SECRET
const ORIGINAL_ALLOWED = process.env.ALLOWED_EMAILS

afterEach(() => {
  process.env.AUTH_SECRET = ORIGINAL_SECRET
  process.env.ALLOWED_EMAILS = ORIGINAL_ALLOWED
})

describe('auth', () => {
  it('denies all emails when ALLOWED_EMAILS is unset', () => {
    delete process.env.ALLOWED_EMAILS
    expect(isEmailAllowed('user@example.com')).toBe(false)
  })

  it('matches allowlisted emails case-insensitively', () => {
    process.env.ALLOWED_EMAILS = 'Alice@Example.com, bob@example.com'
    expect(isEmailAllowed('alice@example.com')).toBe(true)
    expect(isEmailAllowed('BOB@EXAMPLE.COM')).toBe(true)
    expect(isEmailAllowed('eve@example.com')).toBe(false)
  })

  it('sanitizes next paths against open redirects', () => {
    expect(sanitizeNextPath('/files')).toBe('/files')
    expect(sanitizeNextPath('//evil.com')).toBe('/')
    expect(sanitizeNextPath('https://evil.com')).toBe('/')
    expect(sanitizeNextPath('/login')).toBe('/')
    expect(sanitizeNextPath('/api/auth/google')).toBe('/')
  })

  it('creates and verifies HMAC-signed session tokens', async () => {
    process.env.AUTH_SECRET = 'test-auth-secret-value-123456'
    process.env.ALLOWED_EMAILS = 'owner@example.com'

    const token = await createSessionToken({
      email: 'owner@example.com',
      name: 'Owner',
      picture: null,
    })

    const session = await verifySessionToken(token)
    expect(session?.email).toBe('owner@example.com')

    // Removing email from allowlist invalidates the session immediately
    process.env.ALLOWED_EMAILS = 'other@example.com'
    expect(await verifySessionToken(token)).toBeNull()
  })
})
