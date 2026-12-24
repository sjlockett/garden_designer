import { memo, useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { Line as DrawnLine } from '@react-three/drei'
import { movedOutline } from '../areas/areas'
import { lineSegments } from '../lines/path'
import { lineConflicts } from '../lines/rules'
import { linePieces } from '../lines/sections'
import type { Line } from '../lines/types'
import { edgesFor, linesInTheWayFor } from '../objects/derived'
import type { Point } from '../plot/geometry'
import { designOf, usePlotStore } from '../state/plotStore'
import type { DerivedEdges } from '../terrain/edges'
import { heightAt } from '../terrain/height'
import type { Ground } from '../terrain/types'
import { useDisposed } from './AreasMesh'
import { lineGeometry, type LineLayout } from './lineMesh'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { FLAGGED_COLOUR, INVALID_COLOUR, objectsInteractive, SELECTED_COLOUR } from './objectInteraction'
import { useEdges, useGround } from './useDesign'
import { useShapeDrag, type ShapeFor } from './useShapeDrag'

const GHOST_COLOUR = '#f28c28'
const GHOST_LIFT = 0.05

function colours(line: Line): { body: string; trim: string } {
  if (line.type === 'wall') return { body: '#a8593f', trim: '#b9b2a6' }
  if (line.type === 'hedge') return { body: '#3f7a35', trim: '#3f7a35' }
  return line.style === 'panel' ? { body: '#b58657', trim: '#8a6440' } : { body: '#ece7db', trim: '#ddd6c6' }
}

const LineMesh = memo(function LineMesh({ line, ground, edges, selected, flagged }: {
  line: Line
  ground: Ground
  edges: DerivedEdges
  selected: boolean
  flagged: boolean
}) {
  const layout = useMemo(
    (): LineLayout[] => lineSegments(ground.boundary, line).map((segment) => ({ segment, pieces: linePieces(ground, edges, line, segment) })),
    [ground, edges, line]
  )
  // The ground changes with every area edit, but seldom under this line: only a real change draws it again.
  const key = JSON.stringify([layout, { ...line, name: '' }])
  const { body, trim } = useMemo(() => lineGeometry(line, layout), [key])
  useDisposed(body)
  useDisposed(trim)
  const tint = selected ? SELECTED_COLOUR : flagged ? FLAGGED_COLOUR : null
  const colour = colours(line)
  const data = { lineId: line.id }
  return (
    <group>
      <mesh geometry={body} castShadow receiveShadow userData={data}>
        <meshStandardMaterial color={tint ?? colour.body} vertexColors />
      </mesh>
      {trim && (
        <mesh geometry={trim} castShadow receiveShadow userData={data}>
          {/* Posts and coping win where they touch the body's faces. */}
          <meshStandardMaterial color={tint ?? colour.trim} vertexColors polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
        </mesh>
      )}
    </group>
  )
})

/** Dragging a line: only the selected one moves. The pointer moves at the height it was grabbed. */
const lineDrag: ShapeFor = (s, id, pressed) => {
  const line = s.lines.find((l) => l.id === id)
  if (line === undefined || s.selectedLineId !== id) return null
  const design = designOf(s)
  const edges = edgesFor(design)
  const held = pressed.y - heightAt(design, pressed)
  return {
    corner: line.points[0],
    surface: (p: Point) => heightAt(design, p) + held,
    ghostAt(delta) {
      const points = movedOutline(line.points, delta)
      return {
        points: (line.closed ? [...points, points[0]] : points).map((p) => [p.x, heightAt(design, p) + GHOST_LIFT, p.z]),
        valid: lineConflicts(design, edges, { ...line, points }).length === 0
      }
    },
    commit: (delta) => usePlotStore.getState().moveLine(id, delta)
  }
}

/** Every fence, garden wall and hedge: click to select, then drag to move. */
export function LinesMesh() {
  const ground = useGround()
  const edges = useEdges()
  const lines = usePlotStore((s) => s.lines)
  const selectedId = usePlotStore((s) => (s.view === 'walk' ? null : s.selectedLineId))
  const { onShapePointerDown, ghost } = useShapeDrag(lineDrag)
  const flagged = useMemo(() => linesInTheWayFor({ ...ground, lines }), [ground, lines])

  const lineIdOf = (e: ThreeEvent<MouseEvent>): string | undefined => (e.object.userData as { lineId?: string }).lineId
  const onClick = (e: ThreeEvent<MouseEvent>): void => {
    const s = usePlotStore.getState()
    const id = lineIdOf(e)
    if (id === undefined || e.delta > DRAG_THRESHOLD_PX || !objectsInteractive(s.mode, s.view)) return
    e.stopPropagation()
    s.selectLine(id)
  }

  return (
    <group>
      <group
        onClick={onClick}
        onPointerDown={(e) => {
          const id = lineIdOf(e)
          if (id !== undefined) onShapePointerDown(id, e)
        }}
      >
        {lines.map((l) => (
          <LineMesh key={l.id} line={l} ground={ground} edges={edges} selected={l.id === selectedId} flagged={flagged.has(l.id)} />
        ))}
      </group>
      {ghost && <DrawnLine points={ghost.points} color={ghost.valid ? GHOST_COLOUR : INVALID_COLOUR} lineWidth={3} dashed dashSize={0.2} gapSize={0.12} />}
    </group>
  )
}
