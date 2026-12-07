export function SourceBadge({ type }: { type: 'youtube' | 'file' }) {
  return (
    <span className={`source-badge source-${type}`}>{type === 'youtube' ? 'YouTube' : 'File'}</span>
  )
}
