// @vitest-environment jsdom
import { StrictMode } from 'react'
import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useHeldKeys } from './useHeldKeys'

const press = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }))

describe('useHeldKeys', () => {
  it('still tracks keys under StrictMode (development mounts, unmounts and remounts)', () => {
    const { result } = renderHook(() => useHeldKeys(), { wrapper: StrictMode })
    press('KeyW')
    expect(result.current.current.has('KeyW')).toBe(true)
  })

  it('stops listening once unmounted', () => {
    const { result, unmount } = renderHook(() => useHeldKeys())
    const held = result.current
    unmount()
    press('KeyD')
    expect(held.current.has('KeyD')).toBe(false)
  })
})
