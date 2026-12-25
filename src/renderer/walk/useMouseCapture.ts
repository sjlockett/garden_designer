import { useEffect, useRef } from 'react'

/**
 * Captures the mouse on `element` when walking starts, and calls `leave` when Esc releases it. Returns the handlers to
 * call when the mouse is captured and released.
 *
 * Chromium may refuse the capture (for example just after leaving walk mode); the overlay then asks for a click.
 */
export function useMouseCapture(element: () => HTMLElement | undefined, leave: () => void): { onLock(): void; onUnlock(): void } {
  const captured = useRef(false)

  useEffect(() => {
    // Not straight away: in development React mounts everything twice, and undoing the first mount would release a
    // capture that had only just been asked for.
    const timer = setTimeout(() => {
      try {
        const pending: unknown = element()?.requestPointerLock?.()
        if (pending instanceof Promise) pending.catch(() => {})
      } catch {
        // The overlay's prompt covers a refusal.
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  return {
    onLock: () => {
      captured.current = true
    },
    /** Losing the capture with the window still focused means Esc; losing focus (alt-tab) keeps you walking. */
    onUnlock: () => {
      const had = captured.current
      captured.current = false
      if (had && document.hasFocus()) leave()
    }
  }
}
