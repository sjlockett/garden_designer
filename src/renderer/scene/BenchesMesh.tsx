import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { benchLayout } from '../objects/ground'
import { inTheWayFor } from '../objects/derived'
import type { Bench } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import {
  clickObject,
  FLAGGED_COLOUR,
  INVALID_COLOUR,
  noRaycast,
  objectsInteractive,
  SELECTED_COLOUR,
  WOOD_COLOUR,
  type ObjectOverride,
  type ObjectPointerDown
} from './objectInteraction'
import { BENCH_SLAT_COUNT, benchPartTransforms, growCapacity, type BoxPart } from './objectInstances'
import { useEdges, useTerrain } from './useDesign'

const scratch = new Object3D()
const colour = new Color()

type PartKind = 'slats' | 'back' | 'legs'
const PER_BENCH: Record<PartKind, number> = { slats: BENCH_SLAT_COUNT, back: 1, legs: 4 }

function partsOf(t: ReturnType<typeof benchPartTransforms>, kind: PartKind): BoxPart[] {
  return kind === 'back' ? [t.back] : t[kind]
}

type Layout = { bench: Bench; parts: ReturnType<typeof benchPartTransforms> }
type Tint = 'none' | 'selected' | 'flagged' | 'invalid'

const TINT_COLOURS: Record<Tint, string> = {
  none: WOOD_COLOUR,
  selected: SELECTED_COLOUR,
  flagged: FLAGGED_COLOUR,
  invalid: INVALID_COLOUR
}

function BenchParts({ kind, layouts, tints, interactive, onObjectPointerDown }: {
  kind: PartKind
  layouts: Layout[]
  tints: Tint[]
  interactive: boolean
  onObjectPointerDown?: ObjectPointerDown
}) {
  const per = PER_BENCH[kind]
  const capacity = useRef(0)
  capacity.current = growCapacity(capacity.current, layouts.length * per)
  const cap = capacity.current
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), [])
  const material = useMemo(() => new MeshStandardMaterial({ color: '#ffffff' }), [])
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  const ref = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (mesh === null) return
    layouts.forEach(({ parts }, b) => {
      partsOf(parts, kind).forEach((p, j) => {
        const i = b * per + j
        scratch.position.set(p.position.x, p.position.y, p.position.z)
        scratch.rotation.set(0, p.rotationY, 0)
        scratch.scale.set(p.scale.x, p.scale.y, p.scale.z)
        scratch.updateMatrix()
        mesh.setMatrixAt(i, scratch.matrix)
        mesh.setColorAt(i, colour.set(TINT_COLOURS[tints[b]]))
      })
    })
    mesh.count = layouts.length * per
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [layouts, tints, kind, per, cap])

  const benchAt = (e: { instanceId?: number }) =>
    e.instanceId === undefined ? undefined : layouts[Math.floor(e.instanceId / per)]?.bench
  return (
    <instancedMesh
      key={`${kind}-${cap}`}
      ref={ref}
      args={[geometry, material, cap]}
      castShadow
      receiveShadow
      frustumCulled={false}
      // Outside select mode (e.g. placing) benches let clicks through to the ground and tools behind them.
      raycast={interactive ? InstancedMesh.prototype.raycast : noRaycast}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        const b = benchAt(e)
        if (b !== undefined && onObjectPointerDown !== undefined) onObjectPointerDown(b.id, e)
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const b = benchAt(e)
        if (b !== undefined) clickObject(b.id, e)
      }}
    />
  )
}

export function BenchesMesh({ onObjectPointerDown, override = null }: {
  onObjectPointerDown?: ObjectPointerDown
  /** Draw this bench at a drag or rotate preview instead (red while it is invalid). */
  override?: ObjectOverride | null
}) {
  const terrain = useTerrain()
  const objects = usePlotStore((s) => s.objects)
  const selectedId = usePlotStore((s) => s.selectedObjectId)
  const view = usePlotStore((s) => s.view)
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const edges = useEdges()
  // Recomputed only when the terrain or the objects change (shared with the plants and the store).
  const flagged = useMemo(() => inTheWayFor({ ...terrain, objects }), [terrain, objects])
  const layoutOf = (bench: Bench): Layout => {
    const { seatY, legs } = benchLayout(terrain, edges, bench)
    return { bench, parts: benchPartTransforms(bench, seatY, legs) }
  }
  const designLayouts = useMemo<Layout[]>(
    () => objects.filter((o): o is Bench => o.kind === 'bench').map(layoutOf),
    [objects, terrain, edges]
  )
  // Only the previewed bench is laid out again while dragging or rotating.
  const layouts = useMemo<Layout[]>(
    () =>
      override === null
        ? designLayouts
        : designLayouts.map((l) =>
            l.bench.id === override.id
              ? layoutOf({ ...l.bench, position: override.position, rotation: override.rotation ?? l.bench.rotation })
              : l
          ),
    [designLayouts, override]
  )
  const tints = useMemo(
    () =>
      layouts.map(({ bench }): Tint => {
        if (override !== null && override.id === bench.id) return override.valid ? 'selected' : 'invalid'
        if (bench.id === selectedId && view !== 'walk') return 'selected'
        return flagged.has(bench.id) ? 'flagged' : 'none'
      }),
    [layouts, selectedId, view, flagged, override]
  )
  return (
    <group>
      {(['slats', 'back', 'legs'] as const).map((k) => (
        <BenchParts key={k} kind={k} layouts={layouts} tints={tints} interactive={interactive} onObjectPointerDown={onObjectPointerDown} />
      ))}
    </group>
  )
}
