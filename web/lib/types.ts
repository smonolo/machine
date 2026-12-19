export type ProcessInfo = {
  pid: number
  user: string
  cpu: number
  memory: number
  command: string
}

export type DiskMetrics = {
  device?: string
  path: string
  fsType?: string
  totalBytes: number
  usedBytes: number
  freeBytes: number
  usagePercent: number
}

export type NetworkMetrics = {
  rxBytes: number
  txBytes: number
  rxPerSec: number
  txPerSec: number
}

export type MetricsSnapshot = {
  timestamp: number
  hostname: string
  os: string
  arch: string
  kernel: string
  agentVersion?: string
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
    swapTotalBytes?: number
    swapUsedBytes?: number
    usagePercent: number
  }
  disk: DiskMetrics
  disks?: DiskMetrics[]
  network?: NetworkMetrics
  processes: ProcessInfo[]
}

export type SystemUser = {
  username: string
  uid: number
  gid: number
  home: string
  shell: string
  groups: string[]
  canLogin: boolean
  loggedIn: boolean
}

export type ActiveSession = {
  username: string
  tty: string
  loginAt: string
  from: string
}

export type UsersResponse = {
  users: SystemUser[]
  sessions: ActiveSession[]
}

export type ServiceInfo = {
  unit: string
  load: string
  active: string
  sub: string
  description: string
}

export type ServicesResponse = {
  services: ServiceInfo[]
}

export type CronJob = {
  schedule: string
  user: string
  command: string
  source: string
}

export type CronDirEntry = {
  period: string
  name: string
  path: string
  enabled: boolean
}

export type SystemdTimer = {
  unit: string
  activates: string
  next: string
  last: string
}

export type CronResponse = {
  jobs: CronJob[]
  dirEntries: CronDirEntry[]
  timers: SystemdTimer[]
}

export type NetworkInterface = {
  name: string
  mac: string
  flags: string
  addresses: string[]
}

export type ListeningPort = {
  protocol: string
  local: string
  state: string
  process: string
}

export type NetworkResponse = {
  interfaces: NetworkInterface[]
  ports: ListeningPort[]
}

export type LogsResponse = {
  unit: string
  lines: string[]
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
