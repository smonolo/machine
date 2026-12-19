export type ProcessInfo = {
  pid: number
  user: string
  cpu: number
  memory: number
  command: string
}

export type MetricsSnapshot = {
  timestamp: number
  hostname: string
  os: string
  arch: string
  kernel: string
  cpus: number
  uptimeSeconds: number
  loadAvg: [number, number, number]
  cpu: {
    usagePercent: number
  }
  memory: {
    totalBytes: number
    usedBytes: number
    availableBytes: number
    usagePercent: number
  }
  disk: {
    path: string
    totalBytes: number
    usedBytes: number
    freeBytes: number
    usagePercent: number
  }
  processes: ProcessInfo[]
}

export type FileEntry = {
  name: string
  path: string
  isDir: boolean
  size: number
  mode: string
  modTime: number
}

export type DirectoryListing = {
  path: string
  parent: string | null
  allowedRoots: string[]
  entries: FileEntry[]
}

export type FilePreview = {
  path: string
  name: string
  size: number
  truncated: boolean
  isBinary: boolean
  content: string
}

export type ExecResult = {
  command: string
  cwd: string
  stdout: string
  stderr: string
  exitCode: number
  timedOut: boolean
  truncated: boolean
  durationMs: number
}
