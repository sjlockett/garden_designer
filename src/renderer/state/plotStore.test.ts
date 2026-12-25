import { beforeEach, describe, expect, it } from 'vitest'
import { edgeLengths, polygonArea, rectangle } from '../plot/geometry'
import { terracesOutside } from '../terrain/terraces'
import { deriveEdges } from '../terrain/edges'
import type { CatalogueId } from '../objects/types'
import { objectsInTheWay } from '../objects/placement'
import { stressDesign } from '../objects/stress'
import { defaultHouse } from '../house/house'
import { designOf, initialPlotState, usePlotStore, type OrbitPose } from './plotStore'

const store = () => usePlotStore.getState()

beforeEach(() => {
  usePlotStore.setState(initialPlotState())
})

describe('plot store', () => {
  it('has sensible defaults', () => {
    const s = store()
    expect(s.boundary).toEqual(rectangle(10, 8))
    expect(s.groundType).toBe('lawn')
    expect(s.snapStep).toBe(0.5)
    expect(s.mode).toBe('select')
    expect(s.draft).toBeNull()
    expect(s.view).toBe('orbit')
  })

  it('setNotice sets and clears the notice', () => {
    store().setNotice('hello')
    expect(store().notice).toBe('hello')
    store().setNotice(null)
    expect(store().notice).toBeNull()
  })

  it('setRectangle replaces the boundary', () => {
    store().setRectangle(12, 6)
    expect(polygonArea(store().boundary)).toBeCloseTo(72, 9)
  })

  it('setRectangle ignores non-positive sizes', () => {
    store().setRectangle(0, 6)
    expect(store().boundary).toEqual(rectangle(10, 8))
  })

  it('setEdgeLength applies a valid change', () => {
    expect(store().setEdgeLength(0, 14)).toBe(true)
    expect(edgeLengths(store().boundary)[0]).toBeCloseTo(14, 9)
  })

  it('setEdgeLength rejects an invalid change and keeps the boundary', () => {
    expect(store().setEdgeLength(0, 0)).toBe(false)
    expect(store().boundary).toEqual(rectangle(10, 8))
  })

  it('sets ground type and snap step', () => {
    store().setGroundType('gravel')
    store().setSnapStep(0.1)
    expect(store().groundType).toBe('gravel')
    expect(store().snapStep).toBe(0.1)
  })

  describe('drawing', () => {
    it('startDrawing enters draw mode with an empty draft', () => {
      store().startDrawing()
      expect(store().mode).toBe('draw-plot')
      expect(store().draft).toEqual({ points: [] })
    })

    it('snaps clicks to the snap step', () => {
      store().startDrawing()
      store().drawClick({ x: 1.2, z: 0.8 })
      expect(store().draft!.points).toEqual([{ x: 1, z: 1 }])
    })

    it('closing on the first point replaces the boundary and returns to select mode', () => {
      store().startDrawing()
      for (const pt of [
        { x: 0, z: 0 },
        { x: 6, z: 0 },
        { x: 6, z: 4 },
        { x: 0, z: 4 },
        { x: 0.1, z: 0.1 }
      ]) {
        store().drawClick(pt)
      }
      expect(store().mode).toBe('select')
      expect(store().draft).toBeNull()
      expect(polygonArea(store().boundary)).toBeCloseTo(24, 9)
    })

    it('finishDrawing fails with fewer than 3 points and keeps drawing', () => {
      store().startDrawing()
      store().drawClick({ x: 0, z: 0 })
      store().drawClick({ x: 4, z: 0 })
      expect(store().finishDrawing()).toBe(false)
      expect(store().mode).toBe('draw-plot')
      expect(store().draft!.points).toHaveLength(2)
    })

    it('finishDrawing with a valid outline sets the boundary', () => {
      store().startDrawing()
      store().drawClick({ x: 0, z: 0 })
      store().drawClick({ x: 4, z: 0 })
      store().drawClick({ x: 4, z: 3 })
      expect(store().finishDrawing()).toBe(true)
      expect(polygonArea(store().boundary)).toBeCloseTo(6, 9)
      expect(store().mode).toBe('select')
    })

    it('drawUndoPoint removes the last point', () => {
      store().startDrawing()
      store().drawClick({ x: 0, z: 0 })
      store().drawClick({ x: 4, z: 0 })
      store().drawUndoPoint()
      expect(store().draft!.points).toEqual([{ x: 0, z: 0 }])
    })

    it('cancelDrawing leaves the boundary untouched', () => {
      store().startDrawing()
      store().drawClick({ x: 0, z: 0 })
      store().cancelDrawing()
      expect(store().mode).toBe('select')
      expect(store().draft).toBeNull()
      expect(store().boundary).toEqual(rectangle(10, 8))
    })

    it('a failed close by clicking explains why, and the next action clears it', () => {
      store().startDrawing()
      expect(store().drawError).toBeNull()
      for (const pt of [
        { x: 0, z: 0 },
        { x: 4, z: 4 },
        { x: 4, z: 0 },
        { x: 0, z: 4 },
        { x: 0, z: 0 }
      ]) {
        store().drawClick(pt)
      }
      expect(store().mode).toBe('draw-plot')
      expect(store().drawError).toBe('invalid-shape')
      store().drawUndoPoint()
      expect(store().drawError).toBeNull()
    })

    it('finishDrawing explains a failure', () => {
      store().startDrawing()
      store().drawClick({ x: 0, z: 0 })
      store().finishDrawing()
      expect(store().drawError).toBe('too-few-points')
      store().drawClick({ x: 4, z: 0 })
      expect(store().drawError).toBeNull()
    })

    it('cancel and restart clear the error', () => {
      store().startDrawing()
      store().finishDrawing()
      store().cancelDrawing()
      expect(store().drawError).toBeNull()
      store().startDrawing()
      store().finishDrawing()
      store().startDrawing()
      expect(store().drawError).toBeNull()
    })

    it('drawClick does nothing outside draw mode', () => {
      store().drawClick({ x: 0, z: 0 })
      expect(store().draft).toBeNull()
    })
  })

  it('toggleView flips between orbit and top', () => {
    store().toggleView()
    expect(store().view).toBe('top')
    store().toggleView()
    expect(store().view).toBe('orbit')
  })
})

const patio = [
  { x: -5, z: -4 },
  { x: 0, z: -4 },
  { x: 0, z: -1 },
  { x: -5, z: -1 }
]

function drawTerrace(points: { x: number; z: number }[]): boolean {
  store().startTerrace()
  for (const p of points) store().drawClick(p)
  return store().finishDrawing()
}

