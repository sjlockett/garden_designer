import { useEffect, useState } from 'react'
import { useThree } from '@react-three/fiber'
import { snapPoint, type Point } from '../plot/geometry'
import { catalogueIdFromTypes } from '../objects/catalogue'
import type { CatalogueId } from '../objects/types'
import { usePlotStore } from '../state/plotStore'
import { rayFromPointer } from './objectInteraction'
import { groundFallback } from './groundFallback'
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
    /** The snapped ground point under the pointer, or null over the sky (the ray misses the terrain and the ground ahead). */
    const groundPoint = (e: DragEvent): Point | null => {
      const ray = rayFromPointer(el, camera, e)
      const at = pickSurface(scene, ray, groundFallback(ray))
      return at === null ? null : snapPoint(at, usePlotStore.getState().snapStep)
    }
    const onOver = (e: DragEvent) => {
      const id = catalogueIdFromTypes(e.dataTransfer?.types ?? [])
      if (id === null) return
      e.preventDefault()
      const at = groundPoint(e)
      if (at === null) {
        setPreview(null)
        return
      }
      // Only re-render when the snapped spot changes.
      setPreview((prev) => (prev !== null && prev.id === id && prev.at.x === at.x && prev.at.z === at.z ? prev : { id, at }))
    }
    const onLeave = () => setPreview(null)
    const onDrop = (e: DragEvent) => {
      const id = catalogueIdFromTypes(e.dataTransfer?.types ?? [])
      setPreview(null)
      if (id === null) return
      e.preventDefault()
      const at = groundPoint(e)
      if (at !== null) usePlotStore.getState().dropObject(id, at)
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
