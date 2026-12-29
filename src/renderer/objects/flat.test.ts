import { beforeEach, describe, expect, it } from 'vitest'
import { gapsAround } from '../measure/gaps'
import { initialPlotState, usePlotStore } from '../state/plotStore'
import { newObjectFor } from './catalogue'
import { canTurn, flatOutline, isFlat, plantDepth } from './plant'
import type { Plant } from './types'

const store = usePlotStore.getState
const screen = (rotation = 0): Plant => ({ ...(newObjectFor('photinia-pleached', 'p1', 1, { x: 1, z: 2 }) as Plant), rotation })

beforeEach(() => usePlotStore.setState(initialPlotState()))

describe('flat plants', () => {
  it('are thin, and can be turned; round ones cannot', () => {
    expect(isFlat(screen())).toBe(true)
    expect(plantDepth(screen())).toBeCloseTo(0.45)
    const round = newObjectFor('photinia-tree', 'p2', 1, { x: 0, z: 0 }) as Plant
    expect(canTurn(round)).toBe(false)
    expect('rotation' in round).toBe(false)
    expect(plantDepth(round)).toBe(round.spread)
  })

  it('have an outline that turns the way items do', () => {
    const size = (r: number) => {
      const o = flatOutline(screen(r))
      return [Math.max(...o.map((p) => p.x)) - Math.min(...o.map((p) => p.x)), Math.max(...o.map((p) => p.z)) - Math.min(...o.map((p) => p.z))]
    }
    expect(size(0)[0]).toBeCloseTo(1.5)
    expect(size(0)[1]).toBeCloseTo(0.45)
    expect(size(90)[0]).toBeCloseTo(0.45)
    expect(size(90)[1]).toBeCloseTo(1.5)
    // 45 degrees points the panel along +x and -z.
    const [, right] = flatOutline({ ...screen(45), position: { x: 0, z: 0 } })
    expect(right.x).toBeGreaterThan(0)
    expect(right.z).toBeLessThan(0)
  })

  it('turn in the store, as one undo step; round plants refuse', () => {
    store().startPlacing('photinia-pleached')
    store().placeObject({ x: 0, z: 0 })
    store().startPlacing('photinia-tree')
    store().placeObject({ x: 2, z: 0 })
    const [a, b] = store().objects
    expect(store().setRotation(a.id, 450)).toBe(true)
    expect((store().objects[0] as Plant).rotation).toBe(90)
    expect(store().setRotation(b.id, 90)).toBe(false)
    store().undo()
    expect((store().objects[0] as Plant).rotation).toBe(0)
  })

  it('measure gaps from the panel face, not from a circle', () => {
    const boundary = [{ x: -5, z: -5 }, { x: 5, z: -5 }, { x: 5, z: 5 }, { x: -5, z: 5 }]
    const gaps = gapsAround({ ...screen(), position: { x: 0, z: 0 } }, boundary, []).map((g) => +g.distance.toFixed(3))
    expect(gaps).toEqual([4.25, 4.25, 4.775, 4.775])
  })
})
