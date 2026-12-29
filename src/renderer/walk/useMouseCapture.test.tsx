// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook } from '@testing-library/react'
import { useMouseCapture } from './useMouseCapture'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function setup() {
  const request = vi.fn(() => Promise.resolve())
  const leave = vi.fn()
  const element = Object.assign(document.createElement('div'), { requestPointerLock: request })
  const hook = renderHook(() => useMouseCapture(() => element, leave), { wrapper: StrictMode })
  return { request, leave, hook }
}

describe('useMouseCapture', () => {
  it('asks for the mouse once, though development mounts, unmounts and remounts', () => {
    const { request } = setup()
    expect(request).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not ask after walking has ended', () => {
    const { request, hook } = setup()
    hook.unmount()
    vi.runAllTimers()
    expect(request).not.toHaveBeenCalled()
  })

  it('leaves when Esc releases the mouse, but not for a release that follows no capture', () => {
    const { leave, hook } = setup()
    hook.result.current.onUnlock()
    expect(leave).not.toHaveBeenCalled()
    hook.result.current.onLock()
    hook.result.current.onUnlock()
    expect(leave).toHaveBeenCalledTimes(1)
  })

  it('keeps walking when the window loses focus', () => {
    const { leave, hook } = setup()
    vi.mocked(document.hasFocus).mockReturnValue(false)
    hook.result.current.onLock()
    hook.result.current.onUnlock()
    expect(leave).not.toHaveBeenCalled()
  })
})
