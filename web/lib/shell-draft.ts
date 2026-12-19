const SHELL_DRAFT_KEY = 'machine-shell-draft'

export function queueShellDraft(command: string): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(SHELL_DRAFT_KEY, command)
  } catch {}
}

export function consumeShellDraft(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const val = window.sessionStorage.getItem(SHELL_DRAFT_KEY)
    if (val) {
      window.sessionStorage.removeItem(SHELL_DRAFT_KEY)
      return val
    }
  } catch {}
  return null
}
