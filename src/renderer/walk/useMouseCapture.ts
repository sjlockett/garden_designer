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
    let ended = false
    // Only walking captures the mouse, so whatever holds it when walking ends must let go.
    const release = (): void => {
      if (document.pointerLockElement != null) document.exitPointerLock()
    }
    // Not straight away: in development React mounts everything twice, and undoing the first mount would release a
    // capture that had only just been asked for.
    const timer = setTimeout(() => {
      try {
        const pending: unknown = element()?.requestPointerLock?.()
        // Esc pressed before Chromium answers ends walking first; a capture granted after that would be stuck.
        if (pending instanceof Promise) pending.then(() => ended && release(), () => {})
      } catch {
        // The overlay's prompt covers a refusal.
      }
    }, 0)
    return () => {
      ended = true
      clearTimeout(timer)
      release()
    }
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
