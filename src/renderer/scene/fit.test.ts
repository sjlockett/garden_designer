import { describe, expect, it } from 'vitest'
import { rectangle } from '../plot/geometry'
import { fitTopView, MAX_ZOOM, MIN_ZOOM } from './fit'

describe('fitTopView', () => {
  it('centres on the plot', () => {
    const shifted = rectangle(10, 8).map((p) => ({ x: p.x + 3, z: p.z - 2 }))
    const { centre } = fitTopView(shifted, 1000, 800)
    expect(centre.x).toBeCloseTo(3, 9)
    expect(centre.z).toBeCloseTo(-2, 9)
  })

  it('fits the limiting dimension with a 15% margin on each side', () => {
    // 10 m wide in 1000 px with 1.3x the plot visible → 1000 / 13 px per metre
    expect(fitTopView(rectangle(10, 8), 1000, 800).zoom).toBeCloseTo(1000 / 13, 6)
  })

  it('fits a long thin plot by its length', () => {
    expect(fitTopView(rectangle(60, 5), 1000, 800).zoom).toBeCloseTo(1000 / 78, 6)
  })

  it('fits a deep plot by its depth', () => {
    expect(fitTopView(rectangle(5, 60), 1000, 800).zoom).toBeCloseTo(800 / 78, 6)
  })

  it('clamps very small plots to the maximum zoom', () => {
    expect(fitTopView(rectangle(0.1, 0.1), 1000, 800).zoom).toBe(MAX_ZOOM)
  })

  it('clamps huge plots to the minimum zoom', () => {
    expect(fitTopView(rectangle(5000, 5000), 1000, 800).zoom).toBe(MIN_ZOOM)
  })

  it('survives a zero-size viewport', () => {
    expect(fitTopView(rectangle(10, 8), 0, 0).zoom).toBe(MIN_ZOOM)
  })
})
