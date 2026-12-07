import type { ReactNode } from 'react'

type TopBarProps = {
  title: string
  description?: string
  actions?: ReactNode
}

/** Header produk. Judul memakai nama app, bukan nomor day. */
export function TopBar({ title, description, actions }: TopBarProps) {
  return (
    <header className="topbar">
      <div>
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions}
    </header>
  )
}
