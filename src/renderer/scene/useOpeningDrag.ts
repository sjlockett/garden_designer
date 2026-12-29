import { useCallback, useEffect, useRef, useState } from 'react'
import { Plane, Vector3, type Ray } from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { houseWall, openingsError, slideOpening } from '../house/house'
import type { Point } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import type { House, Opening } from '../terrain/types'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { objectsInteractive, rayFromPointer, startPointerSession, type Controls } from './objectInteraction'

/** Doors and windows go in steps this fine, or finer with a finer grid: half a metre is too coarse on a wall. */
const WALL_STEP = 0.1

/** Where a ray meets the wall, in metres along it from its left end and up from zero; null when it runs along it or away. */
export function wallPoint(boundary: Point[], house: House, ray: Ray): { along: number; up: number } | null {
  const { left, along, outward } = houseWall(boundary, house)
  const plane = new Plane().setFromNormalAndCoplanarPoint(new Vector3(outward.x, 0, outward.z), new Vector3(left.x, 0, left.z))
  const hit = ray.intersectPlane(plane, new Vector3())
  return hit && { along: (hit.x - left.x) * along.x + (hit.z - left.z) * along.z, up: hit.y }
}

export type MovedOpening = { opening: Opening; valid: boolean }

/** Press-and-drag to move a door or window over the wall, like dragging an object: release commits it or puts it back. */
export function useOpeningDrag(): { onOpeningPointerDown: (id: string, e: ThreeEvent<PointerEvent>) => void; moved: MovedOpening | null } {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const [moved, setMoved] = useState<MovedOpening | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const view = usePlotStore((s) => s.view)
  useEffect(() => () => cancelRef.current?.(), [interactive, view])

  const onOpeningPointerDown = useCallback(
    (id: string, e: ThreeEvent<PointerEvent>) => {
      const s = usePlotStore.getState()
      if (!objectsInteractive(s.mode, s.view) || e.button !== 0 || cancelRef.current !== null) return
      const { house, boundary, snapStep } = s
      const o = house.openings.find((x) => x.id === id)
      const grab = wallPoint(boundary, house, e.ray)
      const { outward } = houseWall(boundary, house)
      // Only from the garden side: the back of the house doesn't stop a click by itself.
      if (o === undefined || grab === null || e.ray.direction.x * outward.x + e.ray.direction.z * outward.z <= 0) return
      e.stopPropagation()
      s.selectOpening(id)

      let current = o
      let valid = true
      cancelRef.current = startPointerSession(gl.domElement, () => get().controls as Controls, e, {
        move(ev, movedPx) {
          if (movedPx < DRAG_THRESHOLD_PX) return
          const at = wallPoint(boundary, house, rayFromPointer(gl.domElement, get().camera, ev))
          if (at === null) return
          const next = slideOpening(house, o, o.offset + at.along - grab.along, o.sill + at.up - grab.up, Math.min(snapStep, WALL_STEP))
          if (next.offset === current.offset && next.sill === current.sill) return
          current = next
          valid = openingsError({ ...house, openings: house.openings.map((x) => (x.id === id ? next : x)) }) === null
          setMoved({ opening: next, valid })
        },
        end(how, movedPx) {
          cancelRef.current = null
          // The store refuses a spot that is taken, and says why.
          if (how === 'up' && movedPx >= DRAG_THRESHOLD_PX && (current.offset !== o.offset || current.sill !== o.sill)) {
            usePlotStore.getState().updateOpening(id, { offset: current.offset, sill: current.sill })
          }
          setMoved(null)
        }
      })
    },
    [gl, get]
  )
  return { onOpeningPointerDown, moved }
}
