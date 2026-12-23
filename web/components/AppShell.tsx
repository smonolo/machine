'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  FolderClock,
  FolderOpen,
  Info,
  KeyRound,
  LogOut,
  Menu,
  Network,
  PauseCircle,
  Radio,
  ScrollText,
  Server,
  Sparkles,
  Terminal,
  Timer,
  Users,
  X,
} from 'lucide-react'
import { AiChatDrawer } from '@/components/AiChatDrawer'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type IconComponent = React.ComponentType<{
  className?: string
  strokeWidth?: number
}>

type SubItem = {
  id: string
  label: string
  icon: IconComponent
}

const NAV_ITEMS: {
  href: string
  label: string
  icon: IconComponent
}[] = [
  {
    href: '/',
    label: 'Monitor',
    icon: Activity,
  },
  {
    href: '/services',
    label: 'Services',
    icon: Server,
  },
  {
    href: '/cron',
    label: 'Cron',
    icon: Clock,
  },
  {
    href: '/network',
    label: 'Network',
    icon: Network,
  },
  {
    href: '/users',
    label: 'Users',
    icon: Users,
  },
  {
    href: '/logs',
    label: 'Logs',
    icon: ScrollText,
  },
  {
    href: '/files',
    label: 'Files',
    icon: FolderOpen,
  },
  {
    href: '/shell',
    label: 'Shell',
    icon: Terminal,
  },
]

const SECTION_SUBS: Record<string, SubItem[]> = {
  '/services': [
    { id: 'all', label: 'All services', icon: Server },
    { id: 'active', label: 'Active', icon: CheckCircle2 },
    { id: 'failed', label: 'Failed', icon: AlertCircle },
    { id: 'inactive', label: 'Inactive', icon: PauseCircle },
  ],
  '/cron': [
    { id: 'jobs', label: 'Cron jobs', icon: Clock },
    { id: 'timers', label: 'Systemd timers', icon: Timer },
    { id: 'scripts', label: 'Periodic dirs', icon: FolderClock },
  ],
  '/network': [
    { id: 'interfaces', label: 'Interfaces', icon: Network },
    { id: 'ports', label: 'Listening ports', icon: Radio },
  ],
  '/users': [
    { id: 'login', label: 'Login users', icon: KeyRound },
    { id: 'all', label: 'All users', icon: Users },
    { id: 'sessions', label: 'Active sessions', icon: Activity },
  ],
}

