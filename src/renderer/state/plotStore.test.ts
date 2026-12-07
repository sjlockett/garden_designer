import { beforeEach, describe, expect, it } from 'vitest'
import { edgeLengths, polygonArea, rectangle } from '../plot/geometry'
import { initialPlotState, usePlotStore } from './plotStore'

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
