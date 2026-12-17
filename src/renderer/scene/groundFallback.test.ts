import { Ray, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { groundFallback } from './groundFallback'

describe('groundFallback', () => {
  it('returns where a downward ray meets y = 0', () => {
    const ray = new Ray(new Vector3(1, 10, 2), new Vector3(1, -1, 0).normalize())
    const p = groundFallback(ray)
    expect(p?.x).toBeCloseTo(11)
    expect(p?.z).toBeCloseTo(2)
  })
  it('returns null for a ray pointing up or level (sky)', () => {
    expect(groundFallback(new Ray(new Vector3(0, 10, 0), new Vector3(0, 1, 1).normalize()))).toBeNull()
    expect(groundFallback(new Ray(new Vector3(0, 10, 0), new Vector3(1, 0, 0)))).toBeNull()
  })
  it('returns null when y = 0 is behind the camera', () => {
    expect(groundFallback(new Ray(new Vector3(0, -5, 0), new Vector3(0, -1, 1).normalize()))).toBeNull()
  })
})