describe('design state', () => {
  it('has terrain and house defaults', () => {
    const s = store()
    expect(s.existing).toEqual({ atHouse: -0.15, fall: 0 })
    expect(s.terraces).toEqual([])
    expect(s.house.width).toBe(10)
    expect(s.mode).toBe('select')
    expect(s.selectedTerraceId).toBeNull()
    expect(s.pendingBoundary).toBeNull()
    expect(s.notice).toBeNull()
  })

  it('designOf returns exactly the design keys', () => {
    expect(Object.keys(designOf(store())).sort()).toEqual(['areas', 'boundary', 'existing', 'groundType', 'house', 'lines', 'objects', 'ponds', 'terraces'])
  })

  it('setExistingGround merges a patch', () => {
    store().setExistingGround({ fall: 0.5 })
    expect(store().existing).toEqual({ atHouse: -0.15, fall: 0.5 })
  })

  describe('terraces', () => {
    it('drawing a terrace on the house edge adds "Patio", selects it and returns to select mode', () => {
      expect(drawTerrace(patio)).toBe(true)
      const t = store().terraces[0]
      expect(t.name).toBe('Patio')
      expect(t.outline).toEqual(patio)
      expect(store().selectedTerraceId).toBe(t.id)
      expect(store().mode).toBe('select')
      expect(store().draft).toBeNull()
    })

    it('an overlapping terrace is refused with drawError and nothing is added', () => {
      drawTerrace(patio)
      expect(drawTerrace([{ x: -3, z: -3 }, { x: 3, z: -3 }, { x: 3, z: 2 }, { x: -3, z: 2 }])).toBe(false)
      expect(store().drawError).toBe('overlaps')
      expect(store().terraces).toHaveLength(1)
      expect(store().mode).toBe('draw-terrace')
    })

    it('clicking back on the first point closes a terrace', () => {
      store().startTerrace()
      for (const p of [...patio, { x: -5, z: -4 }]) store().drawClick(p)
      expect(store().terraces).toHaveLength(1)
      expect(store().mode).toBe('select')
    })

    it('terrace points snap to the snap step', () => {
      store().startTerrace()
      store().drawClick({ x: -4.8, z: -3.9 })
      expect(store().draft!.points).toEqual([{ x: -5, z: -4 }])
    })

    it('starting one drawing mode cancels the other', () => {
      store().startDrawing()
      store().startTerrace()
      expect(store().mode).toBe('draw-terrace')
      expect(store().draft).toEqual({ points: [] })
      store().drawClick({ x: 0, z: 0 })
      store().startDrawing()
      expect(store().mode).toBe('draw-plot')
      expect(store().draft).toEqual({ points: [] })
    })

    it('cancelDrawing and drawUndoPoint work in terrace mode', () => {
      store().startTerrace()
      store().drawClick({ x: 0, z: 0 })
      store().drawClick({ x: 1, z: 0 })
      store().drawUndoPoint()
      expect(store().draft!.points).toHaveLength(1)
      store().cancelDrawing()
      expect(store().mode).toBe('select')
      expect(store().draft).toBeNull()
    })

    it('updateTerrace patches name, height and surface', () => {
      drawTerrace(patio)
      const id = store().terraces[0].id
      store().updateTerrace(id, { name: 'Deck', height: -0.6, surface: 'gravel' })
      expect(store().terraces[0]).toMatchObject({ name: 'Deck', height: -0.6, surface: 'gravel' })
    })

    it('setTerraceOutline refuses a different vertex count and an invalid outline', () => {
      drawTerrace(patio)
      const id = store().terraces[0].id
      expect(store().setTerraceOutline(id, patio.slice(0, 3))).toBe('invalid-shape')
      expect(store().setTerraceOutline(id, patio.map((p) => ({ ...p, x: p.x - 3 })))).toBe('outside-plot')
      expect(store().terraces[0].outline).toEqual(patio)
      const moved = patio.map((p) => ({ ...p, z: p.z + 1 }))
      expect(store().setTerraceOutline(id, moved)).toBeNull()
      expect(store().terraces[0].outline).toEqual(moved)
    })

    it('setTerraceEdgeLength refuses a result outside the plot and changes nothing', () => {
      drawTerrace(patio)
      const id = store().terraces[0].id
      expect(store().setTerraceEdgeLength(id, 1, 5)).toBe(true)
      expect(store().setTerraceEdgeLength(id, 0, 20)).toBe(false)
      expect(edgeLengths(store().terraces[0].outline)[0]).toBeCloseTo(5, 9)
    })

    it('deleteTerrace removes it and clears the selection', () => {
      drawTerrace(patio)
      const id = store().terraces[0].id
      store().deleteTerrace(id)
      expect(store().terraces).toEqual([])
      expect(store().selectedTerraceId).toBeNull()
    })

    it('a new terrace after a delete gets a free name', () => {
      drawTerrace(patio)
      drawTerrace([{ x: 1, z: 1 }, { x: 3, z: 1 }, { x: 3, z: 3 }, { x: 1, z: 3 }])
      drawTerrace([{ x: -4, z: 1 }, { x: -2, z: 1 }, { x: -2, z: 3 }, { x: -4, z: 3 }])
      store().deleteTerrace(store().terraces[1].id)
      drawTerrace([{ x: 1, z: 1 }, { x: 3, z: 1 }, { x: 3, z: 3 }, { x: 1, z: 3 }])
      const names = store().terraces.map((t) => t.name)
      expect(new Set(names).size).toBe(names.length)
    })
  })

  describe('flights', () => {
    it('addFlight centres a 1.2 m flight; update and remove work', () => {
      drawTerrace(patio)
      const t = store().terraces[0]
      store().addFlight(t.id, 1)
      const f = store().terraces[0].flights[0]
      expect(f).toMatchObject({ edgeIndex: 1, width: 1.2 })
      expect(f.offset).toBeCloseTo((3 - 1.2) / 2, 9)
      store().updateFlight(t.id, f.id, { offset: 0.2, width: 1 })
      expect(store().terraces[0].flights[0]).toMatchObject({ offset: 0.2, width: 1 })
      store().removeFlight(t.id, f.id)
      expect(store().terraces[0].flights).toEqual([])
    })

    it('a flight is kept when the ground change removes the drop', () => {
      drawTerrace(patio)
      store().addFlight(store().terraces[0].id, 1)
      store().setExistingGround({ fall: 0 })
      expect(store().terraces[0].flights).toHaveLength(1)
    })
  })

  describe('plot edits with terraces', () => {
    it('setEdgeLength is refused when it would leave a terrace outside, with a notice', () => {
      drawTerrace(patio)
      expect(store().setEdgeLength(1, 2)).toBe(false)
      expect(store().notice).toContain('Patio')
      expect(store().boundary).toEqual(rectangle(10, 8))
    })

    it('the notice clears on the next successful design edit', () => {
      drawTerrace(patio)
      store().setEdgeLength(1, 2)
      store().setExistingGround({ fall: 0.1 })
      expect(store().notice).toBeNull()
    })

    it('setEdgeLength refits the house to a changed house edge', () => {
      expect(store().setEdgeLength(0, 12)).toBe(true)
      expect(store().house.width).toBeLessThanOrEqual(12)
    })

    it('setRectangle with a terrace outside proposes a boundary and leaves the plot unchanged', () => {
      drawTerrace(patio)
      store().setRectangle(4, 4)
      expect(store().pendingBoundary!.removes).toEqual(['Patio'])
      expect(store().boundary).toEqual(rectangle(10, 8))
      expect(store().terraces).toHaveLength(1)
    })

    it('confirmBoundary applies it and removes the terraces', () => {
      drawTerrace(patio)
      store().setRectangle(4, 4)
      store().confirmBoundary()
      expect(store().boundary).toEqual(rectangle(4, 4))
      expect(store().terraces).toEqual([])
      expect(store().selectedTerraceId).toBeNull()
      expect(store().pendingBoundary).toBeNull()
      expect(store().house.width).toBe(4)
    })

    it('confirmBoundary never exposes a state with a terrace outside the plot', () => {
      drawTerrace(patio)
      store().setRectangle(4, 4)
      const seen: boolean[] = []
      const unsub = usePlotStore.subscribe((s) => seen.push(terracesOutside(s.boundary, s.terraces).length === 0))
      store().confirmBoundary()
      unsub()
      expect(seen.length).toBeGreaterThan(0)
      expect(seen.every(Boolean)).toBe(true)
    })

    it('starting a drawing clears a pending boundary', () => {
      drawTerrace(patio)
      store().setRectangle(4, 4)
      store().startTerrace()
      expect(store().pendingBoundary).toBeNull()
    })

    it('cancelBoundary leaves everything as it was', () => {
      drawTerrace(patio)
      store().setRectangle(4, 4)
      store().cancelBoundary()
      expect(store().pendingBoundary).toBeNull()
      expect(store().boundary).toEqual(rectangle(10, 8))
      expect(store().terraces).toHaveLength(1)
    })

    it('setRectangle without conflicts applies straight away and resets the house', () => {
      store().setHouse({ width: 9 })
      store().setRectangle(12, 8)
      expect(store().pendingBoundary).toBeNull()
      expect(store().house.width).toBe(12)
    })

    it('closing a plot drawing that strands a terrace proposes the boundary', () => {
      drawTerrace(patio)
      store().startDrawing()
      for (const p of [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 3 }]) store().drawClick(p)
      expect(store().finishDrawing()).toBe(true)
      expect(store().pendingBoundary!.removes).toEqual(['Patio'])
      expect(store().mode).toBe('select')
      expect(store().boundary).toEqual(rectangle(10, 8))
    })
  })

  describe('house', () => {
    it('setHouse changing the edge fits the width to it', () => {
      expect(store().setHouse({ edgeIndex: 1 })).toBe(true)
      expect(store().house.edgeIndex).toBe(1)
      expect(store().house.width).toBe(8)
    })

    it('setHouse refuses non-positive sizes and a width past the edge', () => {
      expect(store().setHouse({ depth: 0 })).toBe(false)
      expect(store().setHouse({ height: -1 })).toBe(false)
      expect(store().setHouse({ width: 0 })).toBe(false)
      expect(store().setHouse({ width: 11 })).toBe(false)
      expect(store().house.width).toBe(10)
    })

    it('setHouse refuses a width that squeezes the openings out, with a notice', () => {
      expect(store().setHouse({ width: 1 })).toBe(false)
      expect(store().house.width).toBe(10)
      expect(store().notice).toBe('The door and windows would not fit.')
    })

    it('setHouse shrinks the default house to 6 m by packing the openings', () => {
      expect(store().setHouse({ width: 6 })).toBe(true)
      expect(store().house.width).toBe(6)
      expect(store().notice).toBeNull()
    })

    it('setEdgeLength shortens the house edge and packs the openings', () => {
      expect(store().setEdgeLength(0, 6)).toBe(true)
      expect(store().house.width).toBeCloseTo(6)
    })

    it('a plot with a very short first edge gets the house on its longest edge and stays editable', () => {
      store().startDrawing()
      for (const p of [
        { x: 0, z: 0 },
        { x: 0.5, z: 0 },
        { x: 4, z: 3 },
        { x: 0, z: 3 }
      ])
        store().drawClick(p)
      expect(store().finishDrawing()).toBe(true)
      expect(store().house.edgeIndex).toBe(1)
      expect(store().setEdgeLength(0, 1)).toBe(true)
      expect(store().setHouse({ height: 6 })).toBe(true)
      expect(store().setHouse({ offset: 0.5, width: 3.5 })).toBe(true)
      expect(store().house).toMatchObject({ edgeIndex: 1, offset: 0.5, width: 3.5, height: 6 })
    })

    it('setHouse applies a valid depth', () => {
      expect(store().setHouse({ depth: 6 })).toBe(true)
      expect(store().house.depth).toBe(6)
    })

    it('removeOpening refuses the door and removes a window', () => {
      expect(store().removeOpening('door')).toBe(false)
      expect(store().removeOpening('win-1')).toBe(true)
      expect(store().house.openings.some((o) => o.id === 'win-1')).toBe(false)
    })

    it('addOpening fills the first free gap and refuses when the wall is full', () => {
      store().removeOpening('win-1')
      expect(store().addOpening('window')).toBe(true)
      const added = store().house.openings.find((o) => o.id.startsWith('w') && !o.id.startsWith('win'))!
      expect(added).toMatchObject({ kind: 'window', offset: 0, width: 1.2, height: 1.2, sill: 0.9 })
      expect(store().addOpening('window')).toBe(true)
      expect(store().house.openings.length).toBeGreaterThan(3)
    })

    it('addOpening returns false on a full wall', () => {
      store().setHouse({ edgeIndex: 1 })
      while (store().addOpening('window'));
      expect(store().addOpening('window')).toBe(false)
    })

    it('a window can go above another opening, but not above the wall', () => {
      expect(store().updateOpening('win-1', { offset: 4.4, sill: 3.4 })).toBe(true)
      expect(store().updateOpening('win-1', { sill: 4.5 })).toBe(false)
      expect(store().notice).toBe('That would reach above the top of the wall.')
      expect(store().setHouse({ height: 4 })).toBe(false)
      expect(store().notice).toBe('The door and windows would not fit under that height.')
      expect(store().setHouse({ height: 4.6 })).toBe(true)
    })

    it('adds and removes doors but keeps the last one', () => {
      expect(store().addOpening('door')).toBe(true)
      const id = store().selectedOpeningId!
      expect(store().house.openings.find((o) => o.id === id)).toMatchObject({ kind: 'door', sill: 0, height: 2.1 })
      expect(store().removeOpening('door')).toBe(true)
      expect(store().removeOpening(id)).toBe(false)
      expect(store().notice).toBe('The house needs at least one door.')
      expect(store().undo()).toBe(true)
      expect(store().undo()).toBe(true)
      expect(store().selectedOpeningId).toBeNull()
    })

    it('updateOpening validates the result', () => {
      expect(store().updateOpening('door', { width: 1 })).toBe(true)
      expect(store().house.openings.find((o) => o.id === 'door')!.width).toBe(1)
      expect(store().updateOpening('door', { width: 0 })).toBe(false)
      expect(store().updateOpening('door', { sill: -1 })).toBe(false)
      expect(store().updateOpening('door', { sill: 0.3 })).toBe(false)
      expect(store().updateOpening('door', { offset: 1.5 })).toBe(false)
      expect(store().updateOpening('door', { offset: 100 })).toBe(false)
      expect(store().updateOpening('nope', { width: 1 })).toBe(false)
    })

    it('updateOpening explains an overlap or an opening off the wall', () => {
      expect(store().updateOpening('door', { offset: 1.5 })).toBe(false)
      expect(store().notice).toBe('That opening would overlap another or leave the wall.')
      store().setNotice(null)
      expect(store().updateOpening('door', { offset: 100 })).toBe(false)
      expect(store().notice).toBe('That opening would overlap another or leave the wall.')
    })
  })
})

