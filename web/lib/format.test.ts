import { describe, expect, it } from 'vitest'
import { formatBytes, formatUptime, splitPathBreadcrumbs } from './format'

describe('format helpers', () => {
  it('formats bytes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB')
  })

  it('formats uptime cleanly', () => {
    expect(formatUptime(90)).toBe('1m')
    expect(formatUptime(3_660)).toBe('1h 1m')
    expect(formatUptime(90_060)).toBe('1d 1h 1m')
  })

  it('builds POSIX path breadcrumbs', () => {
    expect(splitPathBreadcrumbs('/')).toEqual([{ label: '/', path: '/' }])
    expect(splitPathBreadcrumbs('/var/log/nginx')).toEqual([
      { label: '/', path: '/' },
      { label: 'var', path: '/var' },
      { label: 'log', path: '/var/log' },
      { label: 'nginx', path: '/var/log/nginx' },
    ])
  })
})
