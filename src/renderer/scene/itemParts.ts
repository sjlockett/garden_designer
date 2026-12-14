import { BENCH_SEAT } from '../objects/items'
import type { itemLayout } from '../objects/ground'
import type { Item } from '../objects/types'
import type { Vec3 } from './objectInstances'

export type PartShape = 'box' | 'cylinder' | 'cone' | 'gable'
export type PartMaterial = 'wood' | 'paint' | 'roof' | 'glass' | 'metal' | 'fabric' | 'stone'
/** One unit shape placed in the world: `scale` sizes the unit shape, `rotationY` turns it about its centre. */
export type ItemPart = { shape: PartShape; material: PartMaterial; position: Vec3; rotationY: number; scale: Vec3 }

const BENCH_SLAT_COUNT = 4
const BENCH_SLAT_THICKNESS = 0.04
const BENCH_BACK_THICKNESS = 0.04
const BENCH_LEG_SIZE = 0.06

/**
 * The M4 bench: slats, back rest and legs, as wooden unit boxes (world space). The seat top is BENCH_SEAT above
 * the layout's base; each leg runs from its own ground up to the underside of the slats. Local x runs along the
 * width, local z across the depth (back rest at -z); world = rotation.y of θ.
 */
function benchParts(bench: Item, { baseY, supports }: ReturnType<typeof itemLayout>): ItemPart[] {
  const seatY = baseY + BENCH_SEAT
  const rotationY = (bench.rotation * Math.PI) / 180
  const cos = Math.cos(rotationY)
  const sin = Math.sin(rotationY)
  const toWorld = (lx: number, y: number, lz: number): Vec3 => ({
    x: bench.position.x + lx * cos + lz * sin,
    y,
    z: bench.position.z - lx * sin + lz * cos
  })
  const wood = (position: Vec3, scale: Vec3): ItemPart => ({ shape: 'box', material: 'wood', position, rotationY, scale })
  const slatDepth = (bench.depth - 0.1) / BENCH_SLAT_COUNT
  const slats = Array.from({ length: BENCH_SLAT_COUNT }, (_, i) =>
    wood(toWorld(0, seatY - BENCH_SLAT_THICKNESS / 2, -bench.depth / 2 + 0.05 + slatDepth * (i + 0.5)), {
      x: bench.width,
      y: BENCH_SLAT_THICKNESS,
      z: slatDepth * 0.85
    })
  )
  const backHeight = bench.height - BENCH_SEAT
  const back = wood(toWorld(0, seatY + backHeight / 2, -bench.depth / 2 + BENCH_BACK_THICKNESS / 2), {
    x: bench.width,
    y: backHeight,
    z: BENCH_BACK_THICKNESS
  })
  const legs = supports.map((l) => {
    const h = seatY - BENCH_SLAT_THICKNESS - l.groundY
    return wood({ x: l.p.x, y: l.groundY + h / 2, z: l.p.z }, { x: BENCH_LEG_SIZE, y: h, z: BENCH_LEG_SIZE })
  })
  return [...slats, back, ...legs]
}

/** The parts that draw `item` standing on `layout`. Only the bench is drawn so far; other types have no parts yet. */
export function itemParts(item: Item, layout: ReturnType<typeof itemLayout>): ItemPart[] {
  return item.type === 'bench' ? benchParts(item, layout) : []
}