describe('walk mode', () => {
  it('enterWalk from orbit and leaveWalk returns to orbit', () => {
    expect(store().enterWalk()).toBe(true)
    expect(store().view).toBe('walk')
    store().leaveWalk()
    expect(store().view).toBe('orbit')
  })

  it('enterWalk from top returns to top', () => {
    store().toggleView()
    store().enterWalk()
    store().leaveWalk()
    expect(store().view).toBe('top')
  })

  it('enterWalk is refused while drawing', () => {
    store().startDrawing()
    expect(store().enterWalk()).toBe(false)
    expect(store().view).toBe('orbit')
  })

  it('enterWalk is refused while a boundary change awaits confirmation', () => {
    usePlotStore.setState({ pendingBoundary: { boundary: rectangle(6, 6), removes: ['Patio'], replaces: false } })
    expect(store().enterWalk()).toBe(false)
    expect(store().view).toBe('orbit')
  })

  it('enterWalk is refused when already walking, and leaving still returns to the first view', () => {
    store().enterWalk()
    expect(store().enterWalk()).toBe(false)
    store().leaveWalk()
    expect(store().view).toBe('orbit')
  })

  it('leaveWalk does nothing when not walking', () => {
    store().toggleView()
    store().leaveWalk()
    expect(store().view).toBe('top')
  })

  it('toggleView does nothing while walking', () => {
    store().enterWalk()
    store().toggleView()
    expect(store().view).toBe('walk')
  })

  it('takeOrbitPose returns the saved pose once', () => {
    const pose: OrbitPose = { position: [1, 2, 3], target: [4, 5, 6] }
    store().saveOrbitPose(pose)
    expect(store().takeOrbitPose()).toEqual(pose)
    expect(store().takeOrbitPose()).toBeNull()
  })
})

