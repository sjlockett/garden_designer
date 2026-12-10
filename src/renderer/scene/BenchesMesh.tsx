import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { deriveEdges } from '../terrain/edges'
import { benchLayout } from '../objects/ground'
import { objectsInTheWay } from '../objects/placement'
import type { Bench } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import { clickObject, FLAGGED_COLOUR, SELECTED_COLOUR, type ObjectPointerDown } from './PlantsMesh'
import { BENCH_SLAT_COUNT, benchPartTransforms, growCapacity, type BoxPart } from './objectInstances'
import { useDesign } from './useDesign'

const WOOD = '#a77b4f'
const scratch = new Object3D()
const colour = new Color()

type PartKind = 'slats' | 'back' | 'legs'
const PER_BENCH: Record<PartKind, number> = { slats: BENCH_SLAT_COUNT, back: 1, legs: 4 }

function partsOf(t: ReturnType<typeof benchPartTransforms>, kind: PartKind): BoxPart[] {
  return kind === 'back' ? [t.back] : t[kind]
}

type Layout = { bench: Bench; parts: ReturnType<typeof benchPartTransforms> }

function BenchParts({ kind, layouts, tints, onObjectPointerDown }: {
  kind: PartKind
  layouts: Layout[]
  tints: ('none' | 'selected' | 'flagged')[]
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
        const tint = tints[b]
        mesh.setColorAt(i, colour.set(tint === 'selected' ? SELECTED_COLOUR : tint === 'flagged' ? FLAGGED_COLOUR : WOOD))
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

export function BenchesMesh({ onObjectPointerDown }: { onObjectPointerDown?: ObjectPointerDown }) {
  const design = useDesign()
  const selectedId = usePlotStore((s) => s.selectedObjectId)
  const view = usePlotStore((s) => s.view)
  const edges = useMemo(() => deriveEdges(design), [design])
  const flagged = useMemo(() => new Set(objectsInTheWay(design, edges)), [design, edges])
  const layouts = useMemo<Layout[]>(
    () =>
      design.objects
        .filter((o): o is Bench => o.kind === 'bench')
        .map((bench) => {
          const { seatY, legs } = benchLayout(design, edges, bench)
          return { bench, parts: benchPartTransforms(bench, seatY, legs) }
        }),
    [design, edges]
  )
  const tints = useMemo(
    () =>
      layouts.map(({ bench }) =>
        bench.id === selectedId && view !== 'walk' ? ('selected' as const) : flagged.has(bench.id) ? ('flagged' as const) : ('none' as const)
      ),
    [layouts, selectedId, view, flagged]
  )
  return (
    <group>
      {(['slats', 'back', 'legs'] as const).map((k) => (
        <BenchParts key={k} kind={k} layouts={layouts} tints={tints} onObjectPointerDown={onObjectPointerDown} />
      ))}
    </group>
  )
}
