import { Checkbox } from '@/components/ui/checkbox'
import { formatTime } from '@/lib/format'
import type { ImportPreviewRow } from '@/lib/importModel'
import { cn } from '@/lib/utils'

type ImportPreviewTableProps = {
  rows: ImportPreviewRow[]
  selected: boolean[]
  disabled?: boolean
  onToggle: (index: number) => void
  onToggleAll: (checked: boolean) => void
}

export function ImportPreviewTable({
  rows,
  selected,
  disabled = false,
  onToggle,
  onToggleAll,
}: ImportPreviewTableProps) {
  const ready = rows.filter((row) => row.status === 'recognized').length
  const selectedCount = selected.filter(Boolean).length
  const allSelected = ready > 0 && selectedCount === ready

  const rowClass = 'flex items-center gap-3 py-2 pr-3 pl-2'
  const timeClass = 'shrink-0 font-mono text-xs text-muted tabular-nums'

  return (
    <div className="shrink-0 border-0 border-y border-solid border-rule-strong">
      {ready > 1 ? (
        <label
          className={cn(
            rowClass,
            'cursor-pointer border-0 border-b border-solid border-rule-strong text-sm hover:bg-ink/5',
          )}
        >
          <Checkbox
            checked={allSelected}
            onChange={() => onToggleAll(!allSelected)}
            disabled={disabled}
          />
          <span className="flex-1">Select all</span>
          <span className={timeClass}>
            {selectedCount} of {rows.length}
          </span>
        </label>
      ) : null}
      <ul className="m-0 max-h-80 list-none overflow-y-auto p-0" aria-label="Songs to import">
        {rows.map((row, index) => {
          const isReady = row.status === 'recognized'
          const title = row.row.title || '(no title)'
          // A song that cannot be added says why where its artist would be.
          const detail = isReady ? row.row.artist || 'Unknown artist' : row.reason
          return (
            <li
              key={`${row.row.url}-${index}`}
              className="border-0 border-solid border-rule not-first:border-t"
            >
              <label className={cn(rowClass, isReady && 'cursor-pointer hover:bg-ink/5')}>
                <Checkbox
                  checked={selected[index]}
                  onChange={() => onToggle(index)}
                  disabled={disabled || !isReady}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn('truncate', !isReady && 'text-muted')} title={title}>
                    {title}
                  </span>
                  <span className={cn('text-sm text-muted', isReady && 'truncate')} title={detail}>
                    {detail}
                  </span>
                </span>
                <span className={timeClass}>
                  {row.row.durationSec ? formatTime(row.row.durationSec) : ''}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
