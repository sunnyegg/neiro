import type { ReactNode } from 'react'

type EmptyStateProps = {
  title: string
  description: string
  illustration?: string
  action?: ReactNode
}

export function EmptyState({ title, description, illustration, action }: EmptyStateProps) {
  return (
    <section
      className="flex max-w-xl flex-col items-start gap-1.5 border border-solid border-rule-strong p-6 text-sm text-muted"
      aria-live="polite"
    >
      {illustration ? <img src={illustration} alt="" width={144} height={144} /> : null}
      <h2 className="m-0 text-lg font-semibold tracking-tight text-ink">{title}</h2>
      <p className="m-0">{description}</p>
      {action}
    </section>
  )
}
