import type { PlaylistEntry } from '@/types'

/** Naik/turun satu entri berdasarkan entryId; aman untuk entri duplikat. */
export function moveEntry(
  entries: PlaylistEntry[],
  entryId: string,
  delta: number,
): PlaylistEntry[] {
  const index = entries.findIndex((entry) => entry.entryId === entryId)
  if (index < 0) return entries
  const target = index + delta
  if (target < 0 || target >= entries.length) return entries
  const next = entries.slice()
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved)
  return next
}

export function removeEntry(entries: PlaylistEntry[], entryId: string): PlaylistEntry[] {
  return entries.filter((entry) => entry.entryId !== entryId)
}

/** Susun ulang seluruh urutan dari daftar entryId; entryId asing diabaikan. */
export function reorderEntries(entries: PlaylistEntry[], order: string[]): PlaylistEntry[] {
  const byId = new Map(entries.map((entry) => [entry.entryId, entry]))
  const next: PlaylistEntry[] = []
  for (const entryId of order) {
    const entry = byId.get(entryId)
    if (entry) {
      next.push(entry)
      byId.delete(entryId)
    }
  }
  for (const entry of byId.values()) next.push(entry)
  return next
}

export function appendEntry(
  entries: PlaylistEntry[],
  songId: string,
  entryId: string,
): PlaylistEntry[] {
  return [...entries, { entryId, songId }]
}
