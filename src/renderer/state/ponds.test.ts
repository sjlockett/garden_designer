import { beforeEach, describe, expect, it } from 'vitest'
import type { CatalogueId } from '../objects/types'
import type { Point } from '../plot/geometry'
import { box } from '../walk/fixtures'
import { designOf, initialPlotState, usePlotStore } from './plotStore'

const store = () => usePlotStore.getState()
const outline = (points: Point[]) => {
  for (const p of points) store().drawClick(p)
  return store().finishDrawing()
}
const draw = (points: Point[]) => {
  store().startPond()
  expect(outline(points)).toBe(true)
  return store().ponds.at(-1)!
}
const put = (id: CatalogueId, x: number, z: number) => {
  store().startPlacing(id)
  expect(store().placeObject({ x, z })).toBe(true)
  store().stopPlacing()
  return store().objects.at(-1)!
}
const deck = (points: Point[]) => {
  store().startArea('decking')
  expect(outline(points)).toBe(true)
  return store().areas.at(-1)!
}
const SQUARE = box(0, 0, 3, 3)

beforeEach(() => usePlotStore.setState(initialPlotState()))

describe('drawing ponds', () => {
  it('adds the pond with its defaults, selects it and stops drawing', () => {
    const o = draw(SQUARE)
    expect(o).toMatchObject({ name: 'Pond 1', depth: 0.6, edging: 'stone', outline: SQUARE })
    expect(o.id).toMatch(/^o\d+$/)
    expect(store()).toMatchObject({ mode: 'select', draft: null, selectedPondId: o.id, selectedAreaId: null, selectedObjectId: null })
    store().undo()
    expect(store()).toMatchObject({ ponds: [], selectedPondId: null })
  })

  it('a refused pond keeps the drawing open and says why', () => {
    put('shrub', 1, 1)
    store().startPond()
    expect(outline(SQUARE)).toBe(false)
    expect(store()).toMatchObject({ mode: 'draw-pond', ponds: [], notice: 'That pond or its edging would overlap Shrub 1.' })
    expect(store().enterWalk()).toBe(false)
    store().cancelDrawing()
    expect(store()).toMatchObject({ mode: 'select', notice: null })
  })
})

describe('editing ponds', () => {
  it('moves with its plants, in one undo step', () => {
    const o = draw(SQUARE)
    const lily = put('lily', 1.5, 1.5)
    const shrub = put('shrub', -1, 0)
    expect(store().movePond(o.id, { x: 0.5, z: 0.5 })).toBe(true)
    const at = (id: string) => store().objects.find((x) => x.id === id)!.position
    expect([store().ponds[0].outline[0], at(lily.id), at(shrub.id)]).toEqual([{ x: 0.5, z: 0.5 }, { x: 2, z: 2 }, { x: -1, z: 0 }])
    store().undo()
    expect([store().ponds[0].outline[0], at(lily.id)]).toEqual([{ x: 0, z: 0 }, { x: 1.5, z: 1.5 }])
    expect(store().movePond(o.id, { x: 5, z: 0 })).toBe(false)
    expect(store().movePond(o.id, { x: NaN, z: 0 })).toBe(false)
  })

  it('changes depth, edging, corners and lengths within the rules', () => {
    const o = draw(SQUARE)
    expect(store().updatePond(o.id, { depth: 1.5 })).toBe(true)
    for (const depth of [0.1, 1.6, NaN]) expect(store().updatePond(o.id, { depth })).toBe(false)
    expect(store().updatePond(o.id, { edging: 'decking' })).toBe(true)
    expect(store().setPondEdgeLength(o.id, 0, 2)).toBe(true)
    expect(store().ponds[0]).toMatchObject({ depth: 1.5, edging: 'decking', outline: box(0, 0, 2, 3) })
    expect(store().setPondOutline(o.id, box(0, 0, 2, 3.8))).toBe(false)
    expect(store().notice).toBe('That pond or its edging goes outside the plot.')
  })

  it('an edit that strands a plant is refused; deleting takes the plants too', () => {
    const o = draw(SQUARE)
    put('lily', 2.5, 1.5)
    put('shrub', -1, 0)
    const before = designOf(store())
    expect(store().setPondEdgeLength(o.id, 0, 2)).toBe(false)
    expect(store().notice).toBe('Water lily 1 would be out of the water.')
    store().selectPond(o.id)
    store().deletePond(o.id)
    expect(store()).toMatchObject({ ponds: [], selectedPondId: null })
    expect(store().objects.map((x) => x.name)).toEqual(['Shrub 1'])
    store().undo()
    expect(designOf(store())).toEqual(before)
  })

  it('duplicates to a free spot, renames as one step, and keeps new ids clear of loaded ones', () => {
    const o = draw(box(0, 0, 1, 1))
    store().updatePond(o.id, { edging: 'liner', depth: 0.3 })
    expect(store().duplicatePond(o.id)).toBe(true)
    expect(store().ponds[1]).toMatchObject({ name: 'Pond 2', edging: 'liner', depth: 0.3 })
    store().renamePond(o.id, 'K')
    store().renamePond(o.id, 'Koi')
    store().undo()
    expect(store().ponds[0].name).toBe('Pond 1')
    store().loadDesign({ ...designOf(store()), ponds: [{ ...o, id: 'o700' }] })
    expect(draw(box(-4, -1, -2, 1)).id).toBe('o701')
  })
})

describe('changes around ponds', () => {
  it('taking a deck away names what is left over the water', () => {
    draw(SQUARE)
    const d = deck(box(-1, 0.5, 2, 2.5))
    put('chair', 1, 1.5)
    put('chair', -3, 0)
    store().deleteArea(d.id)
    expect(store().notice).toBe('Now over water: Chair 1.')
    store().undo()
    expect(store().moveArea(d.id, { x: 0, z: 0.5 })).toBe(true)
    expect(store().notice).toBeNull()
  })

  it('a smaller plot asks before removing a pond and its plants', () => {
    draw(box(2, 0, 4, 2))
    put('lily', 2.5, 1)
    store().setRectangle(6, 8)
    expect(store().pendingBoundary?.removes).toEqual(['Pond 1', 'Water lily 1'])
    store().confirmBoundary()
    expect(store()).toMatchObject({ ponds: [], objects: [], selectedPondId: null })
  })

  it('a terrace drawn across a pond names it', () => {
    draw(SQUARE)
    store().startTerrace()
    expect(outline(box(-3, -2, 1, 1))).toBe(true)
    expect(store().notice).toBe('Now in the way of a wall or steps: Pond 1.')
  })
})
