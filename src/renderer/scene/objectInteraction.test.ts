// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlotStore } from '../state/plotStore'
import { startPointerSession, type PointerSession } from './objectInteraction'

/** A canvas stand-in with working (or failing) pointer capture. */
function fakeCanvas(captureThrows = false) {
  const el = document.createElement('canvas')
  const captured = new Set<number>()
  el.setPointerCapture = (id: number) => {
    if (captureThrows) throw new DOMException('No active pointer', 'NotFoundError')
    captured.add(id)
  }
  el.releasePointerCapture = (id: number) => {
    captured.delete(id)
  }
  el.hasPointerCapture = (id: number) => captured.has(id)
  return el
}

const press = { pointerId: 1, clientX: 100, clientY: 100 }

/** jsdom has no PointerEvent: a MouseEvent carrying a pointerId does the job. */
function pointer(type: string, clientX = 100, clientY = 100, pointerId = 1): Event {
  const e = new MouseEvent(type, { clientX, clientY, bubbles: true })
  Object.defineProperty(e, 'pointerId', { value: pointerId })
  return e
}

function session() {
  const s = { move: vi.fn(), end: vi.fn() } satisfies PointerSession
  return s
}

describe('startPointerSession', () => {
  beforeEach(() => usePlotStore.getState().setDragging(false))

  it('ends at once and returns null when the pointer cannot be captured, leaving nothing locked', () => {
    const controls = { enabled: true }
    const s = session()
    const cancel = startPointerSession(fakeCanvas(true), () => controls, press, s)
    expect(cancel).toBeNull()
    expect(s.end).toHaveBeenCalledWith('cancel', 0)
    expect(usePlotStore.getState().dragging).toBe(false)
    expect(controls.enabled).toBe(true)

    // A new session can start afterwards.
    const next = startPointerSession(fakeCanvas(), () => controls, press, session())
    expect(next).not.toBeNull()
    expect(usePlotStore.getState().dragging).toBe(true)
    expect(controls.enabled).toBe(false)
    next!()
    expect(usePlotStore.getState().dragging).toBe(false)
    expect(controls.enabled).toBe(true)
  })

  it('locks while live and ends with "up" on release, reporting the travel', () => {
    const el = fakeCanvas()
    const controls = { enabled: true }
    const s = session()
    startPointerSession(el, () => controls, press, s)
    expect(usePlotStore.getState().dragging).toBe(true)
    expect(controls.enabled).toBe(false)
    expect(el.hasPointerCapture(1)).toBe(true)

    el.dispatchEvent(pointer('pointermove', 106, 108))
    expect(s.move).toHaveBeenCalledTimes(1)
    expect(s.move.mock.calls[0][1]).toBe(10)
    el.dispatchEvent(pointer('pointerup', 106, 108))
    expect(s.end).toHaveBeenCalledWith('up', 10)
    expect(usePlotStore.getState().dragging).toBe(false)
    expect(controls.enabled).toBe(true)
    expect(el.hasPointerCapture(1)).toBe(false)

    // Later events are ignored.
    el.dispatchEvent(pointer('pointermove', 200, 200))
    el.dispatchEvent(pointer('lostpointercapture'))
    expect(s.move).toHaveBeenCalledTimes(1)
    expect(s.end).toHaveBeenCalledTimes(1)
  })

  it('cancels on Escape', () => {
    const controls = { enabled: true }
    const s = session()
    startPointerSession(fakeCanvas(), () => controls, press, s)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(s.end).toHaveBeenCalledWith('cancel', 0)
    expect(usePlotStore.getState().dragging).toBe(false)
    expect(controls.enabled).toBe(true)
  })

  it('cancels on lost capture and pointer cancel, ignoring other pointers', () => {
    for (const type of ['lostpointercapture', 'pointercancel']) {
      const el = fakeCanvas()
      const controls = { enabled: true }
      const s = session()
      startPointerSession(el, () => controls, press, s)
      el.dispatchEvent(pointer(type, 100, 100, 2))
      expect(s.end).not.toHaveBeenCalled()
      el.dispatchEvent(pointer(type))
      expect(s.end).toHaveBeenCalledWith('cancel', 0)
      expect(usePlotStore.getState().dragging).toBe(false)
      expect(controls.enabled).toBe(true)
    }
  })

  it('re-enables the controls current at the end, not the ones seen at the press', () => {
    const first = { enabled: true }
    const second = { enabled: true }
    let current = first
    const cancel = startPointerSession(fakeCanvas(), () => current, press, session())
    expect(first.enabled).toBe(false)
    current = second
    cancel!()
    expect(second.enabled).toBe(true)
  })
})
