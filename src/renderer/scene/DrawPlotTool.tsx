import { useEffect, useState } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { isNearFirst } from '../plot/draw'
import { snapPoint, type Point } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import { formatLength } from '../units/units'

/** Pointer travel (px) above which a press is a camera drag, not a click. */
const DRAG_THRESHOLD = 4
const Y = 0.03

export function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
}

/** Click on the ground to place outline points while in draw-plot mode. */
export function DrawPlotTool() {
  const draft = usePlotStore((s) => s.draft)
  const snapStep = usePlotStore((s) => s.snapStep)
  const drawClick = usePlotStore((s) => s.drawClick)
  const [cursor, setCursor] = useState<Point | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      const s = usePlotStore.getState()
      if (e.key === 'Enter') s.finishDrawing()
      else if (e.key === 'Backspace') s.drawUndoPoint()
      else if (e.key === 'Escape') s.cancelDrawing()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!draft) return null

  const toGround = (e: ThreeEvent<PointerEvent | MouseEvent>): Point => snapPoint({ x: e.point.x, z: e.point.z }, snapStep)

  const points = draft.points
  const last = points.at(-1)
  const closing = cursor !== null && isNearFirst(draft, cursor)
  const rubberEnd = closing ? points[0] : cursor

  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.02}
        onPointerMove={(e) => setCursor(toGround(e))}
        onPointerOut={() => setCursor(null)}
        onClick={(e) => {
          if (e.delta > DRAG_THRESHOLD) return
          e.stopPropagation()
          drawClick({ x: e.point.x, z: e.point.z })
        }}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {points.length >= 2 && <Line points={points.map((p) => [p.x, Y, p.z])} color="#e8590c" lineWidth={3} />}

      {last && rubberEnd && (
        <>
          <Line points={[[last.x, Y, last.z], [rubberEnd.x, Y, rubberEnd.z]]} color="#e8590c" lineWidth={2} dashed dashSize={0.2} gapSize={0.12} />
          <Html position={[(last.x + rubberEnd.x) / 2, 0.3, (last.z + rubberEnd.z) / 2]} center className="length-label">
            {formatLength(Math.hypot(rubberEnd.x - last.x, rubberEnd.z - last.z))}
          </Html>
        </>
      )}

      {points.map((p, i) => (
        <mesh key={i} position={[p.x, Y, p.z]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[i === 0 && closing ? 0.22 : 0.12, 24]} />
          <meshBasicMaterial color={i === 0 && closing ? '#2f9e44' : '#e8590c'} />
        </mesh>
      ))}

      {cursor && !closing && (
        <mesh position={[cursor.x, Y, cursor.z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.1, 0.16, 24]} />
          <meshBasicMaterial color="#1f2a1f" />
        </mesh>
      )}
    </group>
  )
}
