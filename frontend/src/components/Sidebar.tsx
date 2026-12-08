import { MoonIcon, SunIcon } from '@/components/Icons'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Theme } from '@/types'

type SidebarProps<View extends string> = {
  items: readonly { view: View; label: string; no: string }[]
  current: View
  theme: Theme
  onNavigate: (view: View) => void
  onToggleTheme: () => void
}

/** Left rail on wide windows, a top bar below 1024px. */
export function Sidebar<View extends string>({
  items,
  current,
  theme,
  onNavigate,
  onToggleTheme,
}: SidebarProps<View>) {
  const themeLabel = theme === 'dark' ? 'Light theme' : 'Dark theme'
  return (
    <aside
      className={cn(
        'sticky top-0 flex h-screen w-58 shrink-0 flex-col gap-8 self-start overflow-y-auto border-0 border-r border-solid border-rule px-5 py-6',
        'max-lg:z-20 max-lg:h-auto max-lg:w-full max-lg:flex-row max-lg:items-center max-lg:justify-between max-lg:gap-4 max-lg:self-stretch max-lg:border-r-0 max-lg:border-b max-lg:border-rule-strong max-lg:bg-ground max-lg:px-4 max-lg:py-3 max-sm:flex-wrap max-sm:gap-y-2.5',
      )}
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-xl leading-none font-semibold tracking-tight max-lg:text-lg">
          Neiro
        </span>
        <span className="font-mono text-xs tracking-wide text-muted uppercase max-lg:hidden">
          Personal catalogue
        </span>
      </div>

      <nav
        className="flex flex-col border-0 border-t border-solid border-rule max-lg:flex-row max-lg:gap-1 max-lg:border-t-0 max-sm:order-last max-sm:w-full"
        aria-label="Navigasi utama"
      >
        {items.map((item) => {
          const active = current === item.view
          return (
            <button
              key={item.view}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.view)}
              className={cn(
                'flex cursor-pointer appearance-none items-center gap-2.5 border-0 border-b border-solid border-rule bg-transparent px-0 py-2.5 text-left font-mono text-xs tracking-wide uppercase hover:text-ink',
                'max-lg:h-10 max-lg:border max-lg:border-transparent max-lg:px-2.5 max-lg:py-0 max-sm:flex-1 max-sm:justify-center',
                active ? 'text-ink max-lg:border-rule-strong' : 'text-muted',
              )}
            >
              <span
                className={cn(
                  'inline-flex size-6 shrink-0 items-center justify-center border border-solid max-lg:hidden',
                  active ? 'border-accent bg-accent text-accent-ink' : 'border-rule text-muted',
                )}
              >
                {item.no}
              </span>
              {item.label}
            </button>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2 max-lg:mt-0">
        <Button
          variant="subtle"
          className="justify-start text-muted hover:not-disabled:text-ink max-lg:size-10 max-lg:justify-center max-lg:p-0"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
        >
          {theme === 'dark' ? (
            <SunIcon size={16} aria-hidden="true" />
          ) : (
            <MoonIcon size={16} aria-hidden="true" />
          )}
          <span className="max-lg:hidden">{themeLabel}</span>
        </Button>
        <span className="font-mono text-xs text-muted max-lg:hidden">v{__APP_VERSION__}</span>
      </div>
    </aside>
  )
}
