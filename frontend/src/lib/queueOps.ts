import type { RepeatMode } from '@/types'

/**
 * Index berikutnya untuk queue. Null berarti berhenti.
 * - repeat one + auto → ulangi lagu yang sama
 * - shuffle → index acak yang berbeda (kalau panjang > 1)
 * - auto di ujung queue → wrap bila repeat all, berhenti bila off
 * - manual (tekan next/prev) → selalu wrap
 */
export function nextQueueIndex(params: {
  index: number
  length: number
  delta: number
  repeat: RepeatMode
  shuffle: boolean
  auto: boolean
  random?: () => number
}): number | null {
  const { index, length, delta, repeat, shuffle, auto, random = Math.random } = params
  if (length === 0) return null

  if (auto && repeat === 'one') return index

  if (shuffle && length > 1) {
    let candidate = index
    let attempts = 0
    while (candidate === index && attempts < 8) {
      candidate = Math.floor(random() * length)
      attempts += 1
    }
    if (candidate === index) candidate = (index + 1) % length
    return candidate
  }

  let next = index + delta
  if (next >= length) {
    if (auto && repeat !== 'all') return null
    next = 0
  }
  if (next < 0) next = length - 1
  return next
}
