import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { CheckIcon, ChevronDownIcon } from '@/components/Icons'
import { cn } from '@/lib/utils'

type SelectProps = {
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
  /** Names the control for screen readers; there is no visible label. */
  'aria-label': string
  /** md matches buttons in a toolbar; lg matches text fields. */
  selectSize?: 'md' | 'lg'
  disabled?: boolean
  /** Sizes the control, e.g. `w-40`. Its width does not follow the chosen option. */
  className?: string
}

/**
 * A dropdown drawn here instead of a native <select>: WebKitGTK, the desktop
 * window's engine, draws the closed one as a grey button and the open list as a
 * system menu, and neither can be styled.
 */
export function Select({
  value,
  options,
  onChange,
  selectSize = 'md',
  disabled,
  className,
  ...rest
}: SelectProps) {
  const [open, setOpen] = useState(false)
  const [above, setAbove] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()
  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = options[selectedIndex]

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  function show() {
    const rect = root.current?.getBoundingClientRect()
    if (rect) {
      // The list is at most 256px tall; open upwards when it would not fit below.
      const below = window.innerHeight - rect.bottom
      setAbove(below < 272 && rect.top > below)
    }
    setActive(Math.max(selectedIndex, 0))
    setOpen(true)
  }

  function choose(index: number) {
    const option = options[index]
    if (option) onChange(option.value)
    setOpen(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault()
        if (!open) return show()
        const step = event.key === 'ArrowDown' ? 1 : -1
        setActive((index) => Math.min(last, Math.max(0, index + step)))
        return
      }
      case 'Home':
      case 'End':
        if (!open) return
        event.preventDefault()
        setActive(event.key === 'Home' ? 0 : last)
        return
      case 'Enter':
      case ' ':
        event.preventDefault()
        if (open) choose(active)
        else show()
        return
      case 'Escape':
        if (!open) return
        // Escape may also close a dialog around this control; only the list should go.
        event.stopPropagation()
        setOpen(false)
        return
      case 'Tab':
        setOpen(false)
        return
    }
    if (open && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Typing a letter jumps to the next option that starts with it.
      const letter = event.key.toLowerCase()
      const ordered = [...options.keys()].map((index) => (index + active + 1) % options.length)
      const match = ordered.find((index) => options[index].label.toLowerCase().startsWith(letter))
      if (match !== undefined) setActive(match)
    }
  }

  return (
    <span ref={root} className={cn('relative inline-flex min-w-0', className)}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-label={rest['aria-label']}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        className={cn(
          'm-0 flex w-full min-w-0 cursor-pointer appearance-none items-center gap-2 rounded-control border border-solid border-glass-edge bg-ink/8 pr-2.5 pl-3 text-left font-sans text-sm text-ink transition-colors hover:bg-ink/10 aria-expanded:bg-ink/10 disabled:cursor-default disabled:opacity-40',
          selectSize === 'md' ? 'h-9' : 'h-11',
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', value === '' && 'text-muted')}>
          {selected?.label}
        </span>
        <ChevronDownIcon
          size={14}
          aria-hidden="true"
          className={cn('shrink-0 text-muted transition-transform', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={rest['aria-label']}
          className={cn(
            'absolute left-0 z-30 m-0 max-h-64 w-max max-w-96 min-w-full list-none overflow-y-auto glass-strong rounded-control p-1 motion-safe:animate-pop',
            above ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top',
          )}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === value}
              // Keep focus on the button, so the list can be driven from the keyboard.
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(index)}
              className={cn(
                'flex h-9 cursor-pointer items-center gap-3 rounded-chip px-3 text-sm text-ink',
                option.value === value && 'font-medium',
                index === active && 'bg-ink/10',
              )}
            >
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.value === value ? (
                <CheckIcon size={14} aria-hidden="true" className="shrink-0 text-accent-strong" />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </span>
  )
}
