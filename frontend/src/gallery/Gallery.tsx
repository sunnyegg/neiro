import { useState, type ReactNode } from 'react'
import { PlayIcon, SunIcon, UploadIcon } from '@/components/Icons'
import { Backdrop } from '@/components/ui/backdrop'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { FileButton } from '@/components/ui/file-button'
import { Input } from '@/components/ui/input'
import { ListItem } from '@/components/ui/list-item'
import { MasterDetail } from '@/components/ui/master-detail'
import { PageHeader } from '@/components/ui/page-header'
import { SearchField } from '@/components/ui/search-field'
import { Segmented } from '@/components/ui/segmented'
import { Select } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'

const COLORS = [
  ['ground', 'bg-ground'],
  ['surface', 'bg-surface'],
  ['surface-2', 'bg-surface-2'],
  ['ink', 'bg-ink'],
  ['muted', 'bg-muted'],
  ['lilac', 'bg-lilac'],
  ['rule', 'bg-rule'],
  ['rule-strong', 'bg-rule-strong'],
  ['accent', 'bg-accent'],
  ['accent-strong', 'bg-accent-strong'],
  ['danger', 'bg-danger'],
  ['glass-edge', 'bg-glass-edge'],
] as const

const SIZES = [
  ['2xl', 'text-2xl', 'Page title'],
  ['xl', 'text-xl', 'Large title'],
  ['lg', 'text-lg', 'Section or dialog title'],
  ['base', 'text-base', 'Body and song titles'],
  ['sm', 'text-sm', 'Secondary text'],
  ['xs', 'text-xs', 'Labels and counts'],
] as const

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  )
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-2">{children}</div>
)

export default function Gallery() {
  const [light, setLight] = useState(false)
  const [view, setView] = useState<'songs' | 'albums'>('songs')
  const [sort, setSort] = useState('recent')
  const [song, setSong] = useState('')
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState(30)

  function toggleTheme() {
    document.documentElement.dataset.theme = light ? 'dark' : 'light'
    setLight(!light)
  }

  return (
    <main className="isolate mx-auto flex max-w-4xl flex-col gap-8 p-8">
      <Backdrop imageUrl={null} />
      <PageHeader title="Components" meta="The design system, in the current theme.">
        <Button onClick={toggleTheme}>
          <SunIcon size={14} aria-hidden="true" /> Switch theme
        </Button>
      </PageHeader>

      <Section title="Buttons">
        {(['md', 'lg'] as const).map((size) => (
          <Row key={size}>
            <Button size={size} variant="primary">
              <PlayIcon size={14} aria-hidden="true" /> Primary
            </Button>
            <Button size={size}>Secondary</Button>
            <Button size={size} variant="subtle">
              Subtle
            </Button>
            <Button size={size} variant="quiet">
              Quiet
            </Button>
            <Button size={size} variant="danger">
              Danger
            </Button>
            <Button size={size} variant="primary" disabled>
              Disabled
            </Button>
            <Button size={size === 'md' ? 'icon' : 'icon-lg'} aria-label="Upload">
              <UploadIcon size={16} aria-hidden="true" />
            </Button>
          </Row>
        ))}
      </Section>

      <Section title="Toolbar (md)">
        <Row>
          <Select
            className="w-40"
            aria-label="Sort by"
            value={sort}
            onChange={setSort}
            options={[
              { value: 'recent', label: 'Recently added' },
              { value: 'title', label: 'Title' },
              { value: 'artist', label: 'Artist' },
            ]}
          />
          <Segmented
            label="View"
            value={view}
            onChange={setView}
            options={[
              ['songs', 'Songs'],
              ['albums', 'Albums'],
            ]}
          />
        </Row>
      </Section>

      <Section title="Search and file">
        <Row>
          <SearchField aria-label="Search" placeholder="Search title, artist, album" />
          <FileButton label="Upload audio files" accept="audio/*" onFiles={() => {}}>
            <UploadIcon size={16} aria-hidden="true" />
          </FileButton>
        </Row>
      </Section>

      <Section title="Form (lg)">
        <Row>
          <Input aria-label="Link" placeholder="Paste a YouTube link" className="max-w-xs" />
          <Select
            selectSize="lg"
            aria-label="Song"
            value={song}
            onChange={setSong}
            options={[
              { value: '', label: 'Add a song from your library…' },
              { value: 'a', label: 'Midnight City · M83' },
              { value: 'b', label: 'Teardrop · Massive Attack' },
            ]}
          />
          <Button size="lg" variant="primary">
            Add
          </Button>
        </Row>
        <Row>
          <Checkbox aria-label="Unchecked" />
          <Checkbox aria-label="Checked" defaultChecked />
          <Checkbox aria-label="Disabled" disabled />
          <Badge>YouTube</Badge>
          <Badge tone="accent">Synced</Badge>
        </Row>
      </Section>

      <Section title="Player controls">
        <Row>
          <Button variant="ghost" size="icon" aria-label="Off" aria-pressed={false}>
            <PlayIcon size={16} aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="On" aria-pressed>
            <PlayIcon size={16} aria-hidden="true" />
          </Button>
          <Slider
            className="w-48"
            filled
            aria-label="Position"
            value={position}
            onChange={(event) => setPosition(Number(event.target.value))}
          />
          <Slider className="w-24" aria-label="Volume" defaultValue={70} />
        </Row>
        <Textarea className="max-w-md" aria-label="Lyrics" defaultValue="We're no strangers to love" />
      </Section>

      <Section title="Field">
        <div className="max-w-xs">
          <Field label="Title">
            <Input defaultValue="Never Gonna Give You Up" />
          </Field>
        </div>
      </Section>

      <Section title="List and detail">
        <MasterDetail
          placeholder="Select a playlist to manage it."
          list={
            <ul className="m-0 list-none border-0 border-t border-solid border-rule p-0">
              <ListItem title="Perjalanan Malam" meta="4 songs" active onClick={() => {}} />
              <ListItem title="Pagi" meta="12 songs" active={false} onClick={() => {}} />
            </ul>
          }
        />
      </Section>

      <Section title="Dialog">
        <Row>
          <Button onClick={() => setOpen(true)}>Open dialog</Button>
        </Row>
        {open ? (
          <Dialog
            title="Delete this song?"
            description="It will be removed from your library and every playlist."
            onClose={() => setOpen(false)}
            footer={
              <>
                <Button onClick={() => setOpen(false)}>Cancel</Button>
                <Button variant="danger" onClick={() => setOpen(false)}>
                  Delete
                </Button>
              </>
            }
          />
        ) : null}
      </Section>

      <Section title="Glass">
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
          <div className="glass flex flex-col gap-1 rounded-panel p-5">
            <strong>glass</strong>
            <span className="text-sm text-muted">Floats over the backdrop: sidebar, player.</span>
          </div>
          <div className="glass-strong flex flex-col gap-1 rounded-panel p-5">
            <strong>glass-strong</strong>
            <span className="text-sm text-muted">Floats over content: dialogs, drawer.</span>
          </div>
        </div>
      </Section>

      <Section title="Type">
        {SIZES.map(([name, className, use]) => (
          <p key={name} className={`m-0 ${className}`}>
            {name}: {use}
          </p>
        ))}
      </Section>

      <Section title="Colours">
        <Row>
          {COLORS.map(([name, className]) => (
            <div key={name} className="flex w-24 flex-col gap-1">
              <span className={`h-9 border border-solid border-rule-strong ${className}`} />
              <span className="text-xs text-muted">{name}</span>
            </div>
          ))}
        </Row>
      </Section>
    </main>
  )
}
