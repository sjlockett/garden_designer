import { useMemo, useState } from 'react'
import { Vector4 } from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { snapToTarget, type Project } from '../measure/snap'
import { tapeLength, tapeText, type TapePoint } from '../measure/tape'
import { snapTargets } from '../measure/targets'
import { usePlotStore } from '../state/plotStore'
import { heightAt } from '../terrain/height'
import { SceneLabel, type V3 } from './Dimensions'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { hitSurface } from './pickSurface'
import { useDesign, useEdges } from './useDesign'

const TAPE_COLOUR = '#c92a2a'
const LIFT = 0.04

const clip = new Vector4()

/** An end of the tape as a dot of a steady size on screen; hollow while it hasn't caught anything. */
function End({ at, caught }: { at: TapePoint; caught: boolean }) {
  return (
    <SceneLabel at={[at.x, at.y + LIFT, at.z]}>
      <div className={caught ? 'tape-end caught' : 'tape-end'} data-testid="tape-end" />
    </SceneLabel>
  )
}

/** Measure mode: click two points to see the distance between them. The ends catch corners and edges near the pointer. */
export function MeasureTool() {
  const design = useDesign()
  const edges = useEdges()
  const targets = useMemo(() => snapTargets(design, edges), [design, edges])
  const tape = usePlotStore((s) => s.tape)
  const get = useThree((s) => s.get)
  const [cursor, setCursor] = useState<{ at: TapePoint; caught: boolean } | null>(null)

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>): { at: TapePoint; caught: boolean } => {
    const { camera, size, scene } = get()
    // Pixels from the middle of the view, for the pointer and the targets alike.
    const project: Project = (p) => {
      clip.set(p.x, p.y, p.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
      return { x: (clip.x * size.width) / 2, y: (clip.y * size.height) / 2, w: clip.w }
    }
    const caught = snapToTarget(targets, project, { x: (e.pointer.x * size.width) / 2, y: (e.pointer.y * size.height) / 2 })
    if (caught !== null) return { at: caught, caught: true }
    const hit = hitSurface(scene, e.ray)
    const { x, z } = hit ?? e.point
    return { at: { x, y: hit?.y ?? heightAt(design, { x, z }), z }, caught: false }
  }

  const [first, second] = tape
  const end = second ?? cursor?.at
  const lifted = (p: TapePoint): V3 => [p.x, p.y + LIFT, p.z]

  return (
    <group>
      {/* An invisible catcher for pointer moves and clicks, as in place mode. */}
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.02}
        onPointerMove={(e) => setCursor(pick(e))}
        onPointerOut={() => setCursor(null)}
        onClick={(e) => {
          if (e.delta > DRAG_THRESHOLD_PX) return
          e.stopPropagation()
          usePlotStore.getState().measureClick(pick(e).at)
        }}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {tape.map((p, i) => (
        <End key={i} at={p} caught />
      ))}
      {cursor !== null && <End at={cursor.at} caught={cursor.caught} />}
      {first !== undefined && end !== undefined && tapeLength(first, end) > 0 && (
        <>
          <Line points={[lifted(first), lifted(end)]} color={TAPE_COLOUR} lineWidth={3} depthTest={false} renderOrder={1} />
          <SceneLabel at={[(first.x + end.x) / 2, (first.y + end.y) / 2 + LIFT, (first.z + end.z) / 2]}>
            <div className="length-label tape" data-testid="tape-label">
              {tapeText(first, end)}
            </div>
          </SceneLabel>
        </>
      )}
    </group>
  )
}
