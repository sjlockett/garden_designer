import { useEffect, useState } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { isNearFirst } from '../plot/draw'
import { snapPoint, type Point } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import { formatLength } from '../units/units'
import { isTypingTarget } from '../app/keys'
import { heightAt } from '../terrain/height'
import { SceneLabel } from './Dimensions'
import { pickSurface } from './pickSurface'
import { useTerrain } from './useDesign'

/** Pointer travel (px) above which a press is a camera drag, not a click. */
const DRAG_THRESHOLD = 4
/** Height of markers and lines above the ground surface. */
const LIFT = 0.03
const PLOT_COLOUR = '#e8590c'
const TERRACE_COLOUR = '#1971c2'
const AREA_COLOUR = '#7048e8'
const LINE_COLOUR = '#c2255c'
const POND_COLOUR = '#0b5394'

/** Click on the ground to place outline points while drawing the plot, a terrace, an area, a pond or a line. */
export function DrawOutlineTool() {
  const mode = usePlotStore((s) => s.mode)
  const design = useTerrain()
  const scene = useThree((s) => s.scene)
  const colour = mode === 'draw-terrace' ? TERRACE_COLOUR : mode === 'draw-area' ? AREA_COLOUR : mode === 'draw-line' ? LINE_COLOUR : mode === 'draw-pond' ? POND_COLOUR : PLOT_COLOUR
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

  /** The point under the pointer on the visible (sloped) terrain, falling back to the flat hit plane. */
  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>): Point => pickSurface(scene, e.ray, { x: e.point.x, z: e.point.z })
  const toGround = (e: ThreeEvent<PointerEvent | MouseEvent>): Point => snapPoint(pick(e), snapStep)
  const y = (p: Point): number => heightAt(design, p) + LIFT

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
          drawClick(pick(e))
        }}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {points.length >= 2 && <Line points={points.map((p) => [p.x, y(p), p.z])} color={colour} lineWidth={3} />}

      {last && rubberEnd && (last.x !== rubberEnd.x || last.z !== rubberEnd.z) && (
        <>
          <Line points={[[last.x, y(last), last.z], [rubberEnd.x, y(rubberEnd), rubberEnd.z]]} color={colour} lineWidth={2} dashed dashSize={0.2} gapSize={0.12} />
          <SceneLabel at={[(last.x + rubberEnd.x) / 2, y(rubberEnd) + 0.3, (last.z + rubberEnd.z) / 2]}>
            <div className="length-label">
              {formatLength(Math.hypot(rubberEnd.x - last.x, rubberEnd.z - last.z))}
            </div>
          </SceneLabel>
        </>
      )}

      {points.map((p, i) => (
        <mesh key={i} position={[p.x, y(p), p.z]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[i === 0 && closing ? 0.22 : 0.12, 24]} />
          <meshBasicMaterial color={i === 0 && closing ? '#2f9e44' : colour} />
        </mesh>
      ))}

      {cursor && !closing && (
        <mesh position={[cursor.x, y(cursor), cursor.z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.1, 0.16, 24]} />
          <meshBasicMaterial color="#1f2a1f" />
        </mesh>
      )}
    </group>
  )
}
