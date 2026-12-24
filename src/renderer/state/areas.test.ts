import { beforeEach, describe, expect, it } from 'vitest'
import type { AreaType } from '../areas/types'
import type { Point } from '../plot/geometry'
import { rectangle } from '../plot/geometry'
import { box } from '../walk/fixtures'
import { designOf, initialPlotState, usePlotStore } from './plotStore'

const store = () => usePlotStore.getState()
const close = (outline: Point[]) => {
  for (const p of outline) store().drawClick(p)
  return store().finishDrawing()
}
const draw = (type: AreaType, outline: Point[]) => {
  store().startArea(type)
  expect(close(outline)).toBe(true)
  return store().areas.at(-1)!
}
const drawTerrace = (outline: Point[]) => {
  store().startTerrace()
  expect(close(outline)).toBe(true)
}
const plant = (x: number, z: number) => {
  store().startPlacing('shrub')
  expect(store().placeObject({ x, z })).toBe(true)
  store().stopPlacing()
  return store().objects.at(-1)!
}
const B = box(0, 0, 2, 2)

beforeEach(() => usePlotStore.setState(initialPlotState()))

describe('drawing areas', () => {
  it('adds the finished area, selects it and stops drawing', () => {
    const a = draw('raised-bed', B)
    expect(a).toMatchObject({ name: 'Raised bed 1', type: 'raised-bed', height: 0.4, material: 'timber', outline: B })
    expect(a.id).toMatch(/^a\d+$/)
    expect(store()).toMatchObject({ mode: 'select', draft: null, drawAreaType: null, selectedAreaId: a.id, selectedTerraceId: null, selectedObjectId: null })
    expect(draw('raised-bed', box(-3, 0, -1, 2)).name).toBe('Raised bed 2')
    expect(draw('border', box(3, 0, 4, 2)).name).toBe('Border 1')
  })

  it('closes on the first corner too', () => {
    store().startArea('path')
    for (const p of [...B, B[0]]) store().drawClick(p)
    expect(store().areas).toHaveLength(1)
  })

  it('a refused outline keeps the drawing open and says why', () => {
    drawTerrace(box(-3, -2, 0, 0))
    store().startArea('path')
    expect(close(box(-1, -1, 1, 1))).toBe(false)
    expect(store()).toMatchObject({ mode: 'draw-area', notice: 'That area crosses the edge of a terrace.', areas: [] })
    expect(store().draft?.points).toHaveLength(4)
    store().drawUndoPoint()
    expect(store().notice).toBeNull()
    store().cancelDrawing()
    expect(store()).toMatchObject({ mode: 'select', drawAreaType: null })
  })

  it('is refused while walking, and blocks walking, dropping and undo while it runs', () => {
    draw('path', B)
    store().startArea('gravel')
    expect(store().enterWalk()).toBe(false)
    expect(store().dropObject('shed', { x: -3, z: 0 })).toBe(false)
    expect(store().undo()).toBe(false)
    store().startPlacing('shrub')
    expect(store().mode).toBe('draw-area')
    store().cancelDrawing()
    store().enterWalk()
    store().startArea('gravel')
    expect(store().mode).toBe('select')
  })
})

describe('selection', () => {
  it('is exclusive between areas, terraces and objects', () => {
    drawTerrace(box(-3, -2, 0, 0))
    const t = store().terraces[0].id
    const p = plant(3, 3).id
    const a = draw('path', B).id
    store().selectTerrace(t)
    expect(store()).toMatchObject({ selectedAreaId: null, selectedTerraceId: t })
    store().selectArea(a)
    expect(store()).toMatchObject({ selectedAreaId: a, selectedTerraceId: null, selectedObjectId: null })
    store().selectObject(p)
    expect(store()).toMatchObject({ selectedAreaId: null, selectedObjectId: p })
    store().selectArea('nope')
    expect(store().selectedAreaId).toBeNull()
  })
})

