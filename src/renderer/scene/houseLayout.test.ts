import { describe, expect, it } from 'vitest'
import { defaultHouse, houseWall } from '../house/house'
import { rectangle } from '../plot/geometry'
import { openingPanelCentres } from './houseLayout'

describe('openingPanelCentres', () => {
  for (const [name, boundary] of [
    ['counter-clockwise', rectangle(10, 8)],
    ['clockwise', [...rectangle(10, 8)].reverse()]
  ] as const) {
    it(`puts every panel on the garden side of the wall (${name})`, () => {
      const house = defaultHouse(boundary)
      const { left, outward } = houseWall(boundary, house)
      const panels = openingPanelCentres(boundary, house)
      expect(panels).toHaveLength(house.openings.length)
      for (const p of panels) {
        const side = (p.centre.x - left.x) * outward.x + (p.centre.z - left.z) * outward.z
        expect(side).toBeLessThan(0)
      }
    })
  }

  it('puts the door bottom at Y = 0 whatever its sill', () => {
    const house = defaultHouse(rectangle(10, 8))
    house.openings = house.openings.map((o) => (o.kind === 'door' ? { ...o, sill: 0.3 } : o))
    const door = openingPanelCentres(rectangle(10, 8), house).find((p) => p.kind === 'door')!
    expect(door.centre.y).toBeCloseTo(2.1 / 2, 9)
  })
})
