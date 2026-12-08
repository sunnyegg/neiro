import { useState } from 'react'
import { Button } from '@/components/legacy-button'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { EmptyState } from '@/components/EmptyState'
import { TopBar } from '@/components/TopBar'
import { uid } from '@/lib/id'
import { loadJSON, saveJSON } from '@/lib/storage'

type Item = { id: string; name: string; at: number }

const STORAGE_KEY = 'items'

/**
 * Contoh screen: pegang state di sini, komponen hanya terima props.
 * Ganti dengan layar produk. Pecah kalau file lewat ~300 baris.
 */
export function HomeScreen({ appName }: { appName: string }) {
  const [items, setItems] = useState<Item[]>(() => loadJSON<Item[]>(STORAGE_KEY, []))
  const [name, setName] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Item | null>(null)

  function addItem() {
    const clean = name.trim().slice(0, 60)
    if (!clean) return
    const next = [{ id: uid(), name: clean, at: Date.now() }, ...items].slice(0, 50)
    setItems(next)
    saveJSON(STORAGE_KEY, next)
    setName('')
  }

  function removeItem(id: string) {
    const next = items.filter((item) => item.id !== id)
    setItems(next)
    saveJSON(STORAGE_KEY, next)
    setPendingDelete(null)
  }

  return (
    <div className="app">
      <TopBar title={appName} description="Replace this with a one-line product description." />
      <div className="stack">
        <section className="panel">
          <div className="row">
            <input
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Type an item, then press add"
              maxLength={60}
              aria-label="Item name"
              onKeyDown={(event) => {
                if (event.key === 'Enter') addItem()
              }}
            />
            <Button type="button" variant="primary" onClick={addItem} disabled={!name.trim()}>
              Add
            </Button>
          </div>
        </section>

        {items.length === 0 ? (
          <EmptyState
            title="Nothing here yet"
            description="Add your first item with the field above. Data stays on this device."
          />
        ) : (
          <section className="panel stack" aria-live="polite">
            {items.map((item) => (
              <div className="row" key={item.id} style={{ justifyContent: 'space-between' }}>
                <span>{item.name}</span>
                <Button type="button" variant="secondary" onClick={() => setPendingDelete(item)}>
                  Delete
                </Button>
              </div>
            ))}
          </section>
        )}
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this item?"
        description={pendingDelete ? `“${pendingDelete.name}” will be removed from this list.` : ''}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) removeItem(pendingDelete.id)
        }}
      />
    </div>
  )
}
