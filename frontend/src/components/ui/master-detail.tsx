import type { ReactNode } from 'react'

type MasterDetailProps = {
  /** The left column: usually a form and a list of ListItem. */
  list: ReactNode
  /** The selected item. */
  children?: ReactNode
  /** Shown on wide windows while nothing is selected. */
  placeholder?: string
}

/** A list beside the selected item; stacked on narrow windows. */
export function MasterDetail({ list, children, placeholder }: MasterDetailProps) {
  const alone = !children && !placeholder
  return (
    <div className="flex items-start gap-8 motion-safe:animate-settle max-lg:flex-col max-lg:items-stretch">
      <div
        className={`flex min-w-0 flex-col gap-4 ${alone ? 'w-full max-w-xl' : 'w-72 shrink-0 max-lg:w-full'}`}
      >
        {list}
      </div>
      {children ? (
        <div className="min-w-0 flex-1 border-0 border-l border-solid border-rule pl-6 max-lg:border-t max-lg:border-l-0 max-lg:border-rule-strong max-lg:pt-6 max-lg:pl-0">
          {children}
        </div>
      ) : placeholder ? (
        <aside className="min-w-0 flex-1 border border-dashed border-rule-strong p-6 text-sm text-muted max-lg:hidden">
          {placeholder}
        </aside>
      ) : null}
    </div>
  )
}
