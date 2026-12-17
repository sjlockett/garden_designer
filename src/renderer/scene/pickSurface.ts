import { Raycaster, type Mesh, type Object3D, type Ray, type Scene } from 'three'
import type { Point } from '../plot/geometry'

/** Mark a mesh as part of the visible terrain so tools can pick points on it. */
export const TERRAIN_SURFACE = { terrainSurface: true }

const raycaster = new Raycaster()

/**
 * Where a pointer ray meets the visible terrain (ground and terrace tops), as a plot point.
 * Returns `fallback` (which may be null) when nothing is hit.
 */
export function pickSurface<F extends Point | null>(scene: Scene, ray: Ray, fallback: F): Point | F {
  const meshes: Object3D[] = []
  scene.traverse((o) => {
    if ((o as Mesh).isMesh && o.userData.terrainSurface === true) meshes.push(o)
  })
  raycaster.ray.copy(ray)
  raycaster.far = Infinity
  const hit = raycaster.intersectObjects(meshes, false)[0]
  return hit ? { x: hit.point.x, z: hit.point.z } : fallback
}
