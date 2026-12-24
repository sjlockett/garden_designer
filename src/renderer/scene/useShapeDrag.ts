import { useCallback, useEffect, useRef, useState } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { snapPoint, type Point } from '../plot/geometry'
import { usePlotStore, type PlotStore } from '../state/plotStore'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { objectsInteractive, rayFromPointer, startPointerSession, type Controls } from './objectInteraction'
import { pointOnSurface } from './pickSurface'

/** Where a dragged shape would go, as drawn points; red while it can't go there. */
export type ShapeGhost = { points: [number, number, number][]; valid: boolean }

/** A drawn area or line as the drag sees it, fixed when the press starts. */
export type DragShape = {
  /** The corner that is snapped to the grid. */
  corner: Point
  /** The height the pointer moves over. */
  surface(p: Point): number
  ghostAt(delta: Point): ShapeGhost
  commit(delta: Point): void
}

/** The shape to drag for a press on `id`, or null to leave the press to the camera. */
export type ShapeFor = (s: PlotStore, id: string, pressed: Point & { y: number }) => DragShape | null

/**
 * Press-and-drag on the selected area or line (select mode) to move it, snapped to the grid by its first corner. It
 * stays put and an outline shows where it would go; release moves it in one undo step. Escape, a lost pointer or
 * unmount cancels. `shapeFor` must be stable.
 */
export function useShapeDrag(shapeFor: ShapeFor): { onShapePointerDown: (id: string, e: ThreeEvent<PointerEvent>) => void; ghost: ShapeGhost | null } {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const [ghost, setGhost] = useState<ShapeGhost | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const view = usePlotStore((s) => s.view)
  useEffect(() => () => cancelRef.current?.(), [interactive, view])

  const onShapePointerDown = useCallback(
    (id: string, e: ThreeEvent<PointerEvent>) => {
      const s = usePlotStore.getState()
      if (!objectsInteractive(s.mode, s.view) || e.button !== 0 || cancelRef.current !== null) return
      const shape = shapeFor(s, id, e.point)
      if (shape === null) return
      e.stopPropagation()

      const { corner, surface } = shape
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
          setGhost(shape.ghostAt(delta))
        },
        end(how) {
          cancelRef.current = null
          setGhost(null)
          if (how === 'up' && (delta.x !== 0 || delta.z !== 0)) shape.commit(delta)
        }
      })
    },
    [gl, get, shapeFor]
  )

  return { onShapePointerDown, ghost }
}
