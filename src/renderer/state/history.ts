import type { Design } from '../terrain/types'

/** A snapshot of everything undo restores: exactly the design, never view state. */
export type DesignData = Design

export type History = {
  past: DesignData[]
  future: DesignData[]
  /** Group key of the last recorded edit; a following edit with the same key joins its step. */
  lastGroup: string | null
}

export const HISTORY_LIMIT = 100

export function emptyHistory(): History {
  return { past: [], future: [], lastGroup: null }
}

/** Record `before` as an undo step (unless it continues the same group), clearing redo. */
export function record(h: History, before: DesignData, group?: string): History {
  const joins = group !== undefined && group === h.lastGroup
  const past = joins ? h.past : [...h.past, before].slice(-HISTORY_LIMIT)
  return { past, future: [], lastGroup: group ?? null }
}

export function undo(h: History, current: DesignData): { history: History; design: DesignData } | null {
  const design = h.past[h.past.length - 1]
  if (design === undefined) return null
  return { history: { past: h.past.slice(0, -1), future: [...h.future, current], lastGroup: null }, design }
}

export function redo(h: History, current: DesignData): { history: History; design: DesignData } | null {
  const design = h.future[h.future.length - 1]
  if (design === undefined) return null
  return { history: { past: [...h.past, current], future: h.future.slice(0, -1), lastGroup: null }, design }
}
