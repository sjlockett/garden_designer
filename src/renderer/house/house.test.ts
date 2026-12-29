import { describe, expect, it } from 'vitest'
import { rectangle } from '../plot/geometry'
import type { House, Opening } from '../terrain/types'
import { defaultHouse, defaultOpenings, fitHouseToEdge, houseForNewBoundary, houseWall, newOpening, openingsError, slideOpening } from './house'

const door = (offset: number, width = 0.9): Opening => ({ id: 'door', kind: 'door', offset, width, height: 2.1, sill: 0 })
const win = (id: string, offset: number): Opening => ({ id, kind: 'window', offset, width: 1.2, height: 1.2, sill: 0.9 })
const houseWith = (width: number, openings: Opening[]): House => ({
  edgeIndex: 0,
  offset: 0,
  width,
  depth: 8,
  height: 5.5,
  openings
})

describe('defaultHouse', () => {
  it('fills the first edge with a centred door and two windows', () => {
    const h = defaultHouse(rectangle(10, 8))
    expect(h).toMatchObject({ edgeIndex: 0, offset: 0, width: 10, depth: 8, height: 5.5 })
    const byId = Object.fromEntries(h.openings.map((o) => [o.id, o]))
    expect(byId['door'].offset).toBeCloseTo(4.55)
    expect(byId['win-1'].offset).toBeCloseTo(1.675)
    expect(byId['win-2'].offset).toBeCloseTo(7.125)
    expect(byId['door']).toMatchObject({ kind: 'door', width: 0.9, height: 2.1, sill: 0 })
    expect(byId['win-1']).toMatchObject({ kind: 'window', width: 1.2, height: 1.2, sill: 0.9 })
  })
})

// Edge 0 is only 0.5 m; edge 1 (0.5,0) → (4,3) is the longest at about 4.61 m.
const shortFirst = [
  { x: 0, z: 0 },
  { x: 0.5, z: 0 },
  { x: 4, z: 3 },
  { x: 0, z: 3 }
]

describe('defaultHouse on the longest edge', () => {
  it('puts the house on the longest edge, not a short first one', () => {
    const h = defaultHouse(shortFirst)
    expect(h.edgeIndex).toBe(1)
    expect(h.width).toBeCloseTo(Math.hypot(3.5, 3))
    expect(openingsError(h)).toBeNull()
  })
  it('keeps the lowest index when edges tie', () => {
    expect(defaultHouse(rectangle(10, 8)).edgeIndex).toBe(0)
  })
})

describe('defaultOpenings', () => {
  it('narrows the door to a wall shorter than a door, at offset 0', () => {
    const openings = defaultOpenings(0.5)
    expect(openings).toHaveLength(1)
    expect(openings[0]).toMatchObject({ id: 'door', offset: 0, width: 0.5 })
    expect(openingsError(houseWith(0.5, openings))).toBeNull()
  })

  it('omits windows when the halves are too narrow', () => {
    expect(defaultOpenings(2.5).map((o) => o.id)).toEqual(['door'])
    expect(defaultOpenings(3.3).map((o) => o.id)).toEqual(['door', 'win-1', 'win-2'])
  })
})

describe('houseWall', () => {
  it('finds the left end as seen from the garden', () => {
    const w = houseWall(rectangle(10, 8), defaultHouse(rectangle(10, 8)))
    expect(w.left).toEqual({ x: -5, z: -4 })
    expect(w.right).toEqual({ x: 5, z: -4 })
    expect(w.outward).toEqual({ x: 0, z: -1 })
    expect(w.along).toEqual({ x: 1, z: 0 })
  })
  it('is winding independent', () => {
    const cw = rectangle(10, 8).reverse()
    // reversed edge 0 runs (-5,4) -> (5,4)... pick the edge on z = -4
    const idx = cw.findIndex((p, i) => p.z === -4 && cw[(i + 1) % 4].z === -4)
    const w = houseWall(cw, { ...defaultHouse(cw), edgeIndex: idx })
    expect(w.left).toEqual({ x: -5, z: -4 })
    expect(w.along).toEqual({ x: 1, z: 0 })
  })
  it('applies offset and width from the left end', () => {
    const w = houseWall(rectangle(10, 8), { ...houseWith(4, []), offset: 2 })
    expect(w.left.x).toBeCloseTo(-3)
    expect(w.right.x).toBeCloseTo(1)
  })
})

describe('openingsError', () => {
  it('reports overlap, no-door and off-wall', () => {
    expect(openingsError(houseWith(10, [door(4), win('win-1', 4.5)]))).toBe('overlap')
    expect(openingsError(houseWith(10, [win('win-1', 1)]))).toBe('no-door')
    expect(openingsError(houseWith(10, [door(-0.1)]))).toBe('off-wall')
    expect(openingsError(houseWith(10, [door(9.5)]))).toBe('off-wall')
  })
  it('accepts touching openings and a valid default house', () => {
    expect(openingsError(houseWith(10, [door(4), win('win-1', 4.9)]))).toBeNull()
    expect(openingsError(defaultHouse(rectangle(10, 8)))).toBeNull()
  })
  it('takes any number of doors', () => {
    expect(openingsError(houseWith(10, [door(5), { ...door(1), id: 'd1' }]))).toBeNull()
  })
  it('lets a window sit above a door', () => {
    expect(openingsError(houseWith(10, [door(4), { ...win('w1', 4), sill: 2.1 }]))).toBeNull()
    expect(openingsError(houseWith(10, [door(4), { ...win('w1', 4), sill: 2 }]))).toBe('overlap')
  })
})

