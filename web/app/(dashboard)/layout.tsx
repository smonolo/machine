import { redirect } from 'next/navigation'
import { AppShell } from '@/components/AppShell'
import { getAgentConfig } from '@/lib/agent'
import { getSession } from '@/lib/session'

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()
  if (!session) {
    redirect('/login')
  }

  const { isConfigured } = getAgentConfig()

  return (
    <AppShell userEmail={session.email} agentConfigured={isConfigured}>
      {children}
    </AppShell>
  )
}
