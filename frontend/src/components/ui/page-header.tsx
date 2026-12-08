import type { ReactNode } from 'react'

type PageHeaderProps = {
  title: string
  /** One short line under the title, usually a count. */
  meta?: ReactNode
  /** The screen's main control, on the right. */
  children?: ReactNode
}

export function PageHeader({ title, meta, children }: PageHeaderProps) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-6 border-0 border-b border-solid border-rule-strong pb-4">
      <div>
        <h1 className="m-0 text-2xl leading-none font-semibold tracking-tight">{title}</h1>
        {meta ? <p className="m-0 mt-2.5 text-muted">{meta}</p> : null}
      </div>
      {children}
    </header>
  )
}
