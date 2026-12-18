import { DownloadIcon, MoonIcon, SunIcon } from '@/components/Icons'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Theme } from '@/types'

type SidebarProps<View extends string> = {
  items: readonly { view: View; label: string }[]
  current: View
  theme: Theme
  onNavigate: (view: View) => void
  onToggleTheme: () => void
  /** A newer release, when there is one. */
  update?: { label: string; onOpen: () => void }
}

/** Left rail on wide windows, a top bar below 1024px. */
export function Sidebar<View extends string>({
  items,
  current,
  theme,
  onNavigate,
  onToggleTheme,
  update,
}: SidebarProps<View>) {
  const themeLabel = theme === 'dark' ? 'Light theme' : 'Dark theme'
  return (
    <aside
      className={cn(
        // Fixed, not sticky: WebKitGTK repaints a sticky element that has backdrop-filter while scrolling.
        'glass max-lg:glass-strong flex flex-col gap-8 overflow-y-auto rounded-panel px-4 py-5 lg:fixed lg:top-3 lg:left-3 lg:h-rail lg:w-58',
        'max-lg:sticky max-lg:top-float max-lg:z-20 max-lg:m-3 max-lg:mb-0 max-lg:flex-row max-lg:items-center max-lg:justify-between max-lg:gap-4 max-lg:self-stretch max-lg:px-4 max-lg:py-2.5 max-sm:flex-wrap max-sm:gap-y-2.5',
      )}
    >
      <div className="flex flex-col gap-1 px-2 max-lg:px-0">
        <span className="text-xl leading-none font-semibold tracking-tight max-lg:text-lg">
          Neiro
        </span>
        <span className="text-sm text-muted max-lg:hidden">Personal catalogue</span>
      </div>

      <nav
        className="flex flex-col gap-1 max-lg:flex-row max-sm:order-last max-sm:w-full"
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
                'flex h-10 cursor-pointer appearance-none items-center gap-2.5 rounded-control border-0 px-3 text-left font-sans text-sm font-medium transition-colors',
                'max-sm:flex-1 max-sm:justify-center',
                active
                  ? 'bg-ink/12 text-ink'
                  : 'bg-transparent text-muted hover:bg-ink/6 hover:text-ink',
              )}
            >
              {item.label}
            </button>
          )
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2 max-lg:mt-0 max-lg:flex-row">
        <Button
          variant="subtle"
          className="justify-start text-muted hover:not-disabled:text-ink max-lg:size-10 max-lg:justify-center max-lg:rounded-pill max-lg:p-0"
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
        {update ? (
          <Button
            className="justify-start tabular-nums max-lg:size-10 max-lg:justify-center max-lg:rounded-pill max-lg:p-0"
            onClick={update.onOpen}
            aria-label={update.label}
          >
            <DownloadIcon size={16} className="text-accent-strong" aria-hidden="true" />
            <span className="max-lg:hidden">{update.label}</span>
          </Button>
        ) : null}
        <span className="px-2 text-xs text-muted tabular-nums max-lg:hidden">v{__APP_VERSION__}</span>
      </div>
    </aside>
  )
}
