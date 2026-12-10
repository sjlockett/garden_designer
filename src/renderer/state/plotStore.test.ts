import { beforeEach, describe, expect, it } from 'vitest'
import { edgeLengths, polygonArea, rectangle } from '../plot/geometry'
import { terracesOutside } from '../terrain/terraces'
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
    expect(Object.keys(designOf(store())).sort()).toEqual(['boundary', 'existing', 'groundType', 'house', 'objects', 'terraces'])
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

    it('addWindow fills the first free gap and refuses when the wall is full', () => {
      store().removeOpening('win-1')
      expect(store().addWindow()).toBe(true)
      const added = store().house.openings.find((o) => o.id.startsWith('w') && !o.id.startsWith('win'))!
      expect(added).toMatchObject({ kind: 'window', offset: 0, width: 1.2, height: 1.2, sill: 0.9 })
      expect(store().addWindow()).toBe(true)
      expect(store().house.openings.length).toBeGreaterThan(3)
    })

    it('addWindow returns false on a full wall', () => {
      store().setHouse({ edgeIndex: 1 })
      while (store().addWindow());
      expect(store().addWindow()).toBe(false)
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
    usePlotStore.setState({ pendingBoundary: { boundary: rectangle(6, 6), removes: ['Patio'] } })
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
