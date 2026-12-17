import type { Ray } from 'three'
import type { Point } from '../plot/geometry'

/** Where a ray meets y = 0 ahead of its origin, or null when it points level or upward, or the ground is behind it. */
export function groundFallback(ray: Ray): Point | null {
  if (ray.direction.y >= 0) return null
  const t = -ray.origin.y / ray.direction.y
  if (t <= 0) return null
  return { x: ray.origin.x + ray.direction.x * t, z: ray.origin.z + ray.direction.z * t }
}
