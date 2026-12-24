import { memo, useMemo } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import { movedOutline } from '../areas/areas'
import { edgesFor } from '../objects/derived'
import { pondConflicts } from '../ponds/rules'
import { pondShape, type PondShape } from '../ponds/shape'
import type { PondEdging } from '../ponds/types'
import { designOf, usePlotStore } from '../state/plotStore'
import { useDisposed } from './AreasMesh'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { FLAGGED_COLOUR, INVALID_COLOUR, objectsInteractive } from './objectInteraction'
import { TERRAIN_SURFACE } from './pickSurface'
import { basinGeometry, edgingGeometry, EDGING_LIFT } from './pondMesh'
import { flatGeometry } from './terrainMesh'
import { useEdges, useTerrain } from './useDesign'
import { useShapeDrag, type ShapeFor } from './useShapeDrag'

const EDGING_COLOURS: Record<PondEdging, string> = { stone: '#bdb6a8', decking: '#b98a5a', liner: '#2b2f2d' }
const SELECTED_COLOUR = '#f28c28'
const OUTLINE_LIFT = 0.02
const GHOST_LIFT = 0.06

const PondMesh = memo(function PondMesh({ shape }: { shape: PondShape }) {
  const { pond, flagged, rings, water, groundAt } = shape
  const surface = useMemo(
    () => flatGeometry(pond.outline, [], flagged ? (p) => groundAt(p) + EDGING_LIFT : () => water),
    [pond.outline, flagged, groundAt, water]
  )
  const edging = useMemo(() => (flagged ? null : edgingGeometry(shape)), [shape, flagged])
  const basin = useMemo(() => (flagged ? null : basinGeometry(shape)), [shape, flagged])
  const floor = useMemo(() => {
    const { poly, y } = rings[rings.length - 1]
    return flagged ? null : flatGeometry(poly, [], () => y)
  }, [rings, flagged])
  useDisposed(surface)
  useDisposed(edging)
  useDisposed(basin)
  useDisposed(floor)

  const data = { pondId: pond.id }
  const top = { ...TERRAIN_SURFACE, ...data }
  if (flagged) {
    // It can't be dug here, so it lies flat in the warning colour until it is moved.
    return (
      <mesh geometry={surface} userData={top}>
        <meshStandardMaterial color={FLAGGED_COLOUR} />
      </mesh>
    )
  }
  return (
    <group>
      {/* The water is what tools pick, so clicks on it land where they look, not on the floor. */}
      <mesh geometry={surface} receiveShadow userData={top}>
        <meshStandardMaterial color="#3d86a3" transparent opacity={0.62} depthWrite={false} roughness={0.12} metalness={0.1} />
      </mesh>
      {edging && (
        <mesh geometry={edging} receiveShadow castShadow userData={top}>
          <meshStandardMaterial color={EDGING_COLOURS[pond.edging]} vertexColors />
        </mesh>
      )}
      {basin && (
        <mesh geometry={basin} receiveShadow userData={data}>
          <meshStandardMaterial color="#8a8471" vertexColors />
        </mesh>
      )}
      {floor && (
        <mesh geometry={floor} receiveShadow userData={data}>
          <meshStandardMaterial color="#4f4b40" />
        </mesh>
      )}
    </group>
  )
})

/** Dragging a pond: only the selected one moves. The pointer moves over the ground at the pond's edge. */
const pondDrag: ShapeFor = (s, id, pressed) => {
  const pond = s.ponds.find((o) => o.id === id)
  if (pond === undefined || s.selectedPondId !== id) return null
  const design = designOf(s)
  const edges = edgesFor(design)
  const { groundAt } = pondShape(design, edges, pond)
  const held = pressed.y - groundAt(pressed)
  const before = pondConflicts(design, edges, pond, id)
  return {
    corner: pond.outline[0],
    surface: (p) => groundAt(p) + held,
    ghostAt(delta) {
      const moved = { ...pond, outline: movedOutline(pond.outline, delta) }
      const at = pondShape(design, edges, moved).groundAt
      return {
        points: [...moved.outline, moved.outline[0]].map((p) => [p.x, at(p) + GHOST_LIFT, p.z]),
        valid: pondConflicts(design, edges, moved, id).every((c) => before.includes(c))
      }
    },
    commit: (delta) => usePlotStore.getState().movePond(id, delta)
  }
}

/** Every pond: click to select, then drag to move. */
export function PondsMesh() {
  const terrain = useTerrain()
  const edges = useEdges()
  const ponds = usePlotStore((s) => s.ponds)
  const selectedId = usePlotStore((s) => (s.view === 'walk' ? null : s.selectedPondId))
  const { onShapePointerDown, ghost } = useShapeDrag(pondDrag)
  const selected = ponds.find((o) => o.id === selectedId)

  const pondIdOf = (e: ThreeEvent<MouseEvent>): string | undefined => (e.object.userData as { pondId?: string }).pondId
  const onClick = (e: ThreeEvent<MouseEvent>): void => {
    const s = usePlotStore.getState()
    const id = pondIdOf(e)
    if (id === undefined || e.delta > DRAG_THRESHOLD_PX || !objectsInteractive(s.mode, s.view)) return
    e.stopPropagation()
    s.selectPond(id)
  }

  return (
    <group>
      <group
        onClick={onClick}
        onPointerDown={(e) => {
          const id = pondIdOf(e)
          if (id !== undefined) onShapePointerDown(id, e)
        }}
      >
        {ponds.map((o) => (
          <PondMesh key={o.id} shape={pondShape(terrain, edges, o)} />
        ))}
      </group>
      {selected && (
        <Line
          points={[...selected.outline, selected.outline[0]].map((p): [number, number, number] => [
            p.x,
            pondShape(terrain, edges, selected).groundAt(p) + EDGING_LIFT + OUTLINE_LIFT,
            p.z
          ])}
          color={SELECTED_COLOUR}
          lineWidth={3}
        />
      )}
      {ghost && <Line points={ghost.points} color={ghost.valid ? SELECTED_COLOUR : INVALID_COLOUR} lineWidth={3} dashed dashSize={0.2} gapSize={0.12} />}
    </group>
  )
}
