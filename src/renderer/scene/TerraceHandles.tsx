import { useEffect, useRef, useState } from 'react'
import { Plane, Vector3 } from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import type { Mesh } from 'three'
import { snapPoint, type Point } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import type { TerraceError } from '../terrain/terraces'

const HANDLE_COLOUR = '#f28c28'
const HANDLE_ACTIVE = '#d9480f'
const MIN_RADIUS = 0.12
/** Handle radius as a fraction of camera distance (perspective) or visible width (orthographic). */
const RADIUS_FACTOR = 0.015

const REFUSALS: Record<TerraceError, string> = {
  'outside-plot': 'The terrace must be inside the plot.',
  overlaps: 'The terrace overlaps another terrace.',
  'invalid-shape': 'That shape is not valid.'
}

/** R3F gives events a target with pointer-capture methods (its typings only say EventTarget). */
const capture = (e: ThreeEvent<PointerEvent>) => e.target as unknown as Pick<Element, 'setPointerCapture' | 'releasePointerCapture'>

type Drag = { index: number; outline: Point[] }

function Handle({ position, active, onDown, onMove, onUp, onCancel }: {
  position: [number, number, number]
  active: boolean
  onDown: (e: ThreeEvent<PointerEvent>) => void
  onMove: (e: ThreeEvent<PointerEvent>) => void
  onUp: (e: ThreeEvent<PointerEvent>) => void
  onCancel: () => void
}) {
  const ref = useRef<Mesh>(null)
  const size = useThree((s) => s.size)
  const world = useRef(new Vector3())

  // A unit sphere scaled each frame so handles stay a usable size at any zoom.
  useFrame(({ camera }) => {
    const mesh = ref.current
    if (!mesh) return
    let r: number
    if ('isOrthographicCamera' in camera) r = RADIUS_FACTOR * (size.width / (camera as { zoom: number }).zoom)
    else r = RADIUS_FACTOR * camera.position.distanceTo(mesh.getWorldPosition(world.current))
    mesh.scale.setScalar(Math.max(MIN_RADIUS, r))
  })

  return (
    <mesh
      ref={ref}
      position={position}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onLostPointerCapture={onCancel}
      // A click on a handle must not fall through to the ground and deselect the terrace.
      onClick={(e) => e.stopPropagation()}
    >
      <sphereGeometry args={[1, 16, 12]} />
      <meshBasicMaterial color={active ? HANDLE_ACTIVE : HANDLE_COLOUR} depthTest={false} />
    </mesh>
  )
}

/** Corner handles on the selected terrace; drag one to reshape it. */
export function TerraceHandles() {
  const terrace = usePlotStore((s) => s.terraces.find((t) => t.id === s.selectedTerraceId) ?? null)
  const snapStep = usePlotStore((s) => s.snapStep)
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const hit = useRef(new Vector3())

  const begin = (d: Drag | null): void => {
    dragRef.current = d
    setDrag(d)
    if (controls) controls.enabled = d === null
    // Undo is refused while a corner is being dragged.
    usePlotStore.getState().setDragging(d !== null)
  }

  // Never leave the camera locked or undo refused: end a drag in progress on unmount or when the selection changes
  // mid-drag. Only when this component's own drag is live, so an object drag that just took the selection keeps its
  // locked camera and dragging flag.
  const terraceId = terrace?.id
  useEffect(() => {
    return () => {
      if (dragRef.current === null) return
      dragRef.current = null
      if (controls) controls.enabled = true
      usePlotStore.getState().setDragging(false)
    }
  }, [controls, terraceId])

  useEffect(() => {
    if (!drag) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      begin(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drag === null])

  if (!terrace) return null
  const outline = drag?.outline ?? terrace.outline
  const y = terrace.height + 0.05

  /** The pointer ray against the terrace's own flat plane, snapped. Null when the ray misses it. */
  const pointerOnTerrace = (e: ThreeEvent<PointerEvent>): Point | null => {
    const p = e.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -terrace.height), hit.current)
    return p ? snapPoint({ x: p.x, z: p.z }, snapStep) : null
  }

  const down = (index: number) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    ;capture(e).setPointerCapture(e.pointerId)
    begin({ index, outline: terrace.outline })
  }

  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = dragRef.current
    if (!d) return
    e.stopPropagation()
    const p = pointerOnTerrace(e)
    if (!p) return
    const next = { index: d.index, outline: d.outline.map((q, i) => (i === d.index ? p : q)) }
    dragRef.current = next
    setDrag(next)
  }

  const up = (e: ThreeEvent<PointerEvent>) => {
    const d = dragRef.current
    if (!d) return
    e.stopPropagation()
    // End the drag before releasing capture, so the lost-capture event that follows is a no-op.
    begin(null)
    ;capture(e).releasePointerCapture(e.pointerId)
    const error = usePlotStore.getState().setTerraceOutline(terrace.id, d.outline)
    if (error) usePlotStore.getState().setNotice(REFUSALS[error])
  }

  /** The pointer was cancelled or lost its capture mid-drag: end the drag without committing (as Escape does). */
  const cancel = () => {
    if (dragRef.current) begin(null)
  }

  return (
    <group>
      {drag && <Line points={[...outline, outline[0]].map((p): [number, number, number] => [p.x, y, p.z])} color={HANDLE_ACTIVE} lineWidth={2} dashed dashSize={0.2} gapSize={0.12} />}
      {outline.map((p, i) => (
        <Handle
          key={i}
          position={[p.x, y, p.z]}
          active={drag?.index === i}
          onDown={down(i)}
          onMove={move}
          onUp={up}
          onCancel={cancel}
        />
      ))}
    </group>
  )
}