describe('newOpening', () => {
  it('fills the ground floor, then the one above, then gives up', () => {
    let house = houseWith(4, [door(0)])
    const sills: number[] = []
    for (let o = newOpening(house, 'window', 'a'); o !== null; o = newOpening(house, 'window', `w${sills.length}`)) {
      sills.push(o.sill)
      house = { ...house, openings: [...house.openings, o] }
    }
    expect(sills).toEqual([0.9, 0.9, 3.5, 3.5, 3.5])
    expect(openingsError(house)).toBeNull()
    expect(newOpening(house, 'door', 'd')).toBeNull()
  })
})

describe('slideOpening', () => {
  const house = houseWith(10, [door(4)])
  it('snaps, stays on the wall and keeps doors on the ground', () => {
    const w = win('w1', 1)
    expect(slideOpening(house, w, 2.04, 3.17, 0.1)).toMatchObject({ offset: expect.closeTo(2), sill: expect.closeTo(3.2) })
    expect(slideOpening(house, w, 2.04, 3.17, 0)).toMatchObject({ offset: 2.04, sill: 3.17 })
    expect(slideOpening(house, w, 50, 50, 0.1)).toMatchObject({ offset: expect.closeTo(8.8), sill: expect.closeTo(4.3) })
    expect(slideOpening(house, door(4), -3, 2, 0.1)).toMatchObject({ offset: 0, sill: 0 })
  })
})

describe('fitHouseToEdge', () => {
  it('packs the default openings leftwards from the right end when the wall shrinks', () => {
    const fitted = fitHouseToEdge(defaultHouse(rectangle(10, 8)), 6)
    expect(fitted).not.toBeNull()
    expect(openingsError(fitted!)).toBeNull()
    const byId = Object.fromEntries(fitted!.openings.map((o) => [o.id, o]))
    expect(byId['win-2'].offset).toBeCloseTo(4.8)
    expect(byId['door'].offset).toBeCloseTo(3.9)
    expect(byId['win-1'].offset).toBeCloseTo(1.675)
    expect(fitted!.openings.map((o) => o.id)).toEqual(['door', 'win-1', 'win-2'])
  })
  it('moves an upstairs window only as far as the wall needs, whatever is below it', () => {
    const fitted = fitHouseToEdge(houseWith(10, [door(5), { ...win('w1', 5), sill: 3 }]), 6)!
    expect(fitted.openings.map((o) => o.offset)).toEqual([5, 4.8])
  })
  it('returns null when the openings are wider in total than the wall', () => {
    // Door 0.9 + two windows 1.2 = 3.3 m.
    expect(fitHouseToEdge(defaultHouse(rectangle(10, 8)), 3.2)).toBeNull()
    expect(fitHouseToEdge(defaultHouse(rectangle(10, 8)), 3.3)).not.toBeNull()
  })
  it('leaves openings that already fit where they are', () => {
    const fitted = fitHouseToEdge(houseWith(10, [door(1), win('win-1', 3)]), 6)
    expect(fitted?.openings.map((o) => o.offset)).toEqual([1, 3])
  })
  it('slides an opening left to stay on the wall', () => {
    const fitted = fitHouseToEdge(houseWith(10, [door(8)]), 6)
    expect(fitted?.width).toBe(6)
    expect(fitted?.openings[0].offset).toBeCloseTo(5.1)
  })
  it('clamps the offset', () => {
    const fitted = fitHouseToEdge({ ...houseWith(4, [door(1)]), offset: 5 }, 6)
    expect(fitted?.offset).toBe(2)
  })
})

describe('houseForNewBoundary', () => {
  it('moves the house to the longest edge of the new boundary', () => {
    const h = houseForNewBoundary(shortFirst, defaultHouse(rectangle(10, 8)))
    expect(h.edgeIndex).toBe(1)
    expect(h.width).toBeCloseTo(Math.hypot(3.5, 3))
    expect(openingsError(h)).toBeNull()
  })

  it('keeps depth, height and fitting openings', () => {
    const prev = { ...houseWith(10, [door(1)]), depth: 6, height: 4 }
    const h = houseForNewBoundary(rectangle(12, 8), prev)
    expect(h).toMatchObject({ edgeIndex: 0, offset: 0, width: 12, depth: 6, height: 4 })
    expect(h.openings).toEqual(prev.openings)
  })
  it('resets to default openings when the old ones do not fit', () => {
    const prev = { ...houseWith(10, [door(8)]), depth: 6, height: 4 }
    const h = houseForNewBoundary(rectangle(6, 4), prev)
    expect(h.width).toBe(6)
    expect(h.depth).toBe(6)
    expect(h.openings).toEqual(defaultOpenings(6))
  })
})
