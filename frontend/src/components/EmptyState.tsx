import type { ReactNode } from 'react'

type EmptyStateProps = {
  title: string
  description: string
  illustration?: string
  action?: ReactNode
}

export function EmptyState({ title, description, illustration, action }: EmptyStateProps) {
  return (
    <section className="empty" aria-live="polite">
      {illustration ? (
        <img className="empty-mascot" src={illustration} alt="" width={144} height={144} />
      ) : null}
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </section>
  )
}
