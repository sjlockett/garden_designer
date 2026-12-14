import { useMemo, useState } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { snapPoint, type Point } from '../plot/geometry'
import { itemLayout, plantBaseHeight } from '../objects/ground'
import { newObjectFor } from '../objects/catalogue'
import { conflicts, footprintsOf } from '../objects/placement'
import type { CatalogueId } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import { itemParts } from './itemParts'
import { plantInstanceTransform } from './objectInstances'
import { DRAG_THRESHOLD_PX } from './objectDrag'
import { INVALID_COLOUR, noRaycast, STEM_COLOUR, WOOD_COLOUR } from './objectInteraction'
import { pickSurface } from './pickSurface'
import { useDesign, useEdges, useTerrain } from './useDesign'

const PREVIEW_OPACITY = 0.5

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
      {cursor !== null && <Preview kind={kind} at={cursor} />}
    </group>
  )
}

/** The object to place, drawn see-through at `at`; red where it can't go. Never takes pointer events. */
function Preview({ kind, at }: { kind: CatalogueId; at: Point }) {
  const design = useDesign()
  const terrain = useTerrain()
  const edges = useEdges()
  const footprints = useMemo(() => footprintsOf(terrain, edges), [terrain, edges])
  const object = useMemo(() => newObjectFor(kind, 'preview', 0, at), [kind, at])
  const blocked = useMemo(() => conflicts(design, edges, object, undefined, footprints).length > 0, [design, edges, object, footprints])

  const material = (colour: string) => (
    <meshStandardMaterial color={blocked ? INVALID_COLOUR : colour} transparent opacity={PREVIEW_OPACITY} depthWrite={false} />
  )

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
          {crown.shape === 'cone' ? <coneGeometry args={[0.5, 1, 8]} /> : <icosahedronGeometry args={[0.5, 1]} />}
          {material(crown.colour)}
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

  // Only box parts exist so far (the bench); other shapes are drawn here once their items are.
  const boxes = itemParts(object, itemLayout(design, edges, object)).filter((p) => p.shape === 'box')
  return (
    <group>
      {boxes.map((b, i) => (
        <mesh
          key={i}
          position={[b.position.x, b.position.y, b.position.z]}
          rotation-y={b.rotationY}
          scale={[b.scale.x, b.scale.y, b.scale.z]}
          raycast={noRaycast}
        >
          <boxGeometry />
          {material(WOOD_COLOUR)}
        </mesh>
      ))}
    </group>
  )
}
