import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { InstancedMesh, LatheGeometry, MeshBasicMaterial, Object3D, Vector2 } from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { inTheWayFor } from '../objects/derived'
import { plantBaseHeight } from '../objects/ground'
import { isFlat, plantDepth } from '../objects/plant'
import type { Plant, SpeciesId } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import { growCapacity } from './objectInstances'
import { clickObject, noRaycast, objectsInteractive, type ObjectOverride, type ObjectPointerDown } from './objectInteraction'
import { SpeciesPlants, type PlantState, type StandingPlant } from './speciesPlants'
import { useEdges, useGround } from './useDesign'

type RealPlant = Plant & { species: SpeciesId }
const isReal = (o: { kind: string; species?: SpeciesId }): o is RealPlant => o.kind === 'plant' && o.species !== undefined

/** A plant as drawn, and its depth for catching clicks. */
type Target = StandingPlant & { depth: number }

const scratch = new Object3D()
const outline = (points: [number, number][]) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 10)
/** What a click has to hit, filling a unit box: a trunk and a crown for a tree, or a drum for anything lower. */
const treeTarget = () => outline([[0, 0], [0.07, 0], [0.07, 0.35], [0.4, 0.45], [0.5, 0.7], [0.3, 1], [0, 1]])
const lowTarget = () => outline([[0, 0], [0.4, 0], [0.5, 0.5], [0.4, 1], [0, 1]])

/** The plants with models of their own, with press-and-drag to move them. */
export function SpeciesMesh({ onObjectPointerDown, override = null }: { onObjectPointerDown?: ObjectPointerDown; override?: ObjectOverride | null }) {
  const ground = useGround()
  const edges = useEdges()
  const objects = usePlotStore((s) => s.objects)
  const selectedId = usePlotStore((s) => (s.view === 'walk' ? null : s.selectedObjectId))
  const plants = useMemo(() => objects.filter(isReal), [objects])
  const flagged = useMemo(() => inTheWayFor({ ...ground, objects }), [ground, objects])

  const drawn = useMemo(() => new SpeciesPlants(), [])
  useEffect(() => () => drawn.dispose(), [drawn])

  const standing = (p: RealPlant, state: PlantState): Target => ({
    id: p.id,
    species: p.species,
    base: { x: p.position.x, y: plantBaseHeight(ground, edges, p), z: p.position.z },
    height: p.height,
    spread: p.spread,
    depth: plantDepth(p),
    turn: isFlat(p) ? ((p.rotation ?? 0) * Math.PI) / 180 : undefined,
    state
  })
  const resting = useMemo(
    () => plants.map((p) => standing(p, p.id === selectedId ? 'selected' : flagged.has(p.id) ? 'flagged' : 'normal')),
    [plants, ground, edges, flagged, selectedId]
  )
  const trees = useMemo(() => resting.filter((_, i) => plants[i].form === 'tree'), [resting, plants])
  const others = useMemo(() => resting.filter((_, i) => plants[i].form !== 'tree'), [resting, plants])

  useLayoutEffect(() => drawn.set(resting), [drawn, resting])
  // A drag redraws only the dragged plant, and puts it back when it ends without a move.
  useLayoutEffect(() => {
    const i = override === null ? -1 : plants.findIndex((x) => x.id === override.id)
    if (override === null || i < 0) return
    drawn.replace(standing({ ...plants[i], position: override.position, rotation: override.rotation ?? plants[i].rotation }, override.valid ? 'selected' : 'invalid'))
    return () => drawn.replace(resting[i])
  }, [drawn, resting, override])

  useFrame(({ camera, size }) => drawn.update(camera, size.height))

  return (
    <>
      <primitive object={drawn.group} />
      <Targets plants={trees} make={treeTarget} onObjectPointerDown={onObjectPointerDown} />
      <Targets plants={others} make={lowTarget} onObjectPointerDown={onObjectPointerDown} />
    </>
  )
}

/** Unseen stand-ins that catch clicks and drags: the models are full of gaps, and slow to test a ray against. */
function Targets({ plants, make, onObjectPointerDown }: { plants: Target[]; make: () => LatheGeometry; onObjectPointerDown?: ObjectPointerDown }) {
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const geometry = useMemo(make, [make])
  const material = useMemo(() => new MeshBasicMaterial(), [])
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])
  const ref = useRef<InstancedMesh>(null)
  const capacity = useRef(0)
  capacity.current = growCapacity(capacity.current, plants.length)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (mesh === null) return
    plants.forEach(({ base, height, spread, depth, turn = 0 }, i) => {
      scratch.position.set(base.x, base.y, base.z)
      scratch.rotation.set(0, turn, 0)
      scratch.scale.set(spread, height, depth)
      scratch.updateMatrix()
      mesh.setMatrixAt(i, scratch.matrix)
    })
    mesh.count = plants.length
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [plants])

  return (
    <instancedMesh
      key={capacity.current}
      ref={ref}
      args={[geometry, material, capacity.current]}
      visible={false}
      raycast={interactive ? InstancedMesh.prototype.raycast : noRaycast}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        const p = e.instanceId === undefined ? undefined : plants[e.instanceId]
        if (p !== undefined) onObjectPointerDown?.(p.id, e)
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        const p = e.instanceId === undefined ? undefined : plants[e.instanceId]
        if (p !== undefined) clickObject(p.id, e)
      }}
    />
  )
}
