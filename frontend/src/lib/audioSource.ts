/**
 * An address an audio element can play a stored file from. A `blob:` URL is not
 * used: WebKitGTK plays many songs from one as static or not at all, and it
 * cannot stream from the Wails asset scheme either (see docs/pitfalls.md).
 */
export function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
