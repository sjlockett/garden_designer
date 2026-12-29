import { useLayoutEffect, useMemo, useState } from 'react'
import { MeshStandardMaterial, type BufferGeometry } from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { snapPoint, type Point } from '../plot/geometry'
import { itemLayout, plantBaseHeight } from '../objects/ground'
import { newObjectFor } from '../objects/catalogue'
import { conflicts, footprintsOf } from '../objects/placement'
import type { CatalogueId, Plant, SpeciesId } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import { itemParts, type PartMaterial, type PartShape } from './itemParts'
import { MATERIAL_COLOURS, unitGeometry } from './itemLooks'
import { plantInstanceTransform } from './objectInstances'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { INVALID_COLOUR, noRaycast, STEM_COLOUR } from './objectInteraction'
import { MODELS, plantGeometry } from './plantModels'
import { plantMaterial } from './plantModels/builder'
import { lilyGeometry, reedGeometry } from './pondPlants'
import { pickSurface } from './pickSurface'
import { useDesign, useEdges, useTerrain } from './useDesign'

const PREVIEW_OPACITY = 0.5
const POND_PLANT_COLOUR = '#5f9a45'

/** Place mode: a see-through preview of the object to place under the pointer; click to place it there. */
export function PlaceTool() {
  const kind = usePlotStore((s) => s.placeId)
  const snapStep = usePlotStore((s) => s.snapStep)
  const scene = useThree((s) => s.scene)
  const [cursor, setCursor] = useState<Point | null>(null)

  if (kind === null) return null

  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>): Point => pickSurface(scene, e.ray, { x: e.point.x, z: e.point.z })

  return (
    <group>
      {/* An invisible catcher for pointer moves and clicks. Objects ignore the pointer in place mode, so it isn't blocked. */}
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.02}
        onPointerMove={(e) => {
          // Only re-render (and re-check the preview) when the snapped spot changes.
          const next = snapPoint(pick(e), snapStep)
          setCursor((prev) => (prev !== null && prev.x === next.x && prev.z === next.z ? prev : next))
        }}
        onPointerOut={() => setCursor(null)}
        onClick={(e) => {
          if (e.delta > DRAG_THRESHOLD_PX) return
          e.stopPropagation()
          usePlotStore.getState().placeObject(pick(e))
        }}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {cursor !== null && <PlacePreview id={kind} at={cursor} />}
    </group>
  )
}

function SpeciesPreview({ species, plant, y, blocked }: { species: SpeciesId; plant: Plant; y: number; blocked: boolean }) {
  const { height, spread } = MODELS[species]
  const material = useMemo(() => {
    const m = plantMaterial()
    m.transparent = true
    m.opacity = 0.75
    // Drawn in one go: two passes, back then front, would light the backs of the leaves wrongly.
    m.forceSinglePass = true
    if (blocked) m.color.setRGB(3, 0.3, 0.3)
    return m
  }, [blocked])
  useLayoutEffect(() => () => material.dispose(), [material])
  return (
    <mesh
      geometry={plantGeometry(species, 1)}
      material={material}
      dispose={null}
      position={[plant.position.x, y, plant.position.z]}
      scale={[plant.spread / spread, plant.height / height, plant.spread / spread]}
      raycast={noRaycast}
    />
  )
}

const SHAPES: PartShape[] = ['box', 'cylinder', 'cone', 'gable']

/** The catalogue entry `id`, drawn see-through at `at`; red where it can't go. Never takes pointer events. */
export function PlacePreview({ id, at }: { id: CatalogueId; at: Point }) {
  const design = useDesign()
  const terrain = useTerrain()
  const edges = useEdges()
  const footprints = useMemo(() => footprintsOf(terrain, edges), [terrain, edges])
  const object = useMemo(() => newObjectFor(id, 'preview', 0, at), [id, at])
  const blocked = useMemo(() => conflicts(design, edges, object, undefined, footprints).length > 0, [design, edges, object, footprints])
  // The same unit shapes the items are drawn with, made once per preview.
  const geometries = useMemo(
    () => Object.fromEntries(SHAPES.map((s) => [s, unitGeometry(s)])) as Record<PartShape, BufferGeometry>,
    []
  )
  useLayoutEffect(() => () => Object.values(geometries).forEach((g) => g.dispose()), [geometries])
  // One see-through material per part material, all red while blocked.
  const materials = useMemo(
    () =>
      Object.fromEntries(
        (Object.keys(MATERIAL_COLOURS) as PartMaterial[]).map((m) => [
          m,
          new MeshStandardMaterial({
            color: blocked ? INVALID_COLOUR : MATERIAL_COLOURS[m],
            transparent: true,
            opacity: PREVIEW_OPACITY,
            depthWrite: false
          })
        ])
      ) as Record<PartMaterial, MeshStandardMaterial>,
    [blocked]
  )
  useLayoutEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials])

  const waterPlant = useMemo(() => (id === 'reeds' ? reedGeometry() : id === 'lily' ? lilyGeometry() : null), [id])
  useLayoutEffect(() => () => waterPlant?.dispose(), [waterPlant])

  const material = (colour: string) => (
    <meshStandardMaterial color={blocked ? INVALID_COLOUR : colour} transparent opacity={PREVIEW_OPACITY} depthWrite={false} />
  )

  if (object.kind === 'plant' && object.species !== undefined) {
    return <SpeciesPreview species={object.species} plant={object} y={plantBaseHeight(design, edges, object)} blocked={blocked} />
  }
  if (object.kind === 'plant') {
    const { crown, stem } = plantInstanceTransform(object, plantBaseHeight(design, edges, object))
    return (
      <group>
        <mesh
          position={[crown.position.x, crown.position.y, crown.position.z]}
          scale={[crown.scale.x, crown.scale.y, crown.scale.z]}
          rotation-x={crown.shape === 'cone' ? Math.PI : 0}
          raycast={noRaycast}
        >
          {crown.shape === 'cone' && <coneGeometry args={[0.5, 1, 8]} />}
          {crown.shape === 'round' && <icosahedronGeometry args={[0.5, 1]} />}
          {waterPlant && <primitive object={waterPlant} attach="geometry" />}
          {material(waterPlant ? POND_PLANT_COLOUR : crown.colour)}
        </mesh>
        {stem !== null && (
          <mesh position={[stem.position.x, stem.position.y, stem.position.z]} scale={[stem.scale.x, stem.scale.y, stem.scale.z]} raycast={noRaycast}>
            <cylinderGeometry args={[0.5, 0.5, 1, 6]} />
            {material(STEM_COLOUR)}
          </mesh>
        )}
      </group>
    )
  }

  const parts = itemParts(object, itemLayout(design, edges, object))
  return (
    <group>
      {parts.map((p, i) => (
        <mesh
          key={i}
          geometry={geometries[p.shape]}
          material={materials[p.material]}
          position={[p.position.x, p.position.y, p.position.z]}
          rotation-y={p.rotationY}
          scale={[p.scale.x, p.scale.y, p.scale.z]}
          raycast={noRaycast}
        />
      ))}
    </group>
  )
}