export function AppShell({
  agentConfigured,
  children,
}: {
  agentConfigured: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)

  const activeItem =
    NAV_ITEMS.find(item =>
      item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
    ) ?? null
  const activeSubs = activeItem ? (SECTION_SUBS[activeItem.href] ?? null) : null
  const activeSubParam = searchParams.get('sub')

  const [sidebarView, setSidebarView] = useState<'root' | 'section'>(
    activeSubs ? 'section' : 'root'
  )

  useEffect(() => {
    setSidebarView(activeSubs ? 'section' : 'root')
  }, [activeSubs])

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

  useEffect(() => {
    if (!infoOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [infoOpen])

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'manual',
      })
    } finally {
      window.location.assign('/login')
    }
  }

  const renderRootSidebar = () => (
    <div className="flex h-full flex-col bg-surface">
      <div className="flex h-11 shrink-0 items-center justify-end border-b border-border px-2.5 lg:hidden">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label="Close sidebar"
          onClick={() => setMobileOpen(false)}
        >
          <X className="size-4" strokeWidth={1.75} />
        </Button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto p-2">
        <ul className="flex flex-col gap-0.5">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon
            const active = activeItem?.href === item.href
            const hasSubs = Boolean(SECTION_SUBS[item.href])

            return (
              <li key={item.href}>
                {active && hasSubs ? (
                  <button
                    type="button"
                    onClick={() => setSidebarView('section')}
                    className="flex min-h-10 w-full items-center gap-2.5 rounded-[0.625rem] bg-surface-muted px-2.5 py-2 text-left text-[13px] font-medium text-fg transition-colors hover:bg-surface-muted/80 sm:min-h-9"
                  >
                    <Icon
                      className="size-4 shrink-0 text-fg"
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                ) : (
                  <Link
                    href={item.href}
                    onClick={() => {
                      if (hasSubs) {
                        setSidebarView('section')
                      }
                      setMobileOpen(false)
                    }}
                    className={cn(
                      'flex min-h-10 items-center gap-2.5 rounded-[0.625rem] px-2.5 py-2 text-[13px] transition-colors sm:min-h-9',
                      active
                        ? 'bg-surface-muted font-medium text-fg'
                        : 'text-fg hover:bg-surface-hover'
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-4 shrink-0',
                        active ? 'text-fg' : 'text-muted'
                      )}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )

  const renderSectionSidebar = (itemHref: string, subs: SubItem[]) => {
    const currentSub =
      activeSubParam && subs.some(s => s.id === activeSubParam)
        ? activeSubParam
        : subs[0]?.id

    return (
      <div className="flex h-full flex-col bg-surface">
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border px-2">
          <button
            type="button"
            onClick={() => setSidebarView('root')}
            className="flex h-8 min-w-0 flex-1 items-center gap-1.5 rounded-[0.625rem] px-2 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-hover hover:text-fg"
          >
            <ChevronLeft className="size-4 shrink-0" strokeWidth={1.75} />
            <span className="truncate">Back</span>
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 lg:hidden"
            aria-label="Close sidebar"
            onClick={() => setMobileOpen(false)}
          >
            <X className="size-4" strokeWidth={1.75} />
          </Button>
        </div>

        <nav
          aria-label={`${activeItem?.label ?? 'Section'} navigation`}
          className="flex-1 overflow-y-auto p-2"
        >
          <ul className="flex flex-col gap-0.5">
            {subs.map(sub => {
              const Icon = sub.icon
              const isActive = currentSub === sub.id
              return (
                <li key={sub.id}>
                  <Link
                    href={`${itemHref}?sub=${encodeURIComponent(sub.id)}`}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex min-h-10 items-center gap-2.5 rounded-[0.625rem] px-2.5 py-2 text-[13px] transition-colors sm:min-h-9',
                      isActive
                        ? 'bg-surface-muted font-medium text-fg'
                        : 'text-fg hover:bg-surface-hover'
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-4 shrink-0',
                        isActive ? 'text-fg' : 'text-muted'
                      )}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{sub.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    )
  }

  const navContent =
    sidebarView === 'section' && activeItem && activeSubs
      ? renderSectionSidebar(activeItem.href, activeSubs)
      : renderRootSidebar()

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Full-width top bar matching database project */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 pt-[env(safe-area-inset-top)] sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Toggle sidebar"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="size-4" strokeWidth={1.75} />
          </Button>

          <Link
            href="/"
            className="flex items-center gap-2 transition-opacity hover:opacity-70"
          >
            <span
              className="size-5 shrink-0 rounded-[0.375rem] bg-brand sm:size-6"
              aria-hidden="true"
            />
            <span className="text-[15px] font-bold tracking-[-0.3px] text-fg">
              Machine
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="AI Assistant"
            title="AI Assistant"
            onClick={() => setAiOpen(true)}
          >
            <Sparkles className="size-4" strokeWidth={1.75} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Machine information"
            title="Information"
            onClick={() => setInfoOpen(true)}
          >
            <Info className="size-4" strokeWidth={1.75} />
          </Button>
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Sign out"
            title="Sign out"
            onClick={() => void handleLogout()}
          >
            <LogOut className="size-4" strokeWidth={1.75} />
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:block">
          {navContent}
        </aside>

        {/* Mobile slide-over drawer */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-68 max-w-[85vw] border-r border-border bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl">
              {navContent}
            </aside>
          </div>
        ) : null}

        {/* Full-width scrollable main content matching database */}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-canvas p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          <div className="flex w-full flex-col gap-4">{children}</div>
        </main>
      </div>

      {infoOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px] dark:bg-black/80"
            onClick={() => setInfoOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Machine information"
            className="relative z-10 flex max-h-[min(90dvh,40rem)] w-full max-w-sm flex-col gap-4 overflow-y-auto rounded-[1rem] border border-border bg-surface p-5 shadow-lg sm:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-fg">Information</h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close information"
                onClick={() => setInfoOpen(false)}
              >
                <X className="size-4" strokeWidth={1.75} />
              </Button>
            </div>

            <dl className="divide-y divide-border overflow-hidden rounded-[0.75rem] border border-border bg-canvas/50">
              <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-[12.5px]">
                <dt className="shrink-0 text-muted">Agent</dt>
                <dd className="min-w-0 truncate text-right">
                  <span className="inline-flex items-center gap-1.5 text-fg">
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        agentConfigured ? 'bg-emerald-500' : 'bg-danger'
                      )}
                      aria-hidden="true"
                    />
                    {agentConfigured ? 'Configured' : 'Unconfigured'}
                  </span>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      ) : null}

      <AiChatDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        activePage={pathname}
      />
    </div>
  )
}
