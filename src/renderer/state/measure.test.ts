// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { handleShortcut } from '../app/shortcuts'
import { box } from '../walk/fixtures'
import { designOf, initialPlotState, usePlotStore } from './plotStore'

const store = () => usePlotStore.getState()
const at = (x: number, z = 0) => ({ x, y: 0, z })
const escape = () => handleShortcut({ key: 'Escape', target: null } as KeyboardEvent, store())
const pond = () => {
  store().startPond()
  for (const p of box(0, 0, 2, 2)) store().drawClick(p)
  store().finishDrawing()
}

beforeEach(() => usePlotStore.setState(initialPlotState()))

describe('tape measure', () => {
  it('takes two points; a third starts again', () => {
    pond()
    expect(store().startMeasure()).toBe(true)
    expect(store()).toMatchObject({ mode: 'measure', selectedPondId: null, tape: [] })
    store().measureClick(at(0))
    store().measureClick(at(2))
    expect(store().tape).toEqual([at(0), at(2)])
    store().toggleView()
    expect(store().tape).toHaveLength(2)
    store().measureClick(at(3))
    expect(store().tape).toEqual([at(3)])
  })

  it('Escape clears the tape, then puts it away', () => {
    store().startMeasure()
    store().measureClick(at(0))
    escape()
    expect(store()).toMatchObject({ mode: 'measure', tape: [] })
    escape()
    expect(store().mode).toBe('select')
  })

  it('is never an undo step, and anything else ends it', () => {
    const measured = () => {
      store().startMeasure()
      store().measureClick(at(0))
      expect(store().tape).toHaveLength(1)
    }
    measured()
    expect(store().canUndo()).toBe(false)
    const ways: [string, () => void][] = [
      ['drawing', () => store().startPond()],
      ['placing', () => store().startPlacing('shrub')],
      ['dropping', () => store().dropObject('shrub', { x: 0, z: 0 })],
      ['undo', () => store().undo()],
      ['walking', () => store().enterWalk()],
      ['loading', () => store().loadDesign(designOf(store()))]
    ]
    for (const [name, go] of ways) {
      store().leaveWalk()
      store().cancelDrawing()
      measured()
      go()
      expect(store().mode, name).not.toBe('measure')
      expect(store().tape, name).toEqual([])
    }
  })

  it('a change to the design clears the tape but keeps the tool out', () => {
    store().startMeasure()
    store().measureClick(at(0))
    store().measureClick(at(2))
    store().setExistingGround({ fall: 0 })
    expect(store().tape).toHaveLength(2)
    store().setExistingGround({ fall: 0.5 })
    expect(store()).toMatchObject({ mode: 'measure', tape: [] })
  })

  it('is refused while drawing, walking, dragging or confirming', () => {
    store().startPond()
    store().drawClick({ x: 0, z: 0 })
    expect(store().startMeasure()).toBe(false)
    expect(store().draft?.points).toHaveLength(1)
    store().cancelDrawing()
    store().enterWalk()
    expect(store().startMeasure()).toBe(false)
    store().leaveWalk()
    store().setDragging(true)
    expect(store().startMeasure()).toBe(false)
    store().measureClick(at(0))
    expect(store().tape).toEqual([])
  })
})
