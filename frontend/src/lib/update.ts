import { useCallback, useEffect, useState } from 'react'

export type UpdateState = 'idle' | 'downloading' | 'installing' | 'installed' | 'failed'

/** What GET /api/update answers (internal/update). */
export type UpdateStatus = {
  current: string
  latest?: string
  available: boolean
  notes?: string
  /** False where the app cannot replace itself: the release is only announced. */
  canInstall: boolean
  state: UpdateState
  percent: number
  error?: string
}

const URL = '/api/update'
const POLL_MS = 500

/**
 * The changes listed in a release's notes, without GitHub's authors and links.
 * Sections after the changes (new contributors, the full changelog) are left out.
 */
export function releaseChanges(notes: string): string[] {
  const changes: string[] = []
  for (const line of notes.split('\n').map((raw) => raw.trim())) {
    if (line.startsWith('#') && changes.length > 0) break
    const item = /^[*-]\s+(.+)$/.exec(line)?.[1]
    if (item) changes.push(item.replace(/\s+by @\S+ in https?:\/\/\S+$/, ''))
  }
  return changes
}

/** The text of the button that opens the update dialog. */
export function updateLabel(status: UpdateStatus): string {
  if (status.state === 'downloading') return `Downloading ${status.percent}%`
  if (status.state === 'installing') return 'Installing…'
  if (status.state === 'installed') return 'Restart to update'
  return `Update to v${status.latest}`
}

export function isBusy(state: UpdateState): boolean {
  return state === 'downloading' || state === 'installing'
}

// Builds that do not update themselves have no such endpoint.
async function read(response: Response): Promise<UpdateStatus | null> {
  if (!response.headers.get('Content-Type')?.includes('application/json')) return null
  const body = (await response.json()) as Partial<UpdateStatus>
  return typeof body.available === 'boolean' ? (body as UpdateStatus) : null
}

/** The newer release, if there is one, and what can be done with it. */
export function useUpdate() {
  const [status, setStatus] = useState<UpdateStatus | null>(null)

  const load = useCallback(async (path = URL, method = 'GET') => {
    try {
      const next = await read(await fetch(path, { method }))
      if (next) setStatus(next)
    } catch {
      // Offline or closing: keep what is shown.
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const busy = status !== null && isBusy(status.state)
  useEffect(() => {
    if (!busy) return
    const timer = window.setInterval(() => void load(), POLL_MS)
    return () => window.clearInterval(timer)
  }, [busy, load])

  return {
    status,
    install: () => void load(`${URL}/install`, 'POST'),
    restart: () => void fetch(`${URL}/restart`, { method: 'POST' }),
    openPage: () => void fetch(`${URL}/open`, { method: 'POST' }),
  }
}
