import { Plane, Raycaster, Vector3, type Mesh, type Object3D, type Ray, type Scene } from 'three'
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

const plane = new Plane(new Vector3(0, 1, 0))
const onPlane = new Vector3()

/**
 * Where a ray meets a gently sloping surface given by its height, found by trying level planes: first at the height
 * at `near`, then at the height at each point hit. Exact for a level surface. Null when the ray misses.
 */
export function pointOnSurface(ray: Ray, heightAt: (p: Point) => number, near: Point): Point | null {
  let p = near
  for (let i = 0; i < 4; i++) {
    plane.constant = -heightAt(p)
    if (ray.intersectPlane(plane, onPlane) === null) return null
    p = { x: onPlane.x, z: onPlane.z }
  }
  return p
}
