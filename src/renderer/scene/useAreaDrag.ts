import { useCallback, useEffect, useRef, useState } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { movedOutline } from '../areas/areas'
import { areaBase, areaEdgeHeight } from '../areas/heights'
import { moveAreaBy } from '../areas/rules'
import { edgesFor } from '../objects/derived'
import { snapPoint, type Point } from '../plot/geometry'
import { designOf, usePlotStore } from '../state/plotStore'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { objectsInteractive, rayFromPointer, startPointerSession, type Controls } from './objectInteraction'
import { pointOnSurface } from './pickSurface'

/** Where a dragged area would go: its outline as drawn points, red while it can't go there. */
export type AreaGhost = { points: [number, number, number][]; valid: boolean }

const GHOST_LIFT = 0.05

/**
 * Press-and-drag on the selected area (select mode) to move it, snapped to the grid by its first corner. The area
 * stays put and an outline shows where it would go; release moves it, with a bed's plants, in one undo step.
 * Escape, a lost pointer or unmount cancels.
 */
export function useAreaDrag(): { onAreaPointerDown: (id: string, e: ThreeEvent<PointerEvent>) => void; ghost: AreaGhost | null } {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const [ghost, setGhost] = useState<AreaGhost | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const view = usePlotStore((s) => s.view)
  useEffect(() => () => cancelRef.current?.(), [interactive, view])

  const onAreaPointerDown = useCallback(
    (id: string, e: ThreeEvent<PointerEvent>) => {
      const s = usePlotStore.getState()
      if (!objectsInteractive(s.mode, s.view) || e.button !== 0 || cancelRef.current !== null) return
      const area = s.areas.find((a) => a.id === id)
      // Only the selected area moves, so pressing on any other still turns the view.
      if (area === undefined || s.selectedAreaId !== id) return
      e.stopPropagation()

      const design = designOf(s)
      const edges = edgesFor(design)
      const base = areaBase(design, edges, area.outline)
      const surface = (p: Point): number => areaEdgeHeight(base, area, p)
      const corner = area.outline[0]
      const pressed = { x: e.point.x, z: e.point.z }
      const grab = pointOnSurface(e.ray, surface, pressed) ?? pressed
      let last = grab
      let delta: Point = { x: 0, z: 0 }

      cancelRef.current = startPointerSession(gl.domElement, () => get().controls as Controls, e, {
        move(ev, movedPx) {
          if (movedPx < DRAG_THRESHOLD_PX) return
          last = pointOnSurface(rayFromPointer(gl.domElement, get().camera, ev), surface, last) ?? last
          const to = snapPoint({ x: corner.x + last.x - grab.x, z: corner.z + last.z - grab.z }, usePlotStore.getState().snapStep)
          const next = { x: to.x - corner.x, z: to.z - corner.z }
          // Only re-check and redraw when the snapped spot changes.
          if (next.x === delta.x && next.z === delta.z) return
          delta = next
          const outline = movedOutline(area.outline, delta)
          const moved = areaBase(design, edges, outline)
          setGhost({
            points: [...outline, outline[0]].map((p) => [p.x, areaEdgeHeight(moved, area, p) + GHOST_LIFT, p.z]),
            valid: moveAreaBy(design, edges, area, delta).ok
          })
        },
        end(how) {
          cancelRef.current = null
          setGhost(null)
          if (how === 'up' && (delta.x !== 0 || delta.z !== 0)) usePlotStore.getState().moveArea(id, delta)
        }
      })
    },
    [gl, get]
  )

  return { onAreaPointerDown, ghost }
}
