import type { ReactNode } from 'react'

/** A control with its visible label. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="font-mono text-xs tracking-wide text-muted uppercase">{label}</span>
      {children}
    </label>
  )
}
