export type Id3Picture = {
  mimeType: string
  bytes: ArrayBuffer
}

export type Id3Tags = {
  title?: string
  artist?: string
  album?: string
  picture?: Id3Picture
}

const FRAME_TEXT: Record<string, 'title' | 'artist' | 'album'> = {
  TIT2: 'title',
  TPE1: 'artist',
  TALB: 'album',
}

function synchsafe(bytes: Uint8Array, offset: number, count: number): number {
  let value = 0
  for (let index = 0; index < count; index += 1) {
    value = value * 128 + (bytes[offset + index] & 0x7f)
  }
  return value
}

function uint32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x100_0000 +
    bytes[offset + 1] * 0x1_0000 +
    bytes[offset + 2] * 0x100 +
    bytes[offset + 3]
  )
}

function decodeText(bytes: Uint8Array, encoding: number): string {
  try {
    if (encoding === 1) {
      const hasBom = bytes.length >= 2 && (bytes[0] === 0xff || bytes[0] === 0xfe)
      return new TextDecoder(hasBom ? 'utf-16' : 'utf-16le').decode(bytes).replace(/\0+$/, '')
    }
    if (encoding === 2) return new TextDecoder('utf-16be').decode(bytes).replace(/\0+$/, '')
    if (encoding === 3) return new TextDecoder('utf-8').decode(bytes).replace(/\0+$/, '')
    return new TextDecoder('iso-8859-1').decode(bytes).replace(/\0+$/, '')
  } catch {
    return ''
  }
}

function findNull(bytes: Uint8Array, from: number, wide: boolean): number {
  if (wide) {
    for (let index = from; index + 1 < bytes.length; index += 2) {
      if (bytes[index] === 0 && bytes[index + 1] === 0) return index
    }
    return -1
  }
  const index = bytes.indexOf(0, from)
  return index
}

/** Parser ID3v2.3/2.4 minimal: judul, artis, album, dan cover APIC. */
export function parseId3(buffer: ArrayBuffer): Id3Tags {
  const bytes = new Uint8Array(buffer)
  const tags: Id3Tags = {}

  if (bytes.length < 10) return tags
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return tags

  const version = bytes[3]
  if (version < 3 || version > 4) return tags

  const flags = bytes[5]
  const tagSize = synchsafe(bytes, 6, 4)
  let offset = 10

  if ((flags & 0x40) !== 0 && offset + 4 <= bytes.length) {
    // Extended header, ukuran synchsafe di v2.4 dan uint32 di v2.3.
    const extendedSize = version === 4 ? synchsafe(bytes, offset, 4) : uint32(bytes, offset)
    offset += extendedSize
  }

  const end = Math.min(10 + tagSize, bytes.length)
  const idLength = 4
  const headerLength = idLength + 4 + 2

  while (offset + headerLength <= end) {
    const id = String.fromCharCode(...bytes.subarray(offset, offset + idLength))
    if (!/^[A-Z0-9]{4}$/.test(id)) break

    const size = version === 4 ? synchsafe(bytes, offset + 4, 4) : uint32(bytes, offset + 4)
    offset += headerLength
    if (size <= 0 || offset + size > end) break

    const frame = bytes.subarray(offset, offset + size)
    offset += size

    if (id === 'APIC') {
      const picture = parseApic(frame)
      if (picture && !tags.picture) tags.picture = picture
      continue
    }

    const field = FRAME_TEXT[id]
    if (field && !tags[field] && frame.length > 1) {
      const value = decodeText(frame.subarray(1), frame[0]).trim()
      if (value) tags[field] = value.slice(0, 300)
    }
  }

  return tags
}

function parseApic(frame: Uint8Array): Id3Picture | null {
  const encoding = frame[0]
  const nullIndex = frame.indexOf(0, 1)
  if (nullIndex < 0) return null

  const mimeType = new TextDecoder('iso-8859-1').decode(frame.subarray(1, nullIndex)).trim()
  let cursor = nullIndex + 1
  if (cursor >= frame.length) return null

  cursor += 1 // picture type

  const wide = encoding === 1 || encoding === 2
  const descEnd = findNull(frame, cursor, wide)
  if (descEnd < 0) return null
  cursor = wide ? descEnd + 2 : descEnd + 1

  const data = frame.subarray(cursor)
  if (data.length === 0) return null

  const safeMime = mimeType || 'image/jpeg'
  const copy = new Uint8Array(data.length)
  copy.set(data)
  return {
    mimeType: safeMime.startsWith('image/') ? safeMime : `image/${safeMime}`,
    bytes: copy.buffer,
  }
}
