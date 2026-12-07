import { useEffect, useState } from 'react'
import { getBlob } from '@/lib/db'

/** Object URL untuk blob tersimpan; di-revoke saat key berubah atau unmount. */
export function useBlobUrl(key: string | undefined): string | null {
  const [state, setState] = useState<{ key: string | undefined; url: string | null }>({
    key,
    url: null,
  })

  if (state.key !== key) setState({ key, url: null })

  useEffect(() => {
    if (!key) return

    let revoked = false
    let objectUrl: string | null = null
    getBlob(key)
      .then((blob) => {
        if (!blob || revoked) return
        objectUrl = URL.createObjectURL(blob)
        setState({ key, url: objectUrl })
      })
      .catch(() => undefined)

    return () => {
      revoked = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [key])

  return state.url
}
