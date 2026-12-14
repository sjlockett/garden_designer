import { useEffect, useMemo, useRef, useState } from 'react'
import { DoubleSide, Plane, RingGeometry, Vector3, type Mesh, type Ray } from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import type { Point } from '../plot/geometry'
import { benchAlong } from '../objects/bench'
import { edgesFor } from '../objects/derived'
import { conflicts, footprintsOf, noWorse } from '../objects/placement'
import type { Bench } from '../objects/types'
import { designOf, usePlotStore } from '../state/plotStore'
import { DRAG_THRESHOLD_PX, ringHeight, ringRotation } from './objectDrag'
import { rayFromPointer, startPointerSession, type Controls, type ObjectOverride } from './objectInteraction'
import { useEdges, useTerrain } from './useDesign'

const RING_COLOUR = '#f28c28'
const RING_ACTIVE = '#d9480f'
/** The ring sits this far beyond the bench's half length. */
const RING_GAP = 0.3
/** Ring band width and knob radius as a fraction of camera distance (perspective) or visible width (orthographic). */
const WIDTH_FACTOR = 0.012
const MIN_WIDTH = 0.06

/** A flat band of width `width` centred on `radius`, in the XY plane (rotated flat by the mesh). */
function ringGeometry(radius: number, width: number): RingGeometry {
  return new RingGeometry(Math.max(0.01, radius - width / 2), radius + width / 2, 72)
}

/**
 * A flat ring around the selected bench. Drag it to turn the bench in 15° steps (preview via `onPreview`);
 * release sets the rotation (one undo step), or the store refuses and says why. Escape or a lost pointer cancels.
 */
export function RotateRing({ override, onPreview }: {
  /** The current object drag/rotate preview, so the ring follows a bench being dragged. */
  override: ObjectOverride | null
  onPreview: (o: ObjectOverride | null) => void
}) {
  const bench = usePlotStore((s) => {
    const o = s.objects.find((x) => x.id === s.selectedObjectId)
    return o !== undefined && o.kind === 'bench' ? o : null
  })
  if (bench === null) return null
  return <Ring key={bench.id} bench={bench} override={override?.id === bench.id ? override : null} onPreview={onPreview} />
}

function Ring({ bench, override, onPreview }: {
  bench: Bench
  override: ObjectOverride | null
  onPreview: (o: ObjectOverride | null) => void
}) {
  const terrain = useTerrain()
  const edges = useEdges()
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const size = useThree((s) => s.size)
  const ringRef = useRef<Mesh>(null)
  const knobRef = useRef<Mesh>(null)
  const [width, setWidth] = useState(MIN_WIDTH)
  const world = useRef(new Vector3())
  const cancelRef = useRef<(() => void) | null>(null)

  const centre: Point = override?.position ?? bench.position
  const rotation = override?.rotation ?? bench.rotation
  const radius = bench.length / 2 + RING_GAP
  // At the preview position during a drag, so the ring follows the bench across terrace levels.
  const y = useMemo(
    () => ringHeight(terrain, edges, bench, override === null ? null : { position: centre, rotation }),
    [terrain, edges, bench, override === null, centre.x, centre.z, rotation]
  )
  const along = benchAlong({ ...bench, rotation })

  const geometry = useMemo(() => ringGeometry(radius, width), [radius, width])
  useEffect(() => () => geometry.dispose(), [geometry])

  // End any rotate in progress if the ring goes away (selection change, mode change, unmount) or the view changes
  // (a new view brings new camera controls).
  const view = usePlotStore((s) => s.view)
  useEffect(() => () => cancelRef.current?.(), [view])

  // Keep the band and knob a usable size at any zoom, like the terrace handles. The band is rebuilt only when
  // its width changes by more than 10%.
  useFrame(({ camera }) => {
    const ring = ringRef.current
    if (!ring) return
    let w: number
    if ('isOrthographicCamera' in camera) w = WIDTH_FACTOR * (size.width / (camera as { zoom: number }).zoom)
    else w = WIDTH_FACTOR * camera.position.distanceTo(ring.getWorldPosition(world.current))
    w = Math.max(MIN_WIDTH, w)
    if (Math.abs(w - width) / width > 0.1) setWidth(w)
    knobRef.current?.scale.setScalar(w)
  })

  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.button !== 0 || cancelRef.current !== null) return
    const plane = new Plane(new Vector3(0, 1, 0), -y)
    const onPlane = (ray: Ray): Point | null => {
      const p = ray.intersectPlane(plane, new Vector3())
      return p ? { x: p.x, z: p.z } : null
    }
    const press = onPlane(e.ray)
    if (press === null) return
    const s = usePlotStore.getState()
    const design = designOf(s)
    const edges = edgesFor(design)
    const footprints = footprintsOf(design, edges)
    const before = conflicts(design, edges, bench, bench.id, footprints)
    let current = bench.rotation
    let shown = false

    // Null when the session ended at once (no capture), so the ref never holds a dead session.
    cancelRef.current = startPointerSession(gl.domElement, () => get().controls as Controls, e, {
      move(ev, movedPx) {
        if (movedPx < DRAG_THRESHOLD_PX) return
        const p = onPlane(rayFromPointer(gl.domElement, get().camera, ev))
        if (p === null) return
        const next = ringRotation(bench.position, press, p, bench.rotation)
        if (shown && next === current) return
        current = next
        shown = true
        const valid = noWorse(before, conflicts(design, edges, { ...bench, rotation: current }, bench.id, footprints))
        onPreview({ id: bench.id, position: bench.position, rotation: current, valid })
      },
      end(how, movedPx) {
        cancelRef.current = null
        onPreview(null)
        if (how === 'up' && movedPx >= DRAG_THRESHOLD_PX && current !== bench.rotation) {
          // The store re-checks and, if the bench can't turn there, refuses with the conflict notice.
          usePlotStore.getState().setBenchRotation(bench.id, current)
        }
      }
    })
  }

  const active = override?.rotation !== undefined
  return (
    <group position={[centre.x, y, centre.z]}>
      <mesh
        ref={ringRef}
        geometry={geometry}
        rotation-x={-Math.PI / 2}
        renderOrder={10}
        onPointerDown={down}
        // A click on the ring must not fall through to the ground and deselect the bench.
        onClick={(e) => e.stopPropagation()}
      >
        <meshBasicMaterial color={active ? RING_ACTIVE : RING_COLOUR} side={DoubleSide} depthTest={false} transparent opacity={0.9} />
      </mesh>
      {/* Marks the bench's length direction, so the turn is easy to read. */}
      <mesh ref={knobRef} position={[along.x * radius, 0, along.z * radius]} renderOrder={11} raycast={() => {}}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshBasicMaterial color={active ? RING_ACTIVE : RING_COLOUR} depthTest={false} />
      </mesh>
    </group>
  )
}