describe('undo history', () => {
  type S = ReturnType<typeof store>
  const tid = () => store().terraces[0].id
  const fid = () => store().terraces[0].flights[0].id
  const withTerrace = () => {
    drawTerrace(patio)
  }
  const withFlight = () => {
    drawTerrace(patio)
    store().addFlight(tid(), 1)
  }

  const cases: [string, (() => void) | null, (s: S) => unknown][] = [
    ['setRectangle', null, (s) => s.setRectangle(6, 5)],
    ['setEdgeLength', null, (s) => s.setEdgeLength(1, 7)],
    ['setGroundType', null, (s) => s.setGroundType('gravel')],
    ['setExistingGround', null, (s) => s.setExistingGround({ fall: 1 })],
    [
      'terrace draw',
      null,
      (s) => {
        s.startTerrace()
        for (const p of patio) store().drawClick(p)
        store().finishDrawing()
      }
    ],
    ['updateTerrace', withTerrace, (s) => s.updateTerrace(tid(), { height: 0.3 })],
    ['setTerraceOutline', withTerrace, (s) => s.setTerraceOutline(tid(), patio.map((p) => ({ ...p, z: p.z + 1 })))],
    ['setTerraceEdgeLength', withTerrace, (s) => s.setTerraceEdgeLength(tid(), 1, 2)],
    ['deleteTerrace', withTerrace, (s) => s.deleteTerrace(tid())],
    ['addFlight', withTerrace, (s) => s.addFlight(tid(), 1)],
    ['updateFlight', withFlight, (s) => s.updateFlight(tid(), fid(), { offset: 0.2, width: 1 })],
    ['removeFlight', withFlight, (s) => s.removeFlight(tid(), fid())],
    ['setHouse', null, (s) => s.setHouse({ width: 9 })],
    ['addOpening', () => store().removeOpening('win-2'), (s) => s.addOpening('window')],
    ['updateOpening', null, (s) => s.updateOpening('win-1', { sill: 1.1, height: 1 })],
    ['removeOpening', null, (s) => s.removeOpening('win-1')],
    [
      'confirmBoundary',
      () => {
        drawTerrace(patio)
        store().setRectangle(4, 4)
      },
      (s) => s.confirmBoundary()
    ]
  ]

  it.each(cases)('%s is undoable and redoable', (_name, setup, action) => {
    setup?.()
    const before = designOf(store())
    const stepsBefore = store().history.past.length
    action(store())
    const after = designOf(store())
    expect(after).not.toEqual(before)
    expect(store().history.past).toHaveLength(stepsBefore + 1)
    expect(store().canUndo()).toBe(true)
    expect(store().undo()).toBe(true)
    expect(designOf(store())).toEqual(before)
    expect(store().canRedo()).toBe(true)
    expect(store().redo()).toBe(true)
    expect(designOf(store())).toEqual(after)
    expect(store().canRedo()).toBe(false)
  })

  it('typing a terrace name is one undo step', () => {
    drawTerrace(patio)
    const id = tid()
    for (const name of ['D', 'De', 'Dec', 'Deck']) store().updateTerrace(id, { name }, `terrace-name:${id}`)
    expect(store().terraces[0].name).toBe('Deck')
    expect(store().undo()).toBe(true)
    expect(store().terraces[0].name).toBe('Patio')
    expect(store().undo()).toBe(true)
    expect(store().terraces).toEqual([])
    expect(store().canUndo()).toBe(false)
  })

  it('a different edit between keystrokes splits the name into two steps', () => {
    drawTerrace(patio)
    const id = tid()
    store().updateTerrace(id, { name: 'D' }, `terrace-name:${id}`)
    store().setGroundType('gravel')
    store().updateTerrace(id, { name: 'De' }, `terrace-name:${id}`)
    store().undo()
    expect(store().terraces[0].name).toBe('D')
    expect(store().groundType).toBe('gravel')
  })

  it('setSnapStep, selection and view changes are not undo steps', () => {
    drawTerrace(patio)
    usePlotStore.setState({ history: { past: [], future: [], lastGroup: null } })
    store().setSnapStep(0.1)
    store().selectTerrace(null)
    store().selectTerrace(tid())
    store().toggleView()
    store().toggleView()
    store().enterWalk()
    store().leaveWalk()
    store().saveOrbitPose({ position: [1, 2, 3], target: [0, 0, 0] })
    store().setNotice('hi')
    store().startDrawing()
    store().drawClick({ x: 0, z: 0 })
    store().cancelDrawing()
    store().setRectangle(4, 4)
    store().cancelBoundary()
    store().setDragging(true)
    store().setDragging(false)
    store().startPlacing('shrub')
    store().placeObject({ x: 50, z: 50 })
    store().stopPlacing()
    store().selectObject('nothing')
    store().selectObject(null)
    expect(store().canUndo()).toBe(false)
    expect(store().history.past).toEqual([])
  })

  it('an edit that changes nothing is not an undo step', () => {
    store().setGroundType('lawn')
    store().setExistingGround({ fall: 0 })
    expect(store().canUndo()).toBe(false)
  })

  it('undo is refused while drawing, confirming, dragging or walking', () => {
    drawTerrace(patio)
    store().setGroundType('gravel')
    store().undo()
    const refusedBoth = () => {
      expect(store().canUndo()).toBe(false)
      expect(store().canRedo()).toBe(false)
      expect(store().undo()).toBe(false)
      expect(store().redo()).toBe(false)
    }

    store().startDrawing()
    refusedBoth()
    store().cancelDrawing()

    store().startTerrace()
    refusedBoth()
    store().cancelDrawing()

    store().setRectangle(4, 4)
    refusedBoth()
    expect(store().boundary).toEqual(rectangle(10, 8))
    store().cancelBoundary()

    store().setDragging(true)
    refusedBoth()
    store().setDragging(false)

    store().enterWalk()
    refusedBoth()
    store().leaveWalk()

    expect(store().groundType).toBe('lawn')
    expect(store().terraces).toHaveLength(1)
    expect(store().canRedo()).toBe(true)
    expect(store().redo()).toBe(true)
    expect(store().groundType).toBe('gravel')
  })

  it('undo clears a selection whose object no longer exists', () => {
    drawTerrace(patio)
    const id = tid()
    store().updateTerrace(id, { height: 0.3 })
    expect(store().selectedTerraceId).toBe(id)
    store().undo()
    expect(store().selectedTerraceId).toBe(id)
    store().undo()
    expect(store().terraces).toEqual([])
    expect(store().selectedTerraceId).toBeNull()
    store().redo()
    expect(store().terraces).toHaveLength(1)
    expect(store().selectedTerraceId).toBeNull()
  })

  it('redo clears a selection whose terrace it removes', () => {
    drawTerrace(patio)
    const id = tid()
    store().deleteTerrace(id)
    store().undo()
    store().selectTerrace(id)
    store().redo()
    expect(store().terraces).toEqual([])
    expect(store().selectedTerraceId).toBeNull()
  })

  it('a successful undo returns to select mode and clears the notice', () => {
    store().setGroundType('gravel')
    store().setNotice('Something refused.')
    usePlotStore.setState({ drawError: 'overlaps' })
    expect(store().undo()).toBe(true)
    expect(store().mode).toBe('select')
    expect(store().draft).toBeNull()
    expect(store().drawError).toBeNull()
    expect(store().notice).toBeNull()
  })

  it('a new edit clears redo', () => {
    store().setGroundType('gravel')
    store().setGroundType('soil')
    store().undo()
    expect(store().canRedo()).toBe(true)
    store().setExistingGround({ fall: 0.5 })
    expect(store().canRedo()).toBe(false)
    expect(store().redo()).toBe(false)
    store().undo()
    store().undo()
    expect(store().groundType).toBe('lawn')
    expect(store().canUndo()).toBe(false)
  })

  it('history holds at most 100 steps', () => {
    for (let i = 1; i <= 120; i++) store().setExistingGround({ fall: i / 100 })
    let undone = 0
    while (store().undo()) undone++
    expect(undone).toBe(100)
    expect(store().existing.fall).toBeCloseTo(0.2, 9)
  })
})

