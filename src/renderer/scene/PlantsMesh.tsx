import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, CylinderGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { plantBaseHeight } from '../objects/ground'
import { inTheWayFor } from '../objects/derived'
import type { Plant } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import {
  clickObject,
  CROWN_COLOUR,
  FLAGGED_COLOUR,
  INVALID_COLOUR,
  noRaycast,
  objectsInteractive,
  SELECTED_COLOUR,
  STEM_COLOUR,
  type ObjectOverride,
  type ObjectPointerDown
} from './objectInteraction'
import { growCapacity, instancesToRewrite, lightnessVariation, plantInstanceTransform } from './objectInstances'
import { useEdges, useTerrain } from './useDesign'

const scratch = new Object3D()
const colour = new Color()

export function PlantsMesh({ onObjectPointerDown, override = null }: {
  onObjectPointerDown?: ObjectPointerDown
  /** Draw this plant at a drag preview position instead (red while the spot is invalid). */
  override?: ObjectOverride | null
}) {
  const terrain = useTerrain()
  const objects = usePlotStore((s) => s.objects)
  const selectedId = usePlotStore((s) => s.selectedObjectId)
  const view = usePlotStore((s) => s.view)
  const interactive = usePlotStore((s) => objectsInteractive(s.mode, s.view))
  const edges = useEdges()
  const plants = useMemo(() => objects.filter((o): o is Plant => o.kind === 'plant'), [objects])
  const indexOf = useMemo(() => new Map(plants.map((p, i) => [p.id, i])), [plants])
  // Recomputed only when the terrain or the objects change (shared with the benches and the store).
  const flagged = useMemo(() => inTheWayFor({ ...terrain, objects }), [terrain, objects])

  const capacity = useRef(0)
  capacity.current = growCapacity(capacity.current, plants.length)
  const cap = capacity.current

  const crownGeometry = useMemo(() => new IcosahedronGeometry(0.5, 1), [])
  const stemGeometry = useMemo(() => new CylinderGeometry(0.5, 0.5, 1, 6), [])
  const crownMaterial = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', flatShading: true }), [])
  const stemMaterial = useMemo(() => new MeshStandardMaterial({ color: '#ffffff' }), [])
  useLayoutEffect(
    () => () => {
      crownGeometry.dispose()
      stemGeometry.dispose()
      crownMaterial.dispose()
      stemMaterial.dispose()
    },
    [crownGeometry, stemGeometry, crownMaterial, stemMaterial]
  )

  const crownRef = useRef<InstancedMesh>(null)
  const stemRef = useRef<InstancedMesh>(null)
  /** What the instances were last fully written from, and the override drawn then. */
  const written = useRef<{ inputs: unknown[]; overrideId: string | null } | null>(null)

  useLayoutEffect(() => {
    const crownMesh = crownRef.current
    const stemMesh = stemRef.current
    if (crownMesh === null || stemMesh === null) return
    const inputs = [plants, terrain, edges, flagged, selectedId, view, crownMesh, stemMesh]
    const last = written.current
    const unchanged = last !== null && inputs.every((x, i) => x === last.inputs[i])
    const overrideId = override?.id ?? null
    // A drag only changes the override: rewrite just the dragged plant (and the one dragged before, if any).
    const rewrite = instancesToRewrite(unchanged, indexOf, last?.overrideId ?? null, overrideId)
    written.current = { inputs: unchanged ? last.inputs : inputs, overrideId }

    const writeInstance = (i: number) => {
      const original = plants[i]
      const moved = override !== null && override.id === original.id
      const p = moved ? { ...original, position: override.position } : original
      const { crown, stem } = plantInstanceTransform(p, plantBaseHeight(terrain, edges, p))
      scratch.rotation.set(0, 0, 0)
      scratch.position.set(crown.position.x, crown.position.y, crown.position.z)
      scratch.scale.set(crown.scale.x, crown.scale.y, crown.scale.z)
      scratch.updateMatrix()
      crownMesh.setMatrixAt(i, scratch.matrix)
      scratch.position.set(stem.position.x, stem.position.y, stem.position.z)
      scratch.scale.set(stem.scale.x, stem.scale.y, stem.scale.z)
      scratch.updateMatrix()
      stemMesh.setMatrixAt(i, scratch.matrix)

      if (moved && !override.valid) colour.set(INVALID_COLOUR)
      else if (p.id === selectedId && view !== 'walk') colour.set(SELECTED_COLOUR)
      else if (flagged.has(p.id) && !moved) colour.set(FLAGGED_COLOUR)
      else colour.set(CROWN_COLOUR).offsetHSL(0, 0, lightnessVariation(p.id))
      crownMesh.setColorAt(i, colour)
      stemMesh.setColorAt(i, moved && !override.valid ? colour.set(INVALID_COLOUR) : colour.set(STEM_COLOUR))
    }

    if (rewrite === 'all') plants.forEach((_, i) => writeInstance(i))
    else rewrite.forEach(writeInstance)
    for (const m of [crownMesh, stemMesh]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor !== null) m.instanceColor.needsUpdate = true
      if (rewrite === 'all') {
        m.count = plants.length
        m.computeBoundingSphere()
      }
    }
  }, [plants, indexOf, terrain, edges, flagged, selectedId, view, cap, override])

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (e.instanceId === undefined || onObjectPointerDown === undefined) return
    const p = plants[e.instanceId]
    if (p !== undefined) onObjectPointerDown(p.id, e)
  }
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.instanceId === undefined) return
    const p = plants[e.instanceId]
    if (p !== undefined) clickObject(p.id, e)
  }
  // Outside select mode (e.g. placing) the plants let clicks through to the ground and tools behind them.
  const raycast = interactive ? InstancedMesh.prototype.raycast : noRaycast

  return (
    <group>
      <instancedMesh
        key={`crown-${cap}`}
        ref={crownRef}
        args={[crownGeometry, crownMaterial, cap]}
        castShadow
        receiveShadow
        frustumCulled={false}
        raycast={raycast}
        onPointerDown={down}
        onClick={click}
      />
      <instancedMesh
        key={`stem-${cap}`}
        ref={stemRef}
        args={[stemGeometry, stemMaterial, cap]}
        castShadow
        receiveShadow
        frustumCulled={false}
        raycast={raycast}
        onPointerDown={down}
        onClick={click}
      />
    </group>
  )
}
