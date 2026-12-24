import { beforeEach, describe, expect, it } from 'vitest'
import type { LineType } from '../lines/types'
import type { Point } from '../plot/geometry'
import { rectangle } from '../plot/geometry'
import { box } from '../walk/fixtures'
import { designOf, initialPlotState, usePlotStore } from './plotStore'

const store = () => usePlotStore.getState()
const P = (...xs: [number, number][]): Point[] => xs.map(([x, z]) => ({ x, z }))
const draw = (type: LineType, points: Point[]) => {
  store().startLine(type)
  for (const p of points) store().drawClick(p)
  if (store().mode === 'draw-line') expect(store().finishDrawing()).toBe(true)
  return store().lines.at(-1)!
}
const A = P([-2, 1], [1, 1], [1, 3])

beforeEach(() => usePlotStore.setState(initialPlotState()))

describe('drawing lines', () => {
  it('Enter finishes an open line, selects it and stops drawing', () => {
    const l = draw('fence', A)
    expect(l).toMatchObject({ name: 'Fence 1', type: 'fence', style: 'panel', height: 1.8, points: A, closed: false })
    expect(l.id).toMatch(/^l\d+$/)
    expect(store()).toMatchObject({ mode: 'select', draft: null, drawLineType: null, selectedLineId: l.id, selectedAreaId: null, selectedObjectId: null })
    expect(draw('hedge', P([0, 0], [2, 0])).name).toBe('Hedge 1')
  })

  it('clicking the first point closes a loop', () => {
    expect(draw('wall', [...A, A[0]])).toMatchObject({ closed: true, points: A })
  })

  it('needs two points, and keeps the drawing open', () => {
    store().startLine('fence')
    expect(store().finishDrawing()).toBe(false)
    store().drawClick(A[0])
    expect(store().finishDrawing()).toBe(false)
    expect(store()).toMatchObject({ mode: 'draw-line', drawError: 'too-few-points', lines: [] })
  })

  it('a refused line keeps its points and says why', () => {
    store().startPlacing('bench')
    expect(store().placeObject({ x: 0, z: 0 })).toBe(true)
    store().startLine('fence')
    store().drawClick({ x: -2, z: 0 })
    store().drawClick({ x: 2, z: 0 })
    expect(store().finishDrawing()).toBe(false)
    expect(store()).toMatchObject({ mode: 'draw-line', notice: 'That line would go through Bench 1.' })
    expect(store().draft?.points).toHaveLength(2)
    store().drawUndoPoint()
    expect(store().notice).toBeNull()
    store().cancelDrawing()
    expect(store()).toMatchObject({ mode: 'select', drawLineType: null })
  })

  it('blocks walking and undo while it runs, and is refused while walking', () => {
    draw('fence', A)
    store().startLine('hedge')
    expect(store().enterWalk()).toBe(false)
    expect(store().undo()).toBe(false)
    store().cancelDrawing()
    store().enterWalk()
    store().startLine('hedge')
    expect(store().mode).toBe('select')
  })
})

describe('editing lines', () => {
  it('moves, reshapes, sizes, renames and deletes, each undone in one step', () => {
    const l = draw('fence', A)
    const start = designOf(store())
    const now = () => store().lines[0]
    const edits: [() => unknown, object][] = [
      [() => store().moveLine(l.id, { x: 1, z: 0 }), { points: P([-1, 1], [2, 1], [2, 3]) }],
      [() => store().setLinePoints(l.id, P([-2, 1], [1, 1], [2, 3])), { points: P([-2, 1], [1, 1], [2, 3]) }],
      [() => store().setLineEdgeLength(l.id, 0, 2), { points: P([-2, 1], [0, 1], [0, 3]) }],
      [() => store().updateLine(l.id, { style: 'picket' }), { style: 'picket', height: 0.9 }],
      [() => store().updateLine(l.id, { height: 2.5 }), { height: 2.5 }]
    ]
    for (const [act, want] of edits) {
      expect(act()).toBe(true)
      expect(now()).toMatchObject(want)
      expect(store().undo()).toBe(true)
      expect(designOf(store())).toEqual(start)
    }
    store().renameLine(l.id, 'B')
    store().renameLine(l.id, 'Back')
    expect(now().name).toBe('Back')
    store().undo()
    expect(now().name).toBe('Fence 1')
    store().deleteLine(l.id)
    expect(store()).toMatchObject({ lines: [], selectedLineId: null })
  })

  it('refuses bad moves, sizes and shapes without changing anything', () => {
    const l = draw('hedge', A)
    const before = designOf(store())
    expect(store().moveLine(l.id, { x: 20, z: 0 })).toBe(false)
    expect(store().notice).toBe('That line goes outside the plot.')
    expect(store().moveLine(l.id, { x: NaN, z: 0 })).toBe(false)
    expect(store().updateLine(l.id, { height: 5 })).toBe(false)
    expect(store().setLinePoints(l.id, P([0, 0]))).toBe(false)
    expect(store().setLineEdgeLength(l.id, 0, -1)).toBe(false)
    expect(designOf(store())).toEqual(before)
  })

  it('widening a hedge into furniture is refused', () => {
    const l = draw('hedge', P([-2, 0], [2, 0]))
    store().startPlacing('bench')
    expect(store().placeObject({ x: 0, z: 1 })).toBe(true)
    expect(store().updateLine(l.id, { width: 2 })).toBe(false)
    expect(store().notice).toBe('That line would go through Bench 1.')
  })

  it('duplicates to a free spot with the same sizes, or says there is none', () => {
    const l = draw('wall', A)
    store().updateLine(l.id, { thickness: 0.3 })
    expect(store().duplicateLine(l.id)).toBe(true)
    const copy = store().lines[1]
    expect(copy).toMatchObject({ name: 'Garden wall 2', thickness: 0.3 })
    expect(copy.points).not.toEqual(l.points)
    expect(store().selectedLineId).toBe(copy.id)
    const b = store().boundary
    const round = draw('fence', [...b, b[0]])
    expect(store().duplicateLine(round.id)).toBe(false)
    expect(store().notice).toBe('No free spot for the copy nearby.')
  })
})

describe('changes around lines', () => {
  it('a smaller plot asks before removing a line, or refuses an edge', () => {
    draw('fence', P([3, 1], [4, 1]))
    expect(store().setEdgeLength(0, 6)).toBe(false)
    expect(store().notice).toContain('Fence 1')
    store().setRectangle(4, 8)
    expect(store().pendingBoundary?.removes).toEqual(['Fence 1'])
    store().confirmBoundary()
    expect(store()).toMatchObject({ lines: [], selectedLineId: null, boundary: rectangle(4, 8) })
  })

  it('steps added under a line are named, and the line can still be edited', () => {
    store().startTerrace()
    for (const p of box(-2, -3, 2, 0)) store().drawClick(p)
    store().finishDrawing()
    const t = store().terraces[0]
    store().updateTerrace(t.id, { height: 0.6 })
    const l = draw('fence', P([0, -2], [0, 3]))
    const notices = [0, 1, 2, 3].map((i) => {
      store().addFlight(t.id, i)
      return store().notice
    })
    expect(notices).toContain('Now in the way of a wall or steps: Fence 1.')
    expect(store().updateLine(l.id, { height: 1.5 })).toBe(true)
  })

  it('loadDesign keeps new ids clear of loaded ones', () => {
    const l = draw('fence', A)
    store().loadDesign({ ...designOf(store()), lines: [{ ...l, id: 'l900' }] })
    expect(store().selectedLineId).toBeNull()
    expect(draw('fence', P([0, -1], [2, -1])).id).toBe('l901')
  })
})