describe('undo groups end between editing sessions', () => {
  const second = [{ x: 1, z: 1 }, { x: 3, z: 1 }, { x: 3, z: 3 }, { x: 1, z: 3 }]
  const rename = (id: string, names: string[]) => {
    for (const name of names) store().updateTerrace(id, { name }, `terrace-name:${id}`)
  }

  it('two rename sessions separated by a blur (endGroup) are two undo steps', () => {
    drawTerrace(patio)
    const id = store().terraces[0].id
    rename(id, ['D', 'De', 'Deck'])
    store().endGroup()
    rename(id, ['Deck ', 'Deck 2'])
    expect(store().undo()).toBe(true)
    expect(store().terraces[0].name).toBe('Deck')
    expect(store().undo()).toBe(true)
    expect(store().terraces[0].name).toBe('Patio')
  })

  it('two rename sessions separated by selecting another terrace and back are two undo steps', () => {
    drawTerrace(patio)
    drawTerrace(second)
    const id = store().terraces[0].id
    store().selectTerrace(id)
    rename(id, ['D', 'Deck'])
    store().selectTerrace(store().terraces[1].id)
    store().selectTerrace(id)
    rename(id, ['Deck 2'])
    store().undo()
    expect(store().terraces[0].name).toBe('Deck')
    store().undo()
    expect(store().terraces[0].name).toBe('Patio')
    expect(store().terraces).toHaveLength(2)
  })

  it('a grouped edit that changes nothing does not keep the old group alive across a blur', () => {
    drawTerrace(patio)
    const id = store().terraces[0].id
    rename(id, ['Deck'])
    store().endGroup()
    rename(id, ['Deck'])
    expect(store().history.lastGroup).toBeNull()
    rename(id, ['Deck 2'])
    store().undo()
    expect(store().terraces[0].name).toBe('Deck')
  })

  it('endGroup records no step and keeps redo', () => {
    store().setGroundType('gravel')
    store().undo()
    const before = store().history
    store().endGroup()
    expect(store().history.past).toEqual(before.past)
    expect(store().canRedo()).toBe(true)
  })
})

