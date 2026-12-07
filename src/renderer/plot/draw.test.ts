import { describe, expect, it } from 'vitest'
import { addPoint, removeLastPoint, startDraw, tryClose, type DrawState } from './draw'
import type { Point } from './geometry'

const p = (x: number, z: number): Point => ({ x, z })

function clickAll(points: Point[]): DrawState {
  return points.reduce((s, pt) => addPoint(s, pt).state, startDraw())
}

describe('draw reducer', () => {
  it('starts empty', () => {
    expect(startDraw().points).toEqual([])
  })

  it('appends clicked points', () => {
    expect(clickAll([p(0, 0), p(4, 0)]).points).toEqual([p(0, 0), p(4, 0)])
  })

  it('ignores a click on the last point', () => {
    expect(clickAll([p(0, 0), p(4, 0), p(4, 0)]).points).toHaveLength(2)
  })

  it('closes when clicking near the first point with 3+ points', () => {
    const s = clickAll([p(0, 0), p(4, 0), p(4, 3)])
    const { closed } = addPoint(s, p(0.1, 0.1))
    expect(closed).toEqual([p(0, 0), p(4, 0), p(4, 3)])
  })

  it('refuses to close (and does not add a point) near the first point with only 2 points', () => {
    const s = clickAll([p(0, 0), p(4, 0)])
    const result = addPoint(s, p(0.1, 0))
    expect(result.closed).toBeNull()
    expect(result.error).toBe('too-few-points')
    expect(result.state.points).toHaveLength(2)
  })

  it('refuses to close a self-intersecting outline and says why', () => {
    const s = clickAll([p(0, 0), p(4, 4), p(4, 0), p(0, 4)])
    const result = addPoint(s, p(0, 0))
    expect(result.closed).toBeNull()
    expect(result.error).toBe('invalid-shape')
    expect(result.state.points).toHaveLength(4)
  })

  it('reports no error for an ordinary click or a successful close', () => {
    expect(addPoint(startDraw(), p(1, 1)).error).toBeNull()
    expect(addPoint(clickAll([p(0, 0), p(4, 0), p(4, 3)]), p(0, 0)).error).toBeNull()
  })

  it('removes the last point', () => {
    expect(removeLastPoint(clickAll([p(0, 0), p(4, 0)])).points).toEqual([p(0, 0)])
    expect(removeLastPoint(startDraw()).points).toEqual([])
  })

  it('tryClose returns the polygon only when valid', () => {
    expect(tryClose(clickAll([p(0, 0), p(4, 0)]))).toBeNull()
    expect(tryClose(clickAll([p(0, 0), p(4, 0), p(4, 3)]))).toEqual([p(0, 0), p(4, 0), p(4, 3)])
  })
})
