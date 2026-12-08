import type { ReactNode } from 'react'
import { Button } from './button'

type FileButtonProps = {
  /** Accessible name and tooltip; the button usually shows only an icon. */
  label: string
  accept: string
  multiple?: boolean
  /** The children already say the label, so it is not repeated for screen readers. */
  visibleText?: boolean
  size?: 'md' | 'lg' | 'icon' | 'icon-lg'
  onFiles: (files: File[]) => void
  children: ReactNode
}

/** A button that opens the system file picker. */
export function FileButton({
  label,
  accept,
  multiple,
  visibleText = false,
  size = 'icon',
  onFiles,
  children,
}: FileButtonProps) {
  return (
    <Button asChild size={size}>
      <label title={label} className="relative overflow-hidden">
        {children}
        {visibleText || typeof children === 'string' ? null : (
          <span className="sr-only">{label}</span>
        )}
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(event) => {
            onFiles(Array.from(event.target.files ?? []))
            event.target.value = ''
          }}
        />
      </label>
    </Button>
  )
}