describe('objects', () => {
  const obj = (i = 0) => store().objects[i]
  const place = (kind: CatalogueId, p: { x: number; z: number }) => {
    store().startPlacing(kind)
    const ok = store().placeObject(p)
    store().stopPlacing()
    return ok
  }
  const inTheWay = () => {
    const d = designOf(store())
    return objectsInTheWay(d, deriveEdges(d))
  }
  /** Patio raised so a wall runs along z = -1 (x -5..0), with a bench straddling it placed first. */
  const benchThenRaise = () => {
    drawTerrace(patio)
    place('bench', { x: -2.5, z: -1 })
    store().updateTerrace(store().terraces[0].id, { height: 0.3 })
  }

  describe('one selection at a time', () => {
    const selectPlant = () => {
      place('shrub', { x: 3, z: 3 })
      store().selectObject(obj().id)
      expect(store().selectedObjectId).toBe(obj().id)
    }

    it('starting a terrace drawing clears the selected object', () => {
      selectPlant()
      store().startTerrace()
      expect(store().selectedObjectId).toBeNull()
    })

    it('starting a plot drawing clears the selected object', () => {
      selectPlant()
      store().startDrawing()
      expect(store().selectedObjectId).toBeNull()
    })

    it('a new terrace is the only selection', () => {
      selectPlant()
      expect(drawTerrace([{ x: -4, z: -3 }, { x: -1, z: -3 }, { x: -1, z: -1 }, { x: -4, z: -1 }])).toBe(true)
      expect(store().selectedTerraceId).toBe(store().terraces[0].id)
      expect(store().selectedObjectId).toBeNull()
    })

    it('adding a terrace clears an object selection however it arose', () => {
      place('shrub', { x: 3, z: 3 })
      store().startTerrace()
      usePlotStore.setState({ selectedObjectId: obj().id })
      for (const p of [{ x: -4, z: -3 }, { x: -1, z: -3 }, { x: -1, z: -1 }, { x: -4, z: -1 }]) store().drawClick(p)
      expect(store().finishDrawing()).toBe(true)
      expect(store().selectedObjectId).toBeNull()
    })
  })

  it('placeObject snaps and adds a plant, staying in place mode', () => {
    store().startPlacing('shrub')
    expect(store().mode).toBe('place')
    expect(store().placeId).toBe('shrub')
    expect(store().placeObject({ x: 1.2, z: 2.9 })).toBe(true)
    expect(store().objects).toHaveLength(1)
    expect(obj()).toMatchObject({ kind: 'plant', name: 'Shrub 1', position: { x: 1, z: 3 }, height: 1.2, spread: 1 })
    expect(obj().id).toMatch(/^p\d+$/)
    expect(store().mode).toBe('place')
    expect(store().placeObject({ x: -2, z: 2 })).toBe(true)
    expect(obj(1).name).toBe('Shrub 2')
    expect(obj(1).id).not.toBe(obj().id)
    store().startPlacing('bench')
    expect(store().placeObject({ x: 2, z: -2 })).toBe(true)
    expect(obj(2)).toMatchObject({ kind: 'item', type: 'bench', name: 'Bench 1', rotation: 0, width: 1.5, depth: 0.6, height: 0.85 })
    expect(obj(2).id).toMatch(/^i\d+$/)
    store().stopPlacing()
    expect(store().mode).toBe('select')
    expect(store().placeId).toBeNull()
  })

  it('placeObject outside the plot is refused with the message', () => {
    store().startPlacing('shrub')
    expect(store().placeObject({ x: 20, z: 0 })).toBe(false)
    expect(store().notice).toBe('That spot is outside the plot.')
    expect(store().objects).toEqual([])
    expect(store().mode).toBe('place')
    expect(store().canUndo()).toBe(false)
  })

  describe('dropObject', () => {
    it('dropObject places and selects a shed', () => {
      expect(store().dropObject('shed', { x: 3.2, z: 2.1 })).toBe(true)
      expect(obj()).toMatchObject({ kind: 'item', type: 'shed', position: { x: 3, z: 2 } })
      expect(store().selectedObjectId).toBe(obj().id)
      expect(store().selectedTerraceId).toBeNull()
      expect(store().mode).toBe('select')
    })

    it('dropObject is refused while drawing, walking or confirming', () => {
      const refused = (patch: object) => {
        usePlotStore.setState({ ...initialPlotState(), ...patch })
        expect(store().dropObject('shed', { x: 3, z: 2 })).toBe(false)
      }
      refused({ mode: 'draw-plot' })
      refused({ mode: 'draw-terrace' })
      refused({ view: 'walk' })
      refused({ pendingBoundary: { removes: ['Patio'] } })
      expect(store().objects).toEqual([])
      expect(store().notice).toBeNull()
    })

    it('dropObject on a wall refuses with the wall message', () => {
      drawTerrace(patio)
      store().updateTerrace(store().terraces[0].id, { height: 0.3 })
      expect(store().dropObject('shrub', { x: -2, z: -1 })).toBe(false)
      expect(store().notice).toBe('That spot is on a retaining wall.')
      expect(store().objects).toEqual([])
    })

    it('dropObject during place mode leaves place mode with the dropped item selected', () => {
      store().startPlacing('shrub')
      expect(store().dropObject('shed', { x: 3, z: 2 })).toBe(true)
      expect(store().mode).toBe('select')
      expect(store().placeId).toBeNull()
      expect(store().selectedObjectId).toBe(obj().id)
    })

    it('undo removes a dropped item in one step', () => {
      store().dropObject('shed', { x: 3, z: 2 })
      expect(store().undo()).toBe(true)
      expect(store().objects).toEqual([])
      expect(store().selectedObjectId).toBeNull()
    })
  })

  it('placeObject does nothing outside place mode', () => {
    expect(store().placeObject({ x: 0, z: 0 })).toBe(false)
    expect(store().objects).toEqual([])
  })

  it('startPlacing is refused while drawing or walking and clears both selections', () => {
    store().startDrawing()
    store().startPlacing('shrub')
    expect(store().mode).toBe('draw-plot')
    store().cancelDrawing()
    store().enterWalk()
    store().startPlacing('shrub')
    expect(store().mode).toBe('select')
    store().leaveWalk()
    drawTerrace(patio)
    place('shrub', { x: 3, z: 3 })
    store().selectObject(obj().id)
    store().startPlacing('bench')
    expect(store().mode).toBe('place')
    expect(store().selectedTerraceId).toBeNull()
    expect(store().selectedObjectId).toBeNull()
  })

  it('moveObject refuses a wall and keeps the old position', () => {
    drawTerrace(patio)
    store().updateTerrace(store().terraces[0].id, { height: 0.3 })
    place('shrub', { x: 2, z: 2 })
    expect(store().moveObject(obj().id, { x: -2, z: -1.1 })).toBe(false)
    expect(store().notice).toBe('That spot is on a retaining wall.')
    expect(obj().position).toEqual({ x: 2, z: 2 })
    expect(store().moveObject(obj().id, { x: 3.1, z: 1.2 })).toBe(true)
    expect(obj().position).toEqual({ x: 3, z: 1 })
    expect(store().notice).toBeNull()
  })

  it('typed position is not snapped', () => {
    place('shrub', { x: 2, z: 2 })
    expect(store().moveObject(obj().id, { x: 1.23, z: 2.34 }, { snap: false })).toBe(true)
    expect(obj().position).toEqual({ x: 1.23, z: 2.34 })
    expect(store().moveObject(obj().id, { x: 1.23, z: 2.34 })).toBe(true)
    expect(obj().position).toEqual({ x: 1, z: 2.5 })
  })

  it('selecting an object clears the terrace selection and vice versa', () => {
    drawTerrace(patio)
    place('shrub', { x: 3, z: 3 })
    const tid = store().terraces[0].id
    store().selectTerrace(tid)
    store().selectObject(obj().id)
    expect(store().selectedObjectId).toBe(obj().id)
    expect(store().selectedTerraceId).toBeNull()
    store().selectTerrace(tid)
    expect(store().selectedTerraceId).toBe(tid)
    expect(store().selectedObjectId).toBeNull()
  })

  it('startPlacing grass then placeObject places a grass plant named Grass 1', () => {
    store().startPlacing('grass')
    expect(store().placeObject({ x: 1, z: 1 })).toBe(true)
    expect(obj()).toMatchObject({ kind: 'plant', form: 'grass', name: 'Grass 1', height: 0.8, spread: 0.6 })
    expect(obj().id).toMatch(/^p\d+$/)
  })

  it('placing a tree after a shrub names it Tree 1, not Plant 2', () => {
    place('shrub', { x: 1, z: 1 })
    place('tree', { x: 4, z: 3 })
    expect(store().objects.map((o) => o.name)).toEqual(['Shrub 1', 'Tree 1'])
  })

  it('updatePlant form keeps height, spread and name', () => {
    place('shrub', { x: 1, z: 1 })
    expect(store().updatePlant(obj().id, { height: 2, spread: 1.5 })).toBe(true)
    expect(store().updatePlant(obj().id, { form: 'tree' })).toBe(true)
    expect(obj()).toMatchObject({ form: 'tree', name: 'Shrub 1', height: 2, spread: 1.5 })
  })

  it('duplicate of Shed 1 is Shed 2 with the next i id', () => {
    place('shed', { x: 2, z: 2 })
    const first = obj().id
    expect(store().duplicateObject(first)).toBe(true)
    expect(obj(1)).toMatchObject({ type: 'shed', name: 'Shed 2' })
    expect(obj(1).id).toBe(`i${Number(first.slice(1)) + 1}`)
  })

  it('duplicateObject places the copy at +max(snap,0.5) and selects it', () => {
    place('shrub', { x: 1, z: 1 })
    store().updatePlant(obj().id, { height: 2 })
    expect(store().duplicateObject(obj().id)).toBe(true)
    expect(store().objects).toHaveLength(2)
    expect(obj(1)).toMatchObject({ kind: 'plant', name: 'Shrub 2', position: { x: 1.5, z: 1.5 }, height: 2 })
    expect(store().selectedObjectId).toBe(obj(1).id)
    store().setSnapStep(0.1)
    expect(store().duplicateObject(obj().id)).toBe(true)
    expect(obj(2).position).toEqual({ x: 1.5, z: 1.5 })
    store().setSnapStep(1)
    expect(store().duplicateObject(obj().id)).toBe(true)
    expect(obj(3).position).toEqual({ x: 2, z: 2 })
  })

  it('duplicateObject with no free spot shows the failure notice', () => {
    store().setRectangle(1, 1)
    place('shrub', { x: 0, z: 0 })
    expect(store().duplicateObject(obj().id)).toBe(false)
    expect(store().notice).toBe('No free spot for the copy nearby.')
    expect(store().objects).toHaveLength(1)
  })

  it('deleteObject clears the selection', () => {
    place('shrub', { x: 1, z: 1 })
    place('shrub', { x: 2, z: 2 })
    const [a, b] = store().objects
    store().selectObject(a.id)
    store().deleteObject(b.id)
    expect(store().selectedObjectId).toBe(a.id)
    store().deleteObject(a.id)
    expect(store().objects).toEqual([])
    expect(store().selectedObjectId).toBeNull()
  })

  it('edge-length edit that strands a bench is refused, naming it', () => {
    place('bench', { x: 0, z: 3 })
    expect(store().setEdgeLength(1, 2)).toBe(false)
    expect(store().notice).toBe('Edge change refused: it would leave Bench 1 outside the plot.')
    expect(store().boundary).toEqual(rectangle(10, 8))
    drawTerrace(patio)
    store().setEdgeLength(1, 2)
    expect(store().notice).toBe('Edge change refused: it would leave Patio, Bench 1 outside the plot.')
  })

  it('plot redraw asks to remove objects outside and removes them in one undo step', () => {
    place('shrub', { x: 1, z: 1 })
    place('bench', { x: -3, z: 2 })
    place('shrub', { x: 4, z: 3 })
    const before = designOf(store())
    store().startDrawing()
    for (const p of [{ x: 0, z: 0 }, { x: 4.5, z: 0 }, { x: 4.5, z: 3.5 }, { x: 0, z: 3.5 }]) store().drawClick(p)
    expect(store().finishDrawing()).toBe(true)
    expect(store().pendingBoundary!.removes).toEqual(['Bench 1'])
    expect(store().boundary).toEqual(rectangle(10, 8))
    store().selectObject(obj(1).id)
    const steps = store().history.past.length
    store().confirmBoundary()
    expect(store().objects.map((o) => o.name)).toEqual(['Shrub 1', 'Shrub 2'])
    expect(store().selectedObjectId).toBeNull()
    expect(store().history.past).toHaveLength(steps + 1)
    expect(store().undo()).toBe(true)
    expect(designOf(store())).toEqual(before)
  })

  it('confirming a boundary keeps a selected object that stays inside', () => {
    place('shrub', { x: 1, z: 1 })
    place('bench', { x: -3, z: 2 })
    store().selectObject(obj().id)
    store().setRectangle(4, 4)
    expect(store().pendingBoundary!.removes).toEqual(['Bench 1'])
    store().confirmBoundary()
    expect(store().selectedObjectId).toBe(obj().id)
  })

  it('terrace edit flags a bench in the way', () => {
    benchThenRaise()
    expect(store().terraces[0].height).toBe(0.3)
    expect(store().notice).toBe('Now in the way of a wall or steps: Bench 1.')
    expect(inTheWay()).toEqual([obj().id])
    // Still in the way but not newly: the notice clears as usual.
    store().updateTerrace(store().terraces[0].id, { height: 0.4 })
    expect(store().notice).toBeNull()
  })

  it('names every newly flagged object in design order', () => {
    drawTerrace(patio)
    place('shrub', { x: -4, z: -1 })
    place('bench', { x: -2.5, z: -1 })
    store().updateTerrace(store().terraces[0].id, { height: 0.3 })
    expect(store().notice).toBe('Now in the way of a wall or steps: Shrub 1, Bench 1.')
  })

  it('flagged bench accepts a no-worse edit and refuses a new conflict', () => {
    store().setSnapStep(0.1)
    benchThenRaise()
    const id = obj().id
    expect(store().updateItem(id, { width: 2 })).toBe(true)
    expect(store().moveObject(id, { x: -2, z: -1 })).toBe(true)
    expect(store().setItemRotation(id, 5)).toBe(true)
    expect(store().setItemRotation(id, 0)).toBe(true)
    place('shrub', { x: -4.2, z: -0.8 })
    expect(store().moveObject(id, { x: -3.8, z: -1 })).toBe(false)
    expect(store().notice).toBe('That spot is on a plant.')
    expect(obj().position).toEqual({ x: -2, z: -1 })
    expect(store().moveObject(id, { x: 2, z: 2 })).toBe(true)
    expect(inTheWay()).toEqual([])
    // Once valid it must stay valid.
    expect(store().moveObject(id, { x: -2, z: -1 })).toBe(false)
    expect(store().notice).toBe('That spot is on a retaining wall.')
  })

  it('undoing the terrace edit clears the flag', () => {
    benchThenRaise()
    expect(store().undo()).toBe(true)
    expect(store().terraces[0].height).toBe(-0.15)
    expect(inTheWay()).toEqual([])
    expect(store().notice).toBeNull()
  })

  it('limits are enforced: plant height 0.04 and bench width 3.1 refused', () => {
    place('shrub', { x: 1, z: 1 })
    place('bench', { x: -2, z: 2 })
    const [p, b] = store().objects
    expect(store().updatePlant(p.id, { height: 0.04 })).toBe(false)
    expect(store().updatePlant(p.id, { spread: 20.5 })).toBe(false)
    expect(store().updatePlant(p.id, { height: NaN })).toBe(false)
    expect(store().updateItem(b.id, { width: 3.1 })).toBe(false)
    expect(store().updateItem(b.id, { width: 0.7 })).toBe(false)
    expect(store().objects).toEqual([p, b])
    expect(store().updatePlant(p.id, { height: 0.05, spread: 20 })).toBe(true)
    expect(store().updateItem(b.id, { width: 3 })).toBe(true)
    expect(store().updatePlant(b.id, { height: 2 })).toBe(false)
    expect(store().updateItem(p.id, { width: 2 })).toBe(false)
  })

  it('updateItem refuses depth and height on a bench', () => {
    place('bench', { x: -2, z: 2 })
    const b = obj()
    const steps = store().history.past.length
    expect(store().updateItem(b.id, { depth: 0.8 })).toBe(false)
    expect(store().updateItem(b.id, { height: 1 })).toBe(false)
    expect(store().updateItem(b.id, { width: 2, depth: 0.8 })).toBe(false)
    expect(store().updateItem(b.id, { depth: 0.6 })).toBe(false)
    expect(obj()).toEqual(b)
    expect(store().history.past).toHaveLength(steps)
    expect(store().updateItem(b.id, { width: 2 })).toBe(true)
    expect(obj()).toMatchObject({ width: 2, depth: 0.6, height: 0.85 })
  })

  it('updateItem refuses a width that overlaps the next item', () => {
    place('bench', { x: -2, z: 2 })
    place('bench', { x: 0, z: 2 })
    const b = obj()
    store().setNotice(null)
    expect(store().updateItem(b.id, { width: 3 })).toBe(false)
    expect(store().notice).toBe('That spot overlaps a bench.')
    expect(obj()).toEqual(b)
    expect(obj()).toMatchObject({ width: 1.5 })
  })

  it('a spot on a bench is refused naming the bench', () => {
    place('bench', { x: -2, z: 2 })
    expect(place('shrub', { x: -2, z: 2 })).toBe(false)
    expect(store().notice).toBe('That spot overlaps a bench.')
    place('bench', { x: 2, z: 2 })
    expect(store().moveObject(obj(1).id, { x: -1.5, z: 2 })).toBe(false)
    expect(store().notice).toBe('That spot overlaps a bench.')
  })

  it('typed rotation is kept unsnapped', () => {
    place('bench', { x: 0, z: 0 })
    expect(store().setItemRotation(obj().id, 37)).toBe(true)
    expect(obj()).toMatchObject({ rotation: 37 })
  })

  it('undo is allowed while placing and returns to select mode', () => {
    store().startPlacing('shrub')
    store().placeObject({ x: 1, z: 1 })
    expect(store().canUndo()).toBe(true)
    expect(store().undo()).toBe(true)
    expect(store().objects).toEqual([])
    expect(store().mode).toBe('select')
    expect(store().placeId).toBeNull()
  })

  it('undo clears an object selection whose object is gone', () => {
    place('shrub', { x: 1, z: 1 })
    store().selectObject(obj().id)
    store().updatePlant(obj().id, { height: 2 })
    store().undo()
    expect(store().selectedObjectId).toBe(obj().id)
    store().undo()
    expect(store().selectedObjectId).toBeNull()
  })

  it('startPlacing is refused while a boundary change awaits confirmation', () => {
    usePlotStore.setState({ pendingBoundary: { boundary: rectangle(6, 6), removes: ['Patio'], replaces: false } })
    store().startPlacing('shrub')
    expect(store().mode).toBe('select')
    expect(store().placeId).toBeNull()
  })

  it('enterWalk while placing stops placing and walks', () => {
    store().startPlacing('shrub')
    expect(store().enterWalk()).toBe(true)
    expect(store().view).toBe('walk')
    expect(store().mode).toBe('select')
    expect(store().placeId).toBeNull()
  })

  it('selectObject with an unknown id clears the selection', () => {
    place('shrub', { x: 1, z: 1 })
    store().selectObject(obj().id)
    expect(store().selectedObjectId).toBe(obj().id)
    store().selectObject('nope')
    expect(store().selectedObjectId).toBeNull()
  })

  it('duplicating while placing returns to select mode with the copy selected', () => {
    place('shrub', { x: 1, z: 1 })
    store().startPlacing('bench')
    expect(store().duplicateObject(obj().id)).toBe(true)
    expect(store().mode).toBe('select')
    expect(store().placeId).toBeNull()
    expect(store().selectedObjectId).toBe(obj(1).id)
  })

  it('renameObject groups typing into one undo step', () => {
    place('shrub', { x: 1, z: 1 })
    const steps = store().history.past.length
    store().renameObject(obj().id, 'R')
    store().renameObject(obj().id, 'Rose')
    expect(obj().name).toBe('Rose')
    expect(store().history.past).toHaveLength(steps + 1)
    store().undo()
    expect(obj().name).toBe('Shrub 1')
  })

  describe('object edits are undoable', () => {
    const cases: [string, () => void][] = [
      ['placeObject', () => place('shrub', { x: 2, z: 2 })],
      ['moveObject', () => store().moveObject(obj().id, { x: 3, z: 3 })],
      ['setItemRotation', () => store().setItemRotation(obj(1).id, 90)],
      ['updatePlant', () => store().updatePlant(obj().id, { spread: 1.2 })],
      ['updateItem', () => store().updateItem(obj(1).id, { width: 2 })],
      ['duplicateObject', () => store().duplicateObject(obj().id)],
      ['deleteObject', () => store().deleteObject(obj(1).id)]
    ]
    it.each(cases)('%s', (_name, action) => {
      place('shrub', { x: 1, z: 1 })
      place('bench', { x: -2, z: 2 })
      const before = designOf(store())
      const steps = store().history.past.length
      action()
      const after = designOf(store())
      expect(after).not.toEqual(before)
      expect(store().history.past).toHaveLength(steps + 1)
      expect(store().undo()).toBe(true)
      expect(designOf(store())).toEqual(before)
      expect(store().redo()).toBe(true)
      expect(designOf(store())).toEqual(after)
    })
  })
})

