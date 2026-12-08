import { formatTime } from '@/lib/format'
import type { ImportPreviewRow } from '@/lib/importModel'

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

  return (
    <div className="import-list">
      {ready > 1 ? (
        <label className="import-row import-all">
          <span className="import-check">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => onToggleAll(!allSelected)}
              disabled={disabled}
            />
          </span>
          <span>Select all</span>
          <span className="import-time">
            {selectedCount} of {rows.length}
          </span>
        </label>
      ) : null}
      <ul aria-label="Songs to import">
        {rows.map((row, index) => {
          const isReady = row.status === 'recognized'
          const title = row.row.title || '(no title)'
          // A song that cannot be added says why where its artist would be.
          const detail = isReady ? row.row.artist || 'Unknown artist' : row.reason
          return (
            <li key={`${row.row.url}-${index}`}>
              <label className={`import-row${isReady ? '' : ' is-blocked'}`}>
                <span className="import-check">
                  <input
                    type="checkbox"
                    checked={selected[index]}
                    onChange={() => onToggle(index)}
                    disabled={disabled || !isReady}
                  />
                </span>
                <span className="import-song">
                  <span className="import-title" title={title}>
                    {title}
                  </span>
                  <span className="import-detail" title={detail}>
                    {detail}
                  </span>
                </span>
                <span className="import-time">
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
