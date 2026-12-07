import type { ImportPreviewRow } from '@/lib/importModel'

const STATUS_LABEL: Record<ImportPreviewRow['status'], string> = {
  recognized: 'Ready',
  duplicate: 'Duplicate',
  invalid: 'Invalid',
  unavailable: 'Unavailable',
  tooLong: 'Too long',
}

type ImportPreviewTableProps = {
  rows: ImportPreviewRow[]
  selected: boolean[]
  onToggle: (index: number) => void
}

export function ImportPreviewTable({ rows, selected, onToggle }: ImportPreviewTableProps) {
  return (
    <div className="import-table" role="table" aria-label="Import preview">
      <div className="import-row import-head" role="row">
        <span role="columnheader">
          <span className="sr-only">Select</span>
        </span>
        <span role="columnheader">Title</span>
        <span role="columnheader">Artist</span>
        <span role="columnheader">Status</span>
      </div>
      {rows.map((row, index) => (
        <div
          className={`import-row import-${row.status}`}
          role="row"
          key={`${row.row.title}-${index}`}
        >
          <span role="cell">
            {row.status === 'recognized' ? (
              <label className="import-check">
                <input
                  type="checkbox"
                  checked={selected[index]}
                  onChange={() => onToggle(index)}
                  aria-label={`Import ${row.row.title || 'row'}`}
                />
              </label>
            ) : null}
          </span>
          <span role="cell" className="import-title">
            {row.row.title || <em>(no title)</em>}
            <small>{row.reason}</small>
          </span>
          <span role="cell">{row.row.artist || '—'}</span>
          <span role="cell">
            <span className={`source-badge import-${row.status}`}>{STATUS_LABEL[row.status]}</span>
          </span>
        </div>
      ))}
    </div>
  )
}