describe('loadDesign', () => {
  const loaded = () => {
    const boundary = rectangle(30, 20)
    return {
      ...designOf(initialPlotState()),
      boundary,
      house: (() => {
        const h = defaultHouse(boundary)
        return { ...h, openings: h.openings.map((o) => (o.id === 'win-1' ? { ...o, id: 'w800' } : o)) }
      })(),
      terraces: [
        { id: 't700', name: 'Terrace 7', outline: [{ x: 8, z: 4 }, { x: 10, z: 4 }, { x: 10, z: 6 }, { x: 8, z: 6 }], height: 0.3, surface: 'lawn' as const, flights: [{ id: 'f700', edgeIndex: 0, offset: 0.2, width: 1 }] }
      ],
      objects: [
        { id: 'p900', name: 'Shrub 9', kind: 'plant' as const, form: 'shrub' as const, position: { x: 1, z: 1 }, height: 1, spread: 1 },
        { id: 'i700', name: 'Bench 5', kind: 'item' as const, type: 'bench' as const, position: { x: 5, z: 1 }, rotation: 0, width: 1.5, depth: 0.6, height: 0.85 }
      ]
    }
  }

  it('replaces the design, clears history, selections and transient state', () => {
    store().startPlacing('shrub')
    store().placeObject({ x: 0, z: 0 })
    store().selectObject(store().objects[0].id)
    store().setNotice('hello')
    expect(store().canUndo()).toBe(true)
    const d = loaded()
    store().loadDesign(d)
    const s = store()
    expect(designOf(s)).toEqual(d)
    expect(s.history.past).toHaveLength(0)
    expect(s.history.future).toHaveLength(0)
    expect(s.selectedObjectId).toBeNull()
    expect(s.selectedTerraceId).toBeNull()
    expect(s.mode).toBe('select')
    expect(s.placeId).toBeNull()
    expect(s.draft).toBeNull()
    expect(s.notice).toBeNull()
    expect(s.pendingBoundary).toBeNull()
    expect(s.canUndo()).toBe(false)
  })

  it('moves the id counters past the loaded ids', () => {
    store().loadDesign(loaded())
    store().startPlacing('shrub')
    store().placeObject({ x: -5, z: 0 })
    store().startPlacing('bench')
    store().placeObject({ x: -5, z: 3 })
    const ids = store().objects.map((o) => o.id)
    expect(new Set(ids).size).toBe(4)
    expect(ids).toContain('p901')
    expect(ids).toContain('i701')
  })

  it('seeds the terrace, flight and window counters too', () => {
    store().loadDesign(loaded())
    expect(drawTerrace([{ x: -8, z: 0 }, { x: -5, z: 0 }, { x: -5, z: 3 }, { x: -8, z: 3 }])).toBe(true)
    expect(store().terraces.map((t) => t.id)).toContain('t701')
    store().addFlight('t700', 1)
    expect(store().terraces.find((t) => t.id === 't700')!.flights.map((f) => f.id)).toContain('f701')
    expect(store().addOpening('window')).toBe(true)
    expect(store().house.openings.map((o) => o.id)).toContain('w1')
  })
})

describe('edits at stress load', () => {
  it('moves an object and edits a terrace without freezing', () => {
    store().loadDesign(stressDesign())
    expect(drawTerrace([{ x: -19, z: 10 }, { x: -12, z: 10 }, { x: -12, z: 14 }, { x: -19, z: 14 }])).toBe(true)
    const id = store().terraces[0].id
    const plant = store().objects.find((o) => o.kind === 'plant')!
    const time = (fn: () => void): number => {
      const t0 = performance.now()
      fn()
      return performance.now() - t0
    }
    const move = time(() => expect(store().moveObject(plant.id, { x: plant.position.x, z: plant.position.z }, { snap: false })).toBe(true))
    const terrace = time(() => store().updateTerrace(id, { height: 0.6 }))
    console.log(`stress store edits: moveObject ${move.toFixed(1)} ms, updateTerrace ${terrace.toFixed(1)} ms`)
    expect(move).toBeLessThan(100)
    expect(terrace).toBeLessThan(100)
  })
})
