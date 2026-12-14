import { useCallback, useEffect, useRef, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { snapPoint, type Point } from '../plot/geometry'
import { conflictMessage, conflicts, footprintsOf, noWorse, overlappedItemType, type Conflict } from '../objects/placement'
import { edgesFor } from '../objects/derived'
import { designOf, usePlotStore } from '../state/plotStore'
import { DRAG_THRESHOLD_PX, dragOutcome } from './objectDrag'
import {
  objectsInteractive,
  rayFromPointer,
  startPointerSession,
  type Controls,
  type ObjectOverride,
  type ObjectPointerDown
} from './objectInteraction'
import { pickSurface } from './pickSurface'

/**
 * Press-and-drag on a plant or item (select mode). The press selects; moving 4 px or more previews the object
 * at the snapped ground point under the pointer (returned as `override` for the meshes to draw); release moves it
 * (one undo step) or, if the spot is taken, puts it back and says why. Escape, a lost pointer or unmount cancels.
 */
export function useObjectDrag(): { onObjectPointerDown: ObjectPointerDown; override: ObjectOverride | null } {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const [override, setOverride] = useState<ObjectOverride | null>(null)
  const cancelRef = useRef<(() => void) | null>(null)

  // Never leave a drag running (camera locked, undo refused) when the scene goes away, select mode ends or the
  // view changes (a new view brings new camera controls).
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const view = usePlotStore((s) => s.view)
  useEffect(() => () => cancelRef.current?.(), [interactive, view])

  const onObjectPointerDown = useCallback<ObjectPointerDown>(
    (id, e) => {
      const s = usePlotStore.getState()
      if (!objectsInteractive(s.mode, s.view) || e.button !== 0 || cancelRef.current !== null) return
      const o = s.objects.find((x) => x.id === id)
      if (!o) return
      e.stopPropagation()
      s.selectObject(id)

      const design = designOf(s)
      const edges = edgesFor(design)
      const footprints = footprintsOf(design, edges)
      const before = conflicts(design, edges, o, id, footprints)
      const scene = get().scene
      // Keep the grab offset, so the object doesn't jump its centre to the pointer.
      const grab = pickSurface(scene, e.ray, { x: e.point.x, z: e.point.z })
      const offset = { x: o.position.x - grab.x, z: o.position.z - grab.z }
      let ground: Point = grab
      let current: Point = o.position
      let found: Conflict[] = []
      let valid = true
      let shown = false

      // Null when the session ended at once (no capture), so the ref never holds a dead session.
      cancelRef.current = startPointerSession(gl.domElement, () => get().controls as Controls, e, {
        move(ev, movedPx) {
          if (movedPx < DRAG_THRESHOLD_PX) return
          ground = pickSurface(scene, rayFromPointer(gl.domElement, get().camera, ev), ground)
          const next = snapPoint({ x: ground.x + offset.x, z: ground.z + offset.z }, usePlotStore.getState().snapStep)
          // Only re-check and redraw when the snapped spot changes.
          if (shown && next.x === current.x && next.z === current.z) return
          current = next
          const after = conflicts(design, edges, { ...o, position: current }, id, footprints)
          found = after.filter((c) => !before.includes(c))
          valid = noWorse(before, after)
          shown = true
          setOverride({ id, position: current, valid })
        },
        end(how, movedPx) {
          cancelRef.current = null
          if (how === 'up') {
            const outcome = dragOutcome(o.position, current, valid, movedPx)
            if (outcome === 'commit') usePlotStore.getState().moveObject(id, current, { snap: false })
            else if (outcome === 'revert' && found.length > 0) {
              const type = found[0] === 'item' ? overlappedItemType(design, { ...o, position: current }, id) : undefined
              usePlotStore.getState().setNotice(conflictMessage(found[0], type))
            }
          }
          setOverride(null)
        }
      })
    },
    [gl, get]
  )

  return { onObjectPointerDown, override }
}
