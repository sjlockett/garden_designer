import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, ConeGeometry, CylinderGeometry, DoubleSide, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { plantBaseHeight } from '../objects/ground'
import { inTheWayFor } from '../objects/derived'
import { isPondPlant } from '../objects/plant'
import type { Plant } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import {
  clickObject,
  FLAGGED_COLOUR,
  INVALID_COLOUR,
  noRaycast,
  objectsInteractive,
  SELECTED_COLOUR,
  STEM_COLOUR,
  type ObjectOverride,
  type ObjectPointerDown
} from './objectInteraction'
import { growCapacity, instancesToRewrite, lightnessVariation, plantInstanceTransform, type Vec3 } from './objectInstances'
import { lilyGeometry, reedGeometry } from './pondPlants'
import { useEdges, useGround } from './useDesign'

const scratch = new Object3D()
const colour = new Color()

/** The generic plants. Real ones, with a species, are drawn by SpeciesMesh. */
export function PlantsMesh({ onObjectPointerDown, override = null }: {
  onObjectPointerDown?: ObjectPointerDown
  /** Draw this plant at a drag preview position instead (red while the spot is invalid). */
  override?: ObjectOverride | null
}) {
  const ground = useGround()
  const objects = usePlotStore((s) => s.objects)
  const selectedId = usePlotStore((s) => s.selectedObjectId)
  const view = usePlotStore((s) => s.view)
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const edges = useEdges()
  const plants = useMemo(() => objects.filter((o): o is Plant => o.kind === 'plant' && o.species === undefined), [objects])
  // Each mesh draws its own subset of the plants; every plant's instance index in a mesh is recorded in that mesh's map.
  const groups = useMemo(() => {
    const make = (list: Plant[]) => ({ list, indexOf: new Map(list.map((p, i) => [p.id, i])) })
    return {
      round: make(plants.filter((p) => p.form !== 'grass' && !isPondPlant(p.form))),
      cone: make(plants.filter((p) => p.form === 'grass')),
      reeds: make(plants.filter((p) => p.form === 'reeds')),
      pads: make(plants.filter((p) => p.form === 'lily')),
      stem: make(plants.filter((p) => p.form === 'tree' || p.form === 'shrub'))
    }
  }, [plants])
  // Recomputed only when the terrain or the objects change (shared with the items and the store).
  const flagged = useMemo(() => inTheWayFor({ ...ground, objects }), [ground, objects])

  const capacity = useRef(0)
  capacity.current = growCapacity(capacity.current, plants.length)
  const cap = capacity.current

  const roundGeometry = useMemo(() => new IcosahedronGeometry(0.5, 1), [])
  // Wide end up, base on the unit's lower face: a grass tuft fanning out towards its top.
  const coneGeometry = useMemo(() => new ConeGeometry(0.5, 1, 8).rotateX(Math.PI), [])
  const stemGeometry = useMemo(() => new CylinderGeometry(0.5, 0.5, 1, 6), [])
  const reedsGeometry = useMemo(reedGeometry, [])
  const padsGeometry = useMemo(lilyGeometry, [])
  const waterMaterial = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, side: DoubleSide }), [])
  const crownMaterial = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', flatShading: true }), [])
  const stemMaterial = useMemo(() => new MeshStandardMaterial({ color: '#ffffff' }), [])
  useLayoutEffect(
    () => () => {
      roundGeometry.dispose()
      coneGeometry.dispose()
      stemGeometry.dispose()
      crownMaterial.dispose()
      stemMaterial.dispose()
      reedsGeometry.dispose()
      padsGeometry.dispose()
      waterMaterial.dispose()
    },
    [roundGeometry, coneGeometry, stemGeometry, crownMaterial, stemMaterial, reedsGeometry, padsGeometry, waterMaterial]
  )

  const roundRef = useRef<InstancedMesh>(null)
  const coneRef = useRef<InstancedMesh>(null)
  const stemRef = useRef<InstancedMesh>(null)
  const reedsRef = useRef<InstancedMesh>(null)
  const padsRef = useRef<InstancedMesh>(null)
  /** What the instances were last fully written from, and the override drawn then. */
  const written = useRef<{ inputs: unknown[]; overrideId: string | null } | null>(null)

  useLayoutEffect(() => {
    const roundMesh = roundRef.current
    const coneMesh = coneRef.current
    const stemMesh = stemRef.current
    const reedsMesh = reedsRef.current
    const padsMesh = padsRef.current
    if (roundMesh === null || coneMesh === null || stemMesh === null || reedsMesh === null || padsMesh === null) return
    const inputs = [plants, ground, edges, flagged, selectedId, view, roundMesh, coneMesh, stemMesh, reedsMesh, padsMesh]
    const last = written.current
    const unchanged = last !== null && inputs.every((x, i) => x === last.inputs[i])
    const overrideId = override?.id ?? null
    written.current = { inputs: unchanged ? last.inputs : inputs, overrideId }

    const place = (mesh: InstancedMesh, i: number, t: { position: Vec3; scale: Vec3 }) => {
      scratch.rotation.set(0, 0, 0)
      scratch.position.set(t.position.x, t.position.y, t.position.z)
      scratch.scale.set(t.scale.x, t.scale.y, t.scale.z)
      scratch.updateMatrix()
      mesh.setMatrixAt(i, scratch.matrix)
    }
    const transformOf = (original: Plant) => {
      const moved = override !== null && override.id === original.id
      const p = moved ? { ...original, position: override.position } : original
      return { p, moved, t: plantInstanceTransform(p, plantBaseHeight(ground, edges, p)) }
    }

    // A drag only changes the override: each mesh rewrites just the dragged plant (and the one dragged before, if any).
    const sync = (mesh: InstancedMesh, group: { list: Plant[]; indexOf: ReadonlyMap<string, number> }, write: (original: Plant, i: number) => void) => {
      const rewrite = instancesToRewrite(unchanged, group.indexOf, last?.overrideId ?? null, overrideId)
      if (rewrite === 'all') group.list.forEach(write)
      else if (rewrite.length === 0) return
      else rewrite.forEach((i) => write(group.list[i], i))
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true
      if (rewrite === 'all') {
        mesh.count = group.list.length
        mesh.computeBoundingSphere()
      }
    }
    const writeCrown = (mesh: InstancedMesh) => (original: Plant, i: number) => {
      const { p, moved, t } = transformOf(original)
      place(mesh, i, t.crown)
      if (moved && override !== null && !override.valid) colour.set(INVALID_COLOUR)
      else if (p.id === selectedId && view !== 'walk') colour.set(SELECTED_COLOUR)
      else if (flagged.has(p.id) && !moved) colour.set(FLAGGED_COLOUR)
      else colour.set(t.crown.colour).offsetHSL(0, 0, lightnessVariation(p.id))
      mesh.setColorAt(i, colour)
    }
    sync(roundMesh, groups.round, writeCrown(roundMesh))
    sync(coneMesh, groups.cone, writeCrown(coneMesh))
    sync(reedsMesh, groups.reeds, writeCrown(reedsMesh))
    sync(padsMesh, groups.pads, writeCrown(padsMesh))
    sync(stemMesh, groups.stem, (original, i) => {
      const { moved, t } = transformOf(original)
      if (t.stem === null) return
      place(stemMesh, i, t.stem)
      stemMesh.setColorAt(i, moved && override !== null && !override.valid ? colour.set(INVALID_COLOUR) : colour.set(STEM_COLOUR))
    })
  }, [plants, groups, ground, edges, flagged, selectedId, view, cap, override])

  const handlers = (list: Plant[]) => ({
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (e.instanceId === undefined || onObjectPointerDown === undefined) return
      const p = list[e.instanceId]
      if (p !== undefined) onObjectPointerDown(p.id, e)
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.instanceId === undefined) return
      const p = list[e.instanceId]
      if (p !== undefined) clickObject(p.id, e)
    }
  })
  // Outside select mode (e.g. placing) the plants let clicks through to the ground and tools behind them.
  const raycast = interactive ? InstancedMesh.prototype.raycast : noRaycast

  return (
    <group>
      <instancedMesh key={`round-${cap}`} ref={roundRef} args={[roundGeometry, crownMaterial, cap]} castShadow receiveShadow frustumCulled={false} raycast={raycast} {...handlers(groups.round.list)} />
      <instancedMesh key={`cone-${cap}`} ref={coneRef} args={[coneGeometry, crownMaterial, cap]} castShadow receiveShadow frustumCulled={false} raycast={raycast} {...handlers(groups.cone.list)} />
      <instancedMesh key={`reeds-${cap}`} ref={reedsRef} args={[reedsGeometry, waterMaterial, cap]} castShadow receiveShadow frustumCulled={false} raycast={raycast} {...handlers(groups.reeds.list)} />
      <instancedMesh key={`pads-${cap}`} ref={padsRef} args={[padsGeometry, waterMaterial, cap]} receiveShadow frustumCulled={false} raycast={raycast} {...handlers(groups.pads.list)} />
      <instancedMesh key={`stem-${cap}`} ref={stemRef} args={[stemGeometry, stemMaterial, cap]} castShadow receiveShadow frustumCulled={false} raycast={raycast} {...handlers(groups.stem.list)} />
    </group>
  )
}
