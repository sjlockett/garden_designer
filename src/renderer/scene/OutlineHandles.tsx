import { useEffect, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import type { Mesh } from 'three'
import { snapPoint, type Point } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import { EdgeLabel, type V3 } from './Dimensions'
import { pointOnSurface } from './pickSurface'

const HANDLE_COLOUR = '#f28c28'
const HANDLE_ACTIVE = '#d9480f'
const MIN_RADIUS = 0.12
/** Handle radius as a fraction of camera distance (perspective) or visible width (orthographic). */
const RADIUS_FACTOR = 0.015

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
      // A click on a handle must not fall through to the ground and deselect the shape.
      onClick={(e) => e.stopPropagation()}
    >
      <sphereGeometry args={[1, 16, 12]} />
      <meshBasicMaterial color={active ? HANDLE_ACTIVE : HANDLE_COLOUR} depthTest={false} />
    </mesh>
  )
}

/** Handles float this far above the outline. */
const LIFT = 0.05

/** Corner handles on a drawn outline or line; drag one to reshape it. Each edge shows its length. */
export function OutlineHandles({ id, outline: committed, closed = true, heightAt, onCommit }: {
  id: string
  outline: Point[]
  /** False for an open line, whose ends don't join. */
  closed?: boolean
  /** The height of the outline's surface at p, also outside the outline. */
  heightAt: (p: Point) => number
  /** A corner was released: apply the new outline, or refuse it with a notice (the handles then spring back). */
  onCommit: (outline: Point[]) => void
}) {
  const snapStep = usePlotStore((s) => s.snapStep)
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)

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
  useEffect(() => {
    return () => {
      if (dragRef.current === null) return
      dragRef.current = null
      if (controls) controls.enabled = true
      usePlotStore.getState().setDragging(false)
    }
  }, [controls, id])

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

  const outline = drag?.outline ?? committed

  /** The pointer ray against the outline's own surface, snapped. Null when the ray misses it. */
  const pointerOnSurface = (e: ThreeEvent<PointerEvent>): Point | null => {
    const d = dragRef.current
    const p = pointOnSurface(e.ray, heightAt, d === null ? committed[0] : d.outline[d.index])
    return p && snapPoint(p, snapStep)
  }

  const down = (index: number) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    ;capture(e).setPointerCapture(e.pointerId)
    begin({ index, outline: committed })
  }

  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = dragRef.current
    if (!d) return
    e.stopPropagation()
    const p = pointerOnSurface(e)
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
    // Pressing a corner without moving it changes nothing.
    if (d.outline !== committed) onCommit(d.outline)
  }

  /** The pointer was cancelled or lost its capture mid-drag: end the drag without committing (as Escape does). */
  const cancel = () => {
    if (dragRef.current) begin(null)
  }

  return (
    <group>
      {drag && <Line points={(closed ? [...outline, outline[0]] : outline).map((p): [number, number, number] => [p.x, heightAt(p) + LIFT, p.z])} color={HANDLE_ACTIVE} lineWidth={2} dashed dashSize={0.2} gapSize={0.12} />}
      {(closed ? outline : outline.slice(1)).map((_, i) => {
        const [a, b] = [outline[i], outline[(i + 1) % outline.length]].map((p): V3 => [p.x, heightAt(p) + LIFT, p.z])
        return <EdgeLabel key={i} a={a} b={b} />
      })}
      {outline.map((p, i) => (
        <Handle
          key={i}
          position={[p.x, heightAt(p) + LIFT, p.z]}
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
