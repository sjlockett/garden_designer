import { houseWall } from '../house/house'
import type { Point } from '../plot/geometry'
import type { House, Opening } from '../terrain/types'

export const PANEL_PROUD = 0.02
export const FRAME_PROUD = 0.015

export type PanelPlacement = { id: string; kind: Opening['kind']; centre: { x: number; y: number; z: number } }

/** World-space centres of opening panels, 2 cm proud of the garden-facing wall face. */
export function openingPanelCentres(boundary: Point[], house: House): PanelPlacement[] {
  const { left, along, outward } = houseWall(boundary, house)
  return house.openings.map((o) => {
    const d = o.offset + o.width / 2
    const proud = -PANEL_PROUD / 2
    return {
      id: o.id,
      kind: o.kind,
      centre: {
        x: left.x + along.x * d + outward.x * proud,
        // The door always starts at Y = 0 regardless of its sill.
        y: (o.kind === 'door' ? 0 : o.sill) + o.height / 2,
        z: left.z + along.z * d + outward.z * proud
      }
    }
  })
}
