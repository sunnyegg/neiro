/**
 * localStorage bisa mati di private mode; bungkus agar app tetap render.
 * Prefix memakai nama app supaya tidak bentrok antar day.
 */
const PREFIX = 'day8:'

function key(name: string): string {
  return `${PREFIX}${name}`
}

export function loadJSON<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key(name))
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function saveJSON(name: string, value: unknown): void {
  try {
    localStorage.setItem(key(name), JSON.stringify(value))
  } catch {
    // Abaikan; sesi ini tetap jalan tanpa penyimpanan.
  }
}

export function loadText(name: string): string {
  try {
    return localStorage.getItem(key(name)) ?? ''
  } catch {
    return ''
  }
}

export function saveText(name: string, value: string): void {
  try {
    localStorage.setItem(key(name), value)
  } catch {
    // Abaikan.
  }
}