describe('editing areas', () => {
  it('reshapes, and refuses a bad shape with a message', () => {
    const { id } = draw('path', B)
    const wide = box(0, 0, 3, 2)
    expect(store().setAreaOutline(id, wide)).toBe(true)
    expect(store().areas[0].outline).toEqual(wide)
    expect(store().setAreaOutline(id, box(0, 0, 9, 2))).toBe(false)
    expect(store().notice).toBe('That area is outside the plot.')
    expect(store().areas[0].outline).toEqual(wide)
    expect(store().setAreaEdgeLength(id, 0, 2)).toBe(true)
    expect(store().areas[0].outline[1].x).toBeCloseTo(2, 9)
    expect(store().setAreaEdgeLength(id, 0, 20)).toBe(false)
  })

  it('moving a bed takes the plants inside it, in one undo step', () => {
    const inside = plant(1, 1)
    const outside = plant(-2, 1)
    const { id } = draw('raised-bed', B)
    const before = designOf(store())
    expect(store().moveArea(id, { x: 1, z: 0.5 })).toBe(true)
    const at = (pid: string) => store().objects.find((o) => o.id === pid)!.position
    expect(at(inside.id)).toEqual({ x: 2, z: 1.5 })
    expect(at(outside.id)).toEqual({ x: -2, z: 1 })
    expect(store().areas[0].outline[0]).toEqual({ x: 1, z: 0.5 })
    store().undo()
    expect(designOf(store())).toEqual(before)
  })

  it('moving a path leaves plants where they are', () => {
    const p = plant(1, 1)
    const { id } = draw('gravel', B)
    expect(store().moveArea(id, { x: 1, z: 0 })).toBe(true)
    expect(store().objects.find((o) => o.id === p.id)!.position).toEqual({ x: 1, z: 1 })
  })

  it('refuses the whole move when a plant would land on something', () => {
    const p = plant(1, 1)
    const { id } = draw('border', B)
    // A border may lie under a bench, but its plant may not stand in one.
    expect(store().dropObject('bench', { x: -2, z: 1 })).toBe(true)
    const before = designOf(store())
    expect(store().moveArea(id, { x: -3, z: 0 })).toBe(false)
    expect(designOf(store())).toEqual(before)
    expect(store().notice).toBe(`${p.name}: That spot overlaps a bench.`)
  })

  it('sets height and material within limits', () => {
    const { id } = draw('raised-bed', B)
    expect(store().updateArea(id, { height: 0.6 })).toBe(true)
    expect(store().updateArea(id, { material: 'brick' })).toBe(true)
    expect(store().updateArea(id, { height: 1.2 })).toBe(false)
    expect(store().updateArea(id, { height: 0.1 })).toBe(false)
    expect(store().areas[0]).toMatchObject({ height: 0.6, material: 'brick' })
    const path = draw('path', box(-3, 0, -1, 2))
    expect(store().updateArea(path.id, { height: 0.5 })).toBe(false)
  })

  it('renames in one undo step', () => {
    const { id } = draw('path', B)
    store().renameArea(id, 'F')
    store().renameArea(id, 'Front')
    expect(store().areas[0].name).toBe('Front')
    store().undo()
    expect(store().areas[0].name).toBe('Path 1')
  })

  it('duplicates to a free spot without its plants', () => {
    plant(1, 1)
    const { id } = draw('raised-bed', B)
    store().updateArea(id, { height: 0.7 })
    expect(store().duplicateArea(id)).toBe(true)
    const [a, b] = store().areas
    expect(b).toMatchObject({ name: 'Raised bed 2', height: 0.7 })
    expect(b.id).not.toBe(a.id)
    expect(store().selectedAreaId).toBe(b.id)
    expect(store().objects).toHaveLength(1)
  })

  it('says so when there is no room for a copy', () => {
    const { id } = draw('border', box(-5, -4, 5, 4))
    expect(store().duplicateArea(id)).toBe(false)
    expect(store().notice).toBe('No free spot for the copy nearby.')
  })

  it('deletes the area and keeps its plants', () => {
    plant(1, 1)
    const { id } = draw('raised-bed', B)
    store().deleteArea(id)
    expect(store()).toMatchObject({ areas: [], selectedAreaId: null })
    expect(store().objects).toHaveLength(1)
    store().undo()
    expect(store().areas).toHaveLength(1)
  })
})

describe('changes to the ground and plot', () => {
  it('a terrace drawn over part of a path goes ahead and names the path', () => {
    const { id } = draw('path', B)
    drawTerrace(box(1, 0, 4, 3))
    expect(store().terraces).toHaveLength(1)
    expect(store().notice).toBe('Now in the way of a wall or steps: Path 1.')
    // It may still be edited while it stays no worse, and be moved clear.
    expect(store().moveArea(id, { x: 0, z: 0.5 })).toBe(true)
    expect(store().moveArea(id, { x: -2, z: 0 })).toBe(true)
  })

  it('refuses an edge change that strands an area, and asks before a new boundary removes one', () => {
    draw('path', box(3, 0, 5, 2))
    expect(store().setEdgeLength(0, 8)).toBe(false)
    expect(store().notice).toContain('Path 1')
    store().setRectangle(8, 8)
    expect(store().pendingBoundary?.removes).toEqual(['Path 1'])
    store().confirmBoundary()
    expect(store()).toMatchObject({ boundary: rectangle(8, 8), areas: [], selectedAreaId: null })
    store().undo()
    expect(store().areas).toHaveLength(1)
  })

  it('furniture is refused in a raised bed', () => {
    draw('raised-bed', B)
    expect(store().dropObject('chair', { x: 1, z: 1 })).toBe(false)
    expect(store().notice).toBe('That spot is in a raised bed.')
  })
})

it('undo drops the selection of an area that no longer exists', () => {
  draw('path', B)
  store().undo()
  expect(store()).toMatchObject({ areas: [], selectedAreaId: null })
  store().redo()
  expect(store().areas).toHaveLength(1)
})

it('loadDesign loads areas and moves the id counter past them', () => {
  const design = designOf(store())
  store().loadDesign({ ...design, areas: [{ id: 'a900', name: 'Path 1', type: 'path', outline: B }] })
  expect(store().areas).toHaveLength(1)
  expect(draw('path', box(-3, 0, -1, 2)).id).toBe('a901')
})
