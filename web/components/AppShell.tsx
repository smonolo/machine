'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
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
  { href: '/', label: 'Monitor', icon: Activity },
  { href: '/services', label: 'Services', icon: Server },
  { href: '/network', label: 'Network', icon: Network },
  { href: '/users', label: 'Users', icon: Users },
  { href: '/logs', label: 'Logs', icon: ScrollText },
  { href: '/files', label: 'Files', icon: FolderOpen },
  { href: '/shell', label: 'Shell', icon: Terminal },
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

  const navContent = (
    <div className="flex h-full flex-col justify-between gap-4 p-3">
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between px-2 pt-1">
          <Link
            href="/"
            className="flex items-center gap-2.5"
            onClick={() => setMobileOpen(false)}
          >
            <span
              className="size-5 shrink-0 rounded-[0.35rem] bg-brand"
              aria-hidden="true"
            />
            <span className="text-[16px] font-bold tracking-[-0.35px] text-fg">
              Machine
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X className="size-4" />
          </Button>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center gap-2.5 rounded-[0.625rem] px-2.5 py-2 text-[13px] font-medium transition-colors',
                  active
                    ? 'bg-surface-muted text-fg'
                    : 'text-muted hover:bg-surface-muted/60 hover:text-fg'
                )}
              >
                <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-2 border-t border-border pt-3">
        <div className="flex items-center gap-2 px-2">
          <span
            className={cn(
              'size-2 shrink-0 rounded-full',
              agentConfigured ? 'bg-emerald-500' : 'bg-danger'
            )}
            aria-hidden="true"
          />
          <span className="truncate text-[12px] text-muted">
            {agentConfigured ? 'Agent configured' : 'Agent unconfigured'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 px-2">
          <span className="truncate text-[12px] text-muted" title={userEmail}>
            {userEmail}
          </span>
          <form action="/api/auth/logout" method="POST">
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="size-3.5" strokeWidth={1.75} />
            </Button>
          </form>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 border-r border-border bg-surface md:block">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-border bg-surface pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-lg">
            {navContent}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-surface px-4 pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="size-4" />
            </Button>
            <span className="text-[13px] font-medium text-fg">
              {NAV_ITEMS.find(item =>
                item.href === '/'
                  ? pathname === '/'
                  : pathname.startsWith(item.href)
              )?.label ?? 'Machine'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => setAiOpen(true)}>
              <Sparkles className="size-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Ask AI</span>
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
            {children}
          </div>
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
