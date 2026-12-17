import { BENCH_SEAT, POST_SIZE, STRUCTURE_FLOOR } from '../objects/items'
import type { itemLayout } from '../objects/ground'
import type { Item, ItemType } from '../objects/types'
import type { Vec3 } from './objectInstances'

type Layout = ReturnType<typeof itemLayout>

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
function benchParts(bench: Item, { baseY, supports }: Layout): ItemPart[] {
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

type Support = Layout['supports'][number]

/**
 * Helpers for one item's parts. Local x runs along the width, local z across the depth (the front is -z); world is
 * local turned by the item's rotation, as for the bench. Every part turns with the item.
 */
function frame(item: Item) {
  const rotationY = (item.rotation * Math.PI) / 180
  const cos = Math.cos(rotationY)
  const sin = Math.sin(rotationY)
  const toWorld = (lx: number, y: number, lz: number): Vec3 => ({
    x: item.position.x + lx * cos + lz * sin,
    y,
    z: item.position.z - lx * sin + lz * cos
  })
  /** A part centred on local (lx, lz), running from y0 up to y1, sx along local x and sz along local z. */
  const part = (
    shape: PartShape,
    material: PartMaterial,
    lx: number,
    lz: number,
    y0: number,
    y1: number,
    sx: number,
    sz: number,
    turn = 0
  ): ItemPart => ({
    shape,
    material,
    position: toWorld(lx, (y0 + y1) / 2, lz),
    rotationY: rotationY + turn,
    scale: { x: sx, y: y1 - y0, z: sz }
  })
  const box = (material: PartMaterial, lx: number, lz: number, y0: number, y1: number, sx: number, sz: number) =>
    part('box', material, lx, lz, y0, y1, sx, sz)
  /** A square leg or post standing on its own support's ground, reaching up to `top`. */
  const upright = (shape: PartShape, material: PartMaterial, s: Support, top: number, size: number): ItemPart => ({
    shape,
    material,
    position: { x: s.p.x, y: (s.groundY + top) / 2, z: s.p.z },
    rotationY,
    scale: { x: size, y: top - s.groundY, z: size }
  })
  return { part, box, upright }
}

const LEG_SIZE = 0.05
const TOP_THICKNESS = 0.04

const TABLE_TOP = 0.75
/** A wooden top with its upper surface TABLE_TOP above the base, and 4 legs. Parts: top, 4 legs. */
function tableParts(t: Item, { baseY, supports }: Layout): ItemPart[] {
  const { box, upright } = frame(t)
  const top = baseY + TABLE_TOP
  const under = top - TOP_THICKNESS
  return [box('wood', 0, 0, under, top, t.width, t.depth), ...supports.map((s) => upright('box', 'wood', s, under, LEG_SIZE))]
}

const CHAIR_SEAT = 0.45
const CHAIR_BACK_TOP = 0.9
const CHAIR_BACK_THICKNESS = 0.04
/** A wooden seat CHAIR_SEAT above the base, a back rest at -z up to CHAIR_BACK_TOP, 4 legs. Parts: seat, back, 4 legs. */
function chairParts(c: Item, { baseY, supports }: Layout): ItemPart[] {
  const { box, upright } = frame(c)
  const seat = baseY + CHAIR_SEAT
  const under = seat - TOP_THICKNESS
  return [
    box('wood', 0, 0, under, seat, c.width, c.depth),
    box('wood', 0, -c.depth / 2 + CHAIR_BACK_THICKNESS / 2, seat, baseY + CHAIR_BACK_TOP, c.width, CHAIR_BACK_THICKNESS),
    ...supports.map((s) => upright('box', 'wood', s, under, LEG_SIZE))
  ]
}

const LOUNGER_FRAME_TOP = 0.4
const LOUNGER_FRAME_THICKNESS = 0.05
const LOUNGER_CUSHION = 0.06
const LOUNGER_BACK_THICKNESS = 0.1
const LOUNGER_BACK_RISE = 0.45
/**
 * A low wooden frame with its top LOUNGER_FRAME_TOP above the base, a fabric cushion on it, and a fabric back rest
 * standing upright at the -x end, LOUNGER_BACK_RISE above the cushion. Parts: frame, cushion, back, 4 legs.
 */
function loungerParts(l: Item, { baseY, supports }: Layout): ItemPart[] {
  const { box, upright } = frame(l)
  const top = baseY + LOUNGER_FRAME_TOP
  const under = top - LOUNGER_FRAME_THICKNESS
  const inset = 0.04
  return [
    box('wood', 0, 0, under, top, l.width, l.depth),
    box('fabric', 0, 0, top, top + LOUNGER_CUSHION, l.width - 2 * inset, l.depth - 2 * inset),
    box(
      'fabric',
      -l.width / 2 + LOUNGER_BACK_THICKNESS / 2,
      0,
      top,
      top + LOUNGER_CUSHION + LOUNGER_BACK_RISE,
      LOUNGER_BACK_THICKNESS,
      l.depth - 2 * inset
    ),
    ...supports.map((s) => upright('box', 'wood', s, under, LEG_SIZE))
  ]
}

const PARASOL_POLE = 0.05
const PARASOL_CANOPY_RISE = 0.5
const PARASOL_BASE = { diameter: 0.5, height: 0.08 }
/**
 * A metal pole standing on the ground at the centre, up into a level fabric cone canopy whose top is `height` above
 * the base and whose diameter is the width; a stone weight round the pole's foot. Parts: pole, canopy, weight.
 */
function parasolParts(p: Item, { baseY, supports }: Layout): ItemPart[] {
  const { part } = frame(p)
  const foot = supports[0].groundY
  const top = baseY + p.height
  return [
    part('cylinder', 'metal', 0, 0, foot, top - 0.05, PARASOL_POLE, PARASOL_POLE),
    part('cone', 'fabric', 0, 0, top - PARASOL_CANOPY_RISE, top, p.width, p.width),
    part('cylinder', 'stone', 0, 0, foot, foot + PARASOL_BASE.height, PARASOL_BASE.diameter, PARASOL_BASE.diameter)
  ]
}

const PERGOLA_BEAM = { height: 0.2, thickness: 0.08, overhang: 0.2 }
const PERGOLA_RAFTER = { count: 5, height: 0.15, thickness: 0.06, overhang: 0.2 }
/**
 * 4 wooden posts, each from its own ground up to `height` above the base; 2 beams along the width over the posts and
 * PERGOLA_RAFTER.count rafters across the depth, all level with their tops at the posts' tops. Parts: 4 posts, beams, rafters.
 */
function pergolaParts(g: Item, { baseY, supports }: Layout): ItemPart[] {
  const { box, upright } = frame(g)
  const top = baseY + g.height
  const inX = g.width / 2 - POST_SIZE / 2
  const inZ = g.depth / 2 - POST_SIZE / 2
  const beams = [-inZ, inZ].map((lz) =>
    box('wood', 0, lz, top - PERGOLA_BEAM.height, top, g.width + 2 * PERGOLA_BEAM.overhang, PERGOLA_BEAM.thickness)
  )
  const rafters = Array.from({ length: PERGOLA_RAFTER.count }, (_, i) =>
    box(
      'wood',
      -inX + (2 * inX * i) / (PERGOLA_RAFTER.count - 1),
      0,
      top - PERGOLA_RAFTER.height,
      top,
      PERGOLA_RAFTER.thickness,
      g.depth + 2 * PERGOLA_RAFTER.overhang
    )
  )
  return [...supports.map((s) => upright('box', 'wood', s, top, POST_SIZE)), ...beams, ...rafters]
}

const ROOF_PITCH = 0.3 // roof rise per metre of depth, capped at ROOF_MAX_SHARE of the height
const ROOF_MAX_SHARE = 0.35
const ROOF_EAVES = 0.15 // roof overhang beyond the front and back walls
const GABLE_DROP = 0.06 // the gable end infill stops this far below the ridge, so the roof covers it
const DOOR = { width: 0.8, widthShare: 0.4, height: 1.85, thickness: 0.03 }

/**
 * Levels shared by the shed, greenhouse and summerhouse: the floor top is STRUCTURE_FLOOR above the base, the ridge is
 * `height` above the floor, and the walls rise from the floor to the eaves. The stone plinth fills from the lowest
 * support's ground up to the floor.
 */
function structureLevels(s: Item, { baseY, supports }: Layout) {
  const floor = baseY + STRUCTURE_FLOOR
  const ridge = floor + s.height
  const eaves = ridge - Math.min(s.depth * ROOF_PITCH, s.height * ROOF_MAX_SHARE)
  const low = Math.min(...supports.map((g) => g.groundY))
  const doorHeight = Math.min(DOOR.height, eaves - floor - 0.1)
  const doorWidth = Math.min(DOOR.width, s.width * DOOR.widthShare)
  return { floor, ridge, eaves, low, doorHeight, doorWidth }
}

/**
 * A timber shed: plinth, wooden walls, wooden gable ends, a pitched roof with its ridge along the width, a painted
 * door on the front (-z) towards -x and a dark window inset towards +x. Parts: plinth, walls, gable ends, roof, door, window.
 */
function shedParts(s: Item, layout: Layout): ItemPart[] {
  const { part, box } = frame(s)
  const { floor, ridge, eaves, low, doorHeight, doorWidth } = structureLevels(s, layout)
  const front = -s.depth / 2 - DOOR.thickness / 2
  const windowWidth = Math.min(0.6, s.width * 0.3)
  const wall = eaves - floor
  return [
    box('stone', 0, 0, low, floor, s.width, s.depth),
    box('wood', 0, 0, floor, eaves, s.width, s.depth),
    part('gable', 'wood', 0, 0, eaves, ridge - GABLE_DROP, s.width + 0.02, s.depth),
    part('gable', 'roof', 0, 0, eaves, ridge, s.width, s.depth + 2 * ROOF_EAVES),
    box('paint', -s.width / 4, front, floor, floor + doorHeight, doorWidth, DOOR.thickness),
    // A dark pane standing just proud of the wall, so it reads as a window without see-through glass over the wood.
    box('metal', s.width / 4, -s.depth / 2 - 0.01, floor + wall * 0.5, floor + wall * 0.8, windowWidth, 0.02)
  ]
}

const GH_BAR = 0.05
/**
 * A greenhouse: plinth, glass walls and a glass pitched roof, held in a metal frame (corner posts, base and eaves
 * rails, gable posts, ridge bar, mullions), with a glass door in a metal frame in the middle of the -x gable end
 * (the ridge runs along the width, so the ends are at ±x). Parts: plinth, walls, roof, 4 corner posts, 2 base rails,
 * 2 eaves rails, 2 end rails, ridge bar, 2 gable posts, 4 mullions, door, 2 door jambs, door head.
 */
function greenhouseParts(g: Item, layout: Layout): ItemPart[] {
  const { part, box } = frame(g)
  const { floor, ridge, eaves, low, doorHeight } = structureLevels(g, layout)
  const inX = g.width / 2 - GH_BAR / 2
  const inZ = g.depth / 2 - GH_BAR / 2
  const bar = (lx: number, lz: number, y0: number, y1: number, sx: number, sz: number) =>
    box('metal', lx, lz, y0, y1, sx, sz)
  // The door spans part of the end wall, which is as wide as the greenhouse is deep.
  const doorWidth = Math.min(DOOR.width, g.depth * DOOR.widthShare)
  const end = -g.width / 2 - DOOR.thickness / 2
  const doorTop = floor + doorHeight
  return [
    box('stone', 0, 0, low, floor, g.width, g.depth),
    box('glass', 0, 0, floor, eaves, g.width, g.depth),
    part('gable', 'glass', 0, 0, eaves, ridge, g.width, g.depth + 0.06),
    ...[[-inX, -inZ], [inX, -inZ], [inX, inZ], [-inX, inZ]].map(([lx, lz]) => bar(lx, lz, floor, eaves, GH_BAR, GH_BAR)),
    ...[-inZ, inZ].map((lz) => bar(0, lz, floor, floor + GH_BAR, g.width, GH_BAR)),
    ...[-inZ, inZ].map((lz) => bar(0, lz, eaves - GH_BAR, eaves, g.width, GH_BAR)),
    ...[-inX, inX].map((lx) => bar(lx, 0, eaves - GH_BAR, eaves, GH_BAR, g.depth)),
    bar(0, 0, ridge - GH_BAR, ridge, g.width, GH_BAR),
    ...[-inX, inX].map((lx) => bar(lx, 0, eaves, ridge - GH_BAR, GH_BAR, GH_BAR)),
    ...[[-g.width / 6, -inZ], [g.width / 6, -inZ], [-g.width / 6, inZ], [g.width / 6, inZ]].map(([lx, lz]) =>
      bar(lx, lz, floor, eaves, GH_BAR, GH_BAR)
    ),
    box('glass', end, 0, floor, doorTop, DOOR.thickness, doorWidth),
    ...[-1, 1].map((k) => bar(end, k * (doorWidth / 2 + GH_BAR / 2), floor, doorTop, DOOR.thickness * 2, GH_BAR)),
    bar(end, 0, doorTop, doorTop + GH_BAR, DOOR.thickness * 2, doorWidth + 2 * GH_BAR)
  ]
}

const SH_WALL = 0.08
const SH_FRAME = 0.08
const SH_KICK = 0.45 // painted panel under the glass either side of the door
/**
 * A summerhouse: plinth, painted back and side walls, painted gable ends, a pitched roof, and a glazed front with a
 * painted frame (head rail, kick panels, door jambs and head, mullions) round a glass door in the middle.
 * Parts: plinth, back, 2 sides, gable ends, roof, front glass, head rail, 2 kick panels, 2 mullions, door, 2 jambs, door head.
 */
function summerhouseParts(h: Item, layout: Layout): ItemPart[] {
  const { part, box } = frame(h)
  const { floor, ridge, eaves, low, doorHeight, doorWidth } = structureLevels(h, layout)
  const innerHalf = h.width / 2 - SH_WALL
  const glassZ = -h.depth / 2 + SH_FRAME / 2
  const front = -h.depth / 2 - DOOR.thickness / 2
  const doorTop = floor + doorHeight
  const jambX = doorWidth / 2 + SH_FRAME / 2
  // Between a door jamb and a side wall: its width and its centre (on the +x side).
  const bayWidth = innerHalf - (doorWidth / 2 + SH_FRAME)
  const bayX = doorWidth / 2 + SH_FRAME + bayWidth / 2
  const paint = (lx: number, lz: number, y0: number, y1: number, sx: number, sz: number) => box('paint', lx, lz, y0, y1, sx, sz)
  return [
    box('stone', 0, 0, low, floor, h.width, h.depth),
    paint(0, h.depth / 2 - SH_WALL / 2, floor, eaves, h.width, SH_WALL),
    ...[-1, 1].map((k) => paint(k * (h.width / 2 - SH_WALL / 2), -SH_WALL / 2, floor, eaves, SH_WALL, h.depth - SH_WALL)),
    part('gable', 'paint', 0, 0, eaves, ridge - GABLE_DROP, h.width + 0.02, h.depth),
    part('gable', 'roof', 0, 0, eaves, ridge, h.width, h.depth + 2 * ROOF_EAVES),
    box('glass', 0, glassZ, floor, eaves - SH_FRAME, 2 * innerHalf, 0.02),
    paint(0, glassZ, eaves - SH_FRAME, eaves, 2 * innerHalf, SH_FRAME),
    ...[-1, 1].map((k) => paint(k * bayX, glassZ, floor, floor + SH_KICK, bayWidth, SH_FRAME)),
    ...[-1, 1].map((k) => paint(k * bayX, glassZ, floor + SH_KICK, eaves - SH_FRAME, SH_FRAME / 2, SH_FRAME)),
    box('glass', 0, front, floor, doorTop, doorWidth, DOOR.thickness),
    ...[-1, 1].map((k) => paint(k * jambX, front, floor, doorTop, SH_FRAME, DOOR.thickness * 2)),
    paint(0, front, doorTop, doorTop + SH_FRAME, doorWidth + 2 * SH_FRAME, DOOR.thickness * 2)
  ]
}

const PARTS: Record<ItemType, (item: Item, layout: Layout) => ItemPart[]> = {
  bench: benchParts,
  table: tableParts,
  chair: chairParts,
  lounger: loungerParts,
  parasol: parasolParts,
  shed: shedParts,
  greenhouse: greenhouseParts,
  summerhouse: summerhouseParts,
  pergola: pergolaParts
}

/**
 * The parts that draw `item` standing on `layout`, in world space. How many parts there are, and each part's shape
 * and material, depend only on the item's type (never its size or the ground), so they batch the same way always.
 *
 * Unit shapes (ItemsMesh draws them; `scale` stretches each, `position` is its centre, `rotationY` turns it about y):
 * - box: 1 x 1 x 1, centred on the origin.
 * - cylinder: diameter 1, height 1 (along y), centred on the origin.
 * - cone: base diameter 1, height 1, centred on the origin, so the base is at y -0.5 and the apex at y +0.5.
 * - gable: a triangular prism 1 wide (x), 1 tall (y), 1 deep (z), centred on the origin: its base is the rectangle
 *   at y -0.5 spanning z -0.5 … 0.5 and its ridge runs along x at y +0.5, z 0.
 * So for every shape the part's bottom is position.y - scale.y / 2 and its top position.y + scale.y / 2.
 */
export function itemParts(item: Item, layout: Layout): ItemPart[] {
  return PARTS[item.type](item, layout)
}

export type BatchKey = `${PartShape}/${PartMaterial}`
/** All parts of one shape and material, in item order; `owners[i]` is part i's item, `ranges` each item's [start, count]. */
export type PartBatch = { parts: ItemPart[]; owners: string[]; ranges: Map<string, [start: number, count: number]> }

/**
 * Groups every item's parts by `${shape}/${material}`, keeping items in order, so each item's parts of one key sit
 * together in that batch at the range recorded for it.
 */
export function batchParts(entries: { id: string; parts: ItemPart[] }[]): Map<BatchKey, PartBatch> {
  const batches = new Map<BatchKey, PartBatch>()
  for (const { id, parts } of entries)
    for (const p of parts) {
      const key: BatchKey = `${p.shape}/${p.material}`
      let b = batches.get(key)
      if (b === undefined) {
        b = { parts: [], owners: [], ranges: new Map() }
        batches.set(key, b)
      }
      const range = b.ranges.get(id)
      if (range === undefined) b.ranges.set(id, [b.parts.length, 1])
      else range[1]++
      b.parts.push(p)
      b.owners.push(id)
    }
  return batches
}

/**
 * Which instance ranges a batch must rewrite: the item version of `instancesToRewrite`. When only the drag or rotate
 * override changed (`inputsUnchanged`), just the previously and the newly overridden items' ranges are; otherwise all.
 */
export function rangesToRewrite(
  inputsUnchanged: boolean,
  ranges: ReadonlyMap<string, [number, number]>,
  prevId: string | null,
  nextId: string | null
): 'all' | [number, number][] {
  if (!inputsUnchanged) return 'all'
  const out: [number, number][] = []
  for (const id of new Set([prevId, nextId])) {
    const r = id === null ? undefined : ranges.get(id)
    if (r !== undefined) out.push(r)
  }
  return out.sort((a, b) => a[0] - b[0])
}
