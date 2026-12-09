import { useEffect, useRef, type RefObject } from 'react'
import { createHeldKeys } from './input'

const NONE: ReadonlySet<string> = new Set()

/**
 * The movement keys held right now, for reading each frame. The window listeners are added in an
 * effect, not during render, so React's development remount (StrictMode) adds them back.
 */
export function useHeldKeys(): RefObject<ReadonlySet<string>> {
  const held = useRef<ReadonlySet<string>>(NONE)
  useEffect(() => {
    const keys = createHeldKeys(window)
    held.current = keys.held
    return () => keys.dispose()
  }, [])
  return held
}
