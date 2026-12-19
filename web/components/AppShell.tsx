'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  ChevronRight,
  Clock,
  FolderOpen,
  LogOut,
  Menu,
  Network,
  ScrollText,
  Server,
  Sparkles,
  Terminal,
  Users,
  X,
} from 'lucide-react'
import { AiChatDrawer } from '@/components/AiChatDrawer'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  {
    href: '/',
    label: 'Monitor',
    description: 'Overview, charts & disks',
    icon: Activity,
  },
  {
    href: '/services',
    label: 'Services',
    description: 'Systemd units & states',
    icon: Server,
  },
  {
    href: '/cron',
    label: 'Cron',
    description: 'Crontabs & systemd timers',
    icon: Clock,
  },
  {
    href: '/network',
    label: 'Network',
    description: 'Interfaces & listening ports',
    icon: Network,
  },
  {
    href: '/users',
    label: 'Users',
    description: 'Logins, groups & sessions',
    icon: Users,
  },
  {
    href: '/logs',
    label: 'Logs',
    description: 'Systemd journal entries',
    icon: ScrollText,
  },
  {
    href: '/files',
    label: 'Files',
    description: 'Read-only filesystem browser',
    icon: FolderOpen,
  },
  {
    href: '/shell',
    label: 'Shell',
    description: 'Bounded web console',
    icon: Terminal,
  },
]

export function AppShell({
  userEmail,
  agentConfigured,
  children,
}: {
  userEmail: string
  agentConfigured: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)

  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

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

  const navContent = (
    <div className="flex h-full flex-col justify-between gap-2 p-2.5">
      <div className="flex flex-col gap-2">
        <div className="flex h-9 items-center justify-between px-1.5 lg:hidden">
          <span className="text-[12px] font-semibold tracking-wider text-muted uppercase">
            Sections
          </span>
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

        <nav aria-label="Main navigation">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map(item => {
              const Icon = item.icon
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href)
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex min-h-[48px] w-full items-center gap-2.5 rounded-[0.75rem] px-3 py-2 text-left text-fg transition-colors',
                      active
                        ? 'bg-surface-muted hover:bg-surface-muted/80'
                        : 'hover:bg-surface-hover'
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-5 shrink-0',
                        active ? 'text-fg' : 'text-muted'
                      )}
                      strokeWidth={1.75}
                    />
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block truncate text-[13px]',
                          active ? 'font-semibold' : 'font-medium'
                        )}
                      >
                        {item.label}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        {item.description}
                      </span>
                    </span>
                    <ChevronRight
                      className={cn(
                        'size-3.5 shrink-0',
                        active ? 'text-muted' : 'text-placeholder'
                      )}
                      strokeWidth={1.75}
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>

      <div className="flex flex-col gap-1 border-t border-border px-2 pt-2.5 pb-1">
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              agentConfigured ? 'bg-emerald-500' : 'bg-danger'
            )}
            aria-hidden="true"
          />
          <span className="truncate text-[11.5px] text-muted">
            {agentConfigured ? 'Agent configured' : 'Agent unconfigured'}
          </span>
        </div>
        <span
          className="truncate text-[11px] text-placeholder"
          title={userEmail}
        >
          {userEmail}
        </span>
      </div>
    </div>
  )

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
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Sign out"
            title={`Sign out (${userEmail})`}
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

      <AiChatDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        activePage={pathname}
      />
    </div>
  )
}
