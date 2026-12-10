import { memo, useMemo } from 'react'
import { BoxGeometry, MeshStandardMaterial } from 'three'
import { deriveEdges } from '../terrain/edges'
import type { Design } from '../terrain/types'
import { benchLayout } from '../objects/ground'
import { BENCH_BACK, BENCH_DEPTH, BENCH_SEAT } from '../objects/bench'
import { objectsInTheWay } from '../objects/placement'
import type { Bench } from '../objects/types'
import type { DerivedEdges } from '../terrain/edges'
import { usePlotStore } from '../state/plotStore'
import { clickObject, FLAGGED_COLOUR, SELECTED_COLOUR, type ObjectPointerDown } from './PlantsMesh'
import { useDesign } from './useDesign'

const WOOD = '#a77b4f'
const LEG_SIZE = 0.06
const SLAT_COUNT = 4
const SLAT_THICKNESS = 0.04
const BACK_THICKNESS = 0.04

const woodMaterial = new MeshStandardMaterial({ color: WOOD })
const selectedMaterial = new MeshStandardMaterial({ color: SELECTED_COLOUR })
const flaggedMaterial = new MeshStandardMaterial({ color: FLAGGED_COLOUR })

const unitBox = new BoxGeometry(1, 1, 1)

type Props = {
  bench: Bench
  seatY: number
  legs: { p: { x: number; z: number }; groundY: number }[]
  tint: 'none' | 'selected' | 'flagged'
  onObjectPointerDown?: ObjectPointerDown
}

const BenchModel = memo(function BenchModel({ bench, seatY, legs, tint, onObjectPointerDown }: Props) {
  const material = tint === 'selected' ? selectedMaterial : tint === 'flagged' ? flaggedMaterial : woodMaterial
  const rotY = (bench.rotation * Math.PI) / 180
  const slatDepth = (BENCH_DEPTH - 0.1) / SLAT_COUNT
  const slats = Array.from({ length: SLAT_COUNT }, (_, i) => -BENCH_DEPTH / 2 + 0.05 + slatDepth * (i + 0.5))
  const backHeight = BENCH_BACK - BENCH_SEAT
  return (
    <group
      position={[bench.position.x, 0, bench.position.z]}
      rotation-y={rotY}
      onPointerDown={(e) => {
        if (onObjectPointerDown !== undefined) onObjectPointerDown(bench.id, e)
      }}
      onClick={(e) => clickObject(bench.id, e)}
    >
      {slats.map((z, i) => (
        <mesh
          key={i}
          geometry={unitBox}
          material={material}
          position={[0, seatY - SLAT_THICKNESS / 2, z]}
          scale={[bench.length, SLAT_THICKNESS, slatDepth * 0.85]}
          castShadow
          receiveShadow
        />
      ))}
      <mesh
        geometry={unitBox}
        material={material}
        position={[0, seatY + backHeight / 2, -BENCH_DEPTH / 2 + BACK_THICKNESS / 2]}
        scale={[bench.length, backHeight, BACK_THICKNESS]}
        castShadow
        receiveShadow
      />
      {legs.map((l, i) => {
        // Leg points are in world plan; convert to the bench's local frame (rotation-y of rotY).
        const dx = l.p.x - bench.position.x
        const dz = l.p.z - bench.position.z
        const lx = dx * Math.cos(rotY) - dz * Math.sin(rotY)
        const lz = dx * Math.sin(rotY) + dz * Math.cos(rotY)
        const h = seatY - SLAT_THICKNESS - l.groundY
        return (
          <mesh
            key={i}
            geometry={unitBox}
            material={material}
            position={[lx, l.groundY + h / 2, lz]}
            scale={[LEG_SIZE, h, LEG_SIZE]}
            castShadow
            receiveShadow
          />
        )
      })}
    </group>
  )
})

export function BenchesMesh({ onObjectPointerDown }: { onObjectPointerDown?: ObjectPointerDown }) {
  const design: Design = useDesign()
  const selectedId = usePlotStore((s) => s.selectedObjectId)
  const view = usePlotStore((s) => s.view)
  const edges: DerivedEdges = useMemo(() => deriveEdges(design), [design])
  const flagged = useMemo(() => new Set(objectsInTheWay(design, edges)), [design, edges])
  const layouts = useMemo(
    () =>
      design.objects
        .filter((o): o is Bench => o.kind === 'bench')
        .map((b) => ({ bench: b, ...benchLayout(design, edges, b) })),
    [design, edges]
  )
  return (
    <group>
      {layouts.map(({ bench, seatY, legs }) => (
        <BenchModel
          key={bench.id}
          bench={bench}
          seatY={seatY}
          legs={legs}
          tint={bench.id === selectedId && view !== 'walk' ? 'selected' : flagged.has(bench.id) ? 'flagged' : 'none'}
          onObjectPointerDown={onObjectPointerDown}
        />
      ))}
    </group>
  )
}
