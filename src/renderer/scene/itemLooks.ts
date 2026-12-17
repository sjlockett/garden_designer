import { BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute } from 'three'
import type { PartMaterial, PartShape } from './itemParts'
import { WOOD_COLOUR } from './objectInteraction'

/** Untinted colour of each part material (shared by the drawn items and the place preview). */
export const MATERIAL_COLOURS: Record<PartMaterial, string> = {
  wood: WOOD_COLOUR, // timber
  paint: '#7d9a8a', // painted sage-green boards
  roof: '#3e3f42', // dark grey roofing felt
  glass: '#cfe6f5', // pale blue
  metal: '#4b5157', // dark grey (frames, poles, the shed's window)
  fabric: '#efe7d4', // cream
  stone: '#9b968e' // grey plinth stone
}

/** Glass is see-through: drawn faint, and without hiding what is behind it. */
export const GLASS_OPACITY = 0.35
/** Glass is drawn after everything else, so what is behind it is already there to show through. */
export const GLASS_RENDER_ORDER = 1

/**
 * The unit gable: a triangular prism 1 wide (x), 1 tall (y), 1 deep (z), centred like the unit box, its base at
 * y -0.5 and its ridge along x at y +0.5, z 0. Unindexed, so each face gets flat normals.
 */
function gableGeometry(): BufferGeometry {
  const corners = (x: number) => ({ a: [x, -0.5, -0.5], b: [x, -0.5, 0.5], c: [x, 0.5, 0] })
  const l = corners(-0.5)
  const r = corners(0.5)
  // Triangles wound anticlockwise seen from outside.
  const triangles = [
    [l.a, l.b, l.c], // -x end
    [r.a, r.c, r.b], // +x end
    [l.a, r.a, r.b], // base
    [l.a, r.b, l.b],
    [l.a, r.c, r.a], // front (-z) slope
    [l.a, l.c, r.c],
    [l.b, r.b, r.c], // back (+z) slope
    [l.b, r.c, l.c]
  ]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(triangles.flat(2), 3))
  geometry.computeVertexNormals()
  return geometry
}

/** A new unit shape, centred on the origin; see itemParts for each shape's unit size. The caller disposes it. */
export function unitGeometry(shape: PartShape): BufferGeometry {
  switch (shape) {
    case 'box':
      return new BoxGeometry(1, 1, 1)
    case 'cylinder':
      return new CylinderGeometry(0.5, 0.5, 1, 12)
    case 'cone':
      return new ConeGeometry(0.5, 1, 16)
    case 'gable':
      return gableGeometry()
  }
}
