// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { designOf, initialPlotState, usePlotStore } from '../state/plotStore'
import { handleShortcut } from './shortcuts'

const store = () => usePlotStore.getState()

const key = (k: string, init: KeyboardEventInit = {}, target?: EventTarget) => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, ...init })
  if (target) Object.defineProperty(e, 'target', { value: target })
  return e
}

const placePlant = (x: number, z: number) => {
  store().startPlacing('shrub')
  store().placeObject({ x, z })
  store().stopPlacing()
}

beforeEach(() => {
  usePlotStore.setState(initialPlotState())
})

describe('handleShortcut', () => {
  it('is ignored in text fields', () => {
    placePlant(1, 1)
    store().selectObject(store().objects[0].id)
    const before = designOf(store())
    const input = document.createElement('input')
    for (const e of [key('z', { ctrlKey: true }, input), key('Delete', {}, input), key('Backspace', {}, input)]) {
      expect(handleShortcut(e, store())).toBe(false)
    }
    expect(designOf(store())).toEqual(before)
  })

  it('is ignored while walking', () => {
    placePlant(1, 1)
    store().enterWalk()
    expect(handleShortcut(key('z', { ctrlKey: true }), store())).toBe(false)
    expect(store().objects).toHaveLength(1)
  })

  it('Ctrl+Z undoes and Ctrl+Y / Ctrl+Shift+Z redo', () => {
    placePlant(1, 1)
    expect(handleShortcut(key('z', { ctrlKey: true }), store())).toBe(true)
    expect(store().objects).toHaveLength(0)
    expect(handleShortcut(key('y', { ctrlKey: true }), store())).toBe(true)
    expect(store().objects).toHaveLength(1)
    handleShortcut(key('z', { ctrlKey: true }), store())
    expect(handleShortcut(key('Z', { ctrlKey: true, shiftKey: true }), store())).toBe(true)
    expect(store().objects).toHaveLength(1)
  })

  it('Delete removes the selected object but not a selected terrace', () => {
    placePlant(1, 1)
    store().selectObject(store().objects[0].id)
    expect(handleShortcut(key('Delete'), store())).toBe(true)
    expect(store().objects).toHaveLength(0)

    usePlotStore.setState({
      terraces: [
        {
          id: 't1',
          name: 'Patio',
          outline: [
            { x: -4, z: -3 },
            { x: -1, z: -3 },
            { x: -1, z: -1 },
            { x: -4, z: -1 }
          ],
          height: 0,
          surface: 'paving',
          flights: []
        }
      ]
    })
    placePlant(2, 2)
    store().selectTerrace('t1')
    expect(handleShortcut(key('Delete'), store())).toBe(false)
    expect(handleShortcut(key('d', { ctrlKey: true }), store())).toBe(false)
    expect(store().terraces).toHaveLength(1)
    expect(store().objects).toHaveLength(1)
  })

  it('Backspace deletes only in select mode', () => {
    placePlant(1, 1)
    store().selectObject(store().objects[0].id)
    usePlotStore.setState({ mode: 'place', placeId: 'shrub' })
    expect(handleShortcut(key('Backspace'), store())).toBe(false)
    expect(store().objects).toHaveLength(1)
    usePlotStore.setState({ mode: 'select', placeId: null })
    expect(handleShortcut(key('Backspace'), store())).toBe(true)
    expect(store().objects).toHaveLength(0)
  })

  it('Ctrl+D duplicates the selected object', () => {
    placePlant(1, 1)
    store().selectObject(store().objects[0].id)
    expect(handleShortcut(key('d', { ctrlKey: true }), store())).toBe(true)
    expect(store().objects).toHaveLength(2)
    expect(store().selectedObjectId).toBe(store().objects[1].id)
  })

  it('Escape stops placing, then deselects', () => {
    placePlant(1, 1)
    store().selectObject(store().objects[0].id)
    store().startPlacing('bench')
    store().selectObject(store().objects[0].id)
    expect(handleShortcut(key('Escape'), store())).toBe(true)
    expect(store().mode).toBe('select')
    expect(store().selectedObjectId).not.toBeNull()
    expect(handleShortcut(key('Escape'), store())).toBe(true)
    expect(store().selectedObjectId).toBeNull()
    expect(handleShortcut(key('Escape'), store())).toBe(false)
  })

  it('Escape leaves drawing, drags and confirmations to their owners', () => {
    placePlant(1, 1)
    store().selectObject(store().objects[0].id)
    usePlotStore.setState({ dragging: true })
    expect(handleShortcut(key('Escape'), store())).toBe(false)
    usePlotStore.setState({ dragging: false, pendingBoundary: { boundary: [], removes: [], replaces: false } })
    expect(handleShortcut(key('Escape'), store())).toBe(false)
    usePlotStore.setState({ pendingBoundary: null, mode: 'draw-plot' })
    expect(handleShortcut(key('Escape'), store())).toBe(false)
    expect(store().selectedObjectId).not.toBeNull()
  })

  it('Delete, Backspace and Ctrl+D wait while a boundary is being confirmed, a drag is on or a drawing is open', () => {
    placePlant(1, 1)
    const id = store().objects[0].id
    const blockers = [
      { pendingBoundary: { boundary: [], removes: [], replaces: false } },
      { dragging: true },
      { mode: 'draw-plot' as const },
      { mode: 'draw-terrace' as const }
    ]
    for (const blocker of blockers) {
      usePlotStore.setState({ ...initialPlotState(), objects: store().objects, selectedObjectId: id, ...blocker })
      for (const e of [key('Delete'), key('Backspace'), key('d', { ctrlKey: true })]) {
        expect(handleShortcut(e, store()), `${e.key} with ${JSON.stringify(blocker)}`).toBe(false)
      }
      expect(store().objects).toHaveLength(1)
    }
  })
})
