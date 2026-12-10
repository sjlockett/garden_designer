import { useLayoutEffect, useMemo, useRef } from 'react'
import { Color, CylinderGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { deriveEdges } from '../terrain/edges'
import { plantBaseHeight } from '../objects/ground'
import { objectsInTheWay } from '../objects/placement'
import type { Plant } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import { growCapacity, lightnessVariation, plantInstanceTransform } from './objectInstances'
import { useDesign } from './useDesign'

export const CROWN_COLOUR = '#5a9a45'
export const STEM_COLOUR = '#6b4f33'
export const SELECTED_COLOUR = '#ffd54a'
export const FLAGGED_COLOUR = '#e0603a'

export type ObjectPointerDown = (id: string, e: ThreeEvent<PointerEvent>) => void

/** A click (not a drag) on an object in select mode stops here and selects it, instead of reaching the ground. */
export function clickObject(id: string, e: ThreeEvent<MouseEvent>): void {
  const s = usePlotStore.getState()
  if (e.delta > 4 || s.mode !== 'select' || s.view === 'walk') return
  e.stopPropagation()
  s.selectObject(id)
}

const scratch = new Object3D()
const colour = new Color()

export function PlantsMesh({ onObjectPointerDown }: { onObjectPointerDown?: ObjectPointerDown }) {
  const design = useDesign()
  const selectedId = usePlotStore((s) => s.selectedObjectId)
  const view = usePlotStore((s) => s.view)
  const edges = useMemo(() => deriveEdges(design), [design])
  const plants = useMemo(() => design.objects.filter((o): o is Plant => o.kind === 'plant'), [design])
  const flagged = useMemo(() => new Set(objectsInTheWay(design, edges)), [design, edges])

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

  useLayoutEffect(() => {
    const crownMesh = crownRef.current
    const stemMesh = stemRef.current
    if (crownMesh === null || stemMesh === null) return
    plants.forEach((p, i) => {
      const { crown, stem } = plantInstanceTransform(p, plantBaseHeight(design, edges, p))
      scratch.rotation.set(0, 0, 0)
      scratch.position.set(crown.position.x, crown.position.y, crown.position.z)
      scratch.scale.set(crown.scale.x, crown.scale.y, crown.scale.z)
      scratch.updateMatrix()
      crownMesh.setMatrixAt(i, scratch.matrix)
      scratch.position.set(stem.position.x, stem.position.y, stem.position.z)
      scratch.scale.set(stem.scale.x, stem.scale.y, stem.scale.z)
      scratch.updateMatrix()
      stemMesh.setMatrixAt(i, scratch.matrix)

      if (p.id === selectedId && view !== 'walk') colour.set(SELECTED_COLOUR)
      else if (flagged.has(p.id)) colour.set(FLAGGED_COLOUR)
      else colour.set(CROWN_COLOUR).offsetHSL(0, 0, lightnessVariation(p.id))
      crownMesh.setColorAt(i, colour)
      stemMesh.setColorAt(i, colour.set(STEM_COLOUR))
    })
    for (const m of [crownMesh, stemMesh]) {
      m.count = plants.length
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor !== null) m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
    }
  }, [plants, design, edges, flagged, selectedId, view, cap])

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

  return (
    <group>
      <instancedMesh
        key={`crown-${cap}`}
        ref={crownRef}
        args={[crownGeometry, crownMaterial, cap]}
        castShadow
        receiveShadow
        frustumCulled={false}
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
        onPointerDown={down}
        onClick={click}
      />
    </group>
  )
}
