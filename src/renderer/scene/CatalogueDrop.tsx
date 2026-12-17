import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { snapPoint, type Point } from '../plot/geometry'
import { catalogueIdFromTypes } from '../objects/catalogue'
import type { CatalogueId } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import { rayFromPointer } from './objectInteraction'
import { pickSurface } from './pickSurface'
import { PlacePreview } from './PlaceTool'

/** Drop a catalogue item onto the ground: a see-through preview follows the drag, and releasing over the canvas places it. */
export function CatalogueDrop() {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const [preview, setPreview] = useState<{ id: CatalogueId; at: Point } | null>(null)

  useEffect(() => {
    const el = gl.domElement
    const groundPoint = (e: DragEvent): Point => {
      const ray = rayFromPointer(el, camera, e)
      // Where the ray meets y = 0, for when it misses the terrain.
      const t = ray.direction.y !== 0 ? -ray.origin.y / ray.direction.y : 0
      const fallback = t > 0 ? { x: ray.origin.x + ray.direction.x * t, z: ray.origin.z + ray.direction.z * t } : { x: 0, z: 0 }
      return snapPoint(pickSurface(scene, ray, fallback), usePlotStore.getState().snapStep)
    }
    const onOver = (e: DragEvent) => {
      const id = catalogueIdFromTypes(e.dataTransfer?.types ?? [])
      if (id === null) return
      e.preventDefault()
      const at = groundPoint(e)
      // Only re-render when the snapped spot changes.
      setPreview((prev) => (prev !== null && prev.id === id && prev.at.x === at.x && prev.at.z === at.z ? prev : { id, at }))
    }
    const onLeave = () => setPreview(null)
    const onDrop = (e: DragEvent) => {
      const id = catalogueIdFromTypes(e.dataTransfer?.types ?? [])
      setPreview(null)
      if (id === null) return
      e.preventDefault()
      usePlotStore.getState().dropObject(id, groundPoint(e))
    }
    el.addEventListener('dragover', onOver)
    el.addEventListener('dragleave', onLeave)
    el.addEventListener('drop', onDrop)
    return () => {
      el.removeEventListener('dragover', onOver)
      el.removeEventListener('dragleave', onLeave)
      el.removeEventListener('drop', onDrop)
    }
  }, [gl, camera, scene])

  return preview === null ? null : <PlacePreview id={preview.id} at={preview.at} />
}
