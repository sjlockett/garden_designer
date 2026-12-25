import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshStandardMaterial, ShaderChunk, Vector3 } from 'three'

/** 0: close up. 1: the middle distance. 2: far away, where a plant is a few dozen pixels tall. */
export type Detail = 0 | 1 | 2

/** A small seeded generator (mulberry32), so a model is the same every time. */
export function rng(seed: number): (min?: number, max?: number) => number {
  let a = seed
  return (min = 0, max = 1) => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return min + (max - min) * (((t ^ (t >>> 14)) >>> 0) / 4294967296)
  }
}

export const v = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z)
/** A level direction, `angle` radians round from +x. */
export const heading = (angle: number): Vector3 => v(Math.cos(angle), 0, Math.sin(angle))
export const mix = (a: string | Color, b: string | Color, t: number): Color => new Color(a).lerp(new Color(b), Math.min(1, Math.max(0, t)))
/** The colour a little lighter or darker. */
export const shade = (c: string | Color, by: number): Color => new Color(c).offsetHSL(0, 0, by)

const UP = v(0, 1, 0)

/** Collects coloured triangles for one plant. Sizes are metres, with the plant's base at the origin. */
export class ModelBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly colours: number[] = []

  get triangles(): number {
    return this.positions.length / 9
  }

  vertex(p: Vector3, n: Vector3, c: Color): void {
    this.positions.push(p.x, p.y, p.z)
    this.normals.push(n.x, n.y, n.z)
    this.colours.push(c.r, c.g, c.b)
  }

  /** A grid of points joined into a surface, with its own smooth normals leaned towards `lean` by `amount`. */
  surface(rows: Vector3[][], colour: (row: number, col: number) => Color, lean: Vector3 = UP, amount = 0): void {
    const normal = rows.map((row, i) =>
      row.map((_, j) => {
        const down = rows[Math.min(i + 1, rows.length - 1)][j].clone().sub(rows[Math.max(i - 1, 0)][j])
        const across = row[Math.min(j + 1, row.length - 1)].clone().sub(row[Math.max(j - 1, 0)])
        const n = across.cross(down).normalize()
        if (n.dot(lean) < 0) n.negate()
        return n.lerp(lean, amount).normalize()
      })
    )
    for (let i = 0; i + 1 < rows.length; i++) {
      for (let j = 0; j + 1 < rows[i].length; j++) {
        const corners: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]
        for (const [r, c] of corners) this.vertex(rows[r][c], normal[r][c], colour(r, c))
      }
    }
  }

  /** A round stem through `path`, `radius` thick at each point. */
  tube(path: Vector3[], radius: number[], sides: number, colour: (ring: number, side: number) => Color): void {
    const rings = path.map((p, i) => {
      const along = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize()
      const a = (Math.abs(along.y) > 0.9 ? v(1, 0, 0) : UP).clone().cross(along).normalize()
      const b = along.clone().cross(a)
      return Array.from({ length: sides }, (_, k) => {
        const t = (k / sides) * Math.PI * 2
        const n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t))
        return { n, p: p.clone().addScaledVector(n, radius[i]) }
      })
    })
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let k = 0; k < sides; k++) {
        const m = (k + 1) % sides
        const corners: [number, number][] = [[i, k], [i + 1, k], [i + 1, m], [i, k], [i + 1, m], [i, m]]
        for (const [r, s] of corners) this.vertex(rings[r][s].p, rings[r][s].n, colour(r, s))
      }
    }
  }

  triangle(a: Vector3, b: Vector3, c: Vector3, n: Vector3, colour: Color, tip: Color = colour): void {
    this.vertex(a, n, colour)
    this.vertex(b, n, colour)
    this.vertex(c, n, tip)
  }

  build(): BufferGeometry {
    const g = new BufferGeometry()
    for (const [name, data] of [['position', this.positions], ['normal', this.normals], ['color', this.colours]] as const) {
      g.setAttribute(name, new BufferAttribute(new Float32Array(data), 3))
    }
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}

/**
 * One material for every plant model. Leaves are seen from both sides but lit by the model's own normals: three would
 * flip them on the far side, which makes half the leaves on a tree black.
 */
export function plantMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.85 })
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')
    )
  }
  return m
}
