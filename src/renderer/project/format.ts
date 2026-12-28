import type { Area } from '../areas/types'
import type { Line } from '../lines/types'
import { SPECIES, SPECIES_IDS } from '../objects/species'
import type { GardenObject, ItemType, PlantForm, SpeciesId } from '../objects/types'
import type { Pond } from '../ponds/types'
import type { Design, GroundType, House, Opening, StepFlight, Terrace } from '../terrain/types'
import { openingsError } from '../house/house'
import { validPoints } from '../lines/lines'
import { isSimplePolygon, type Point } from '../plot/geometry'

const FORMAT = 'garden-designer'
/**
 * Version 2 added real plants (`species`); version 1 files read the same without it.
 * Raise this when the design’s shape changes, and upgrade files of the version before in `parseDesign`.
 */
export const FILE_VERSION = 2

export type ParsedDesign = { ok: true; design: Design } | { ok: false; reason: 'newer' | 'damaged' }

export function serialiseDesign(design: Design): string {
  return JSON.stringify({ format: FORMAT, version: FILE_VERSION, design }) + '\n'
}

/** Read a garden file's text. Everything is checked and rebuilt, so a design that comes back is safe to load. */
export function parseDesign(text: string): ParsedDesign {
  try {
    const file = record(JSON.parse(text.replace(/^\uFEFF/, '')))
    const version = file['version']
    if (file['format'] !== FORMAT || typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { ok: false, reason: 'damaged' }
    if (version > FILE_VERSION) return { ok: false, reason: 'newer' }
    return { ok: true, design: readDesign(record(file['design'])) }
  } catch {
    return { ok: false, reason: 'damaged' }
  }
}

type Fields = Record<string, unknown>

/** No garden is this many metres across; it keeps absurd numbers out of the drawing code. */
const HUGE = 10_000
const MAX_LIST = 20_000

const fail = (what: string): never => {
  throw new Error(`Not a valid garden: ${what}`)
}
function record(v: unknown): Fields {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Fields) : fail('object')
}
function list<T>(v: unknown, read: (f: Fields) => T): T[] {
  return Array.isArray(v) && v.length <= MAX_LIST ? v.map((x) => read(record(x))) : fail('list')
}
function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= HUGE ? v : fail('number')
}
function size(v: unknown): number {
  const n = num(v)
  return n > 0 ? n : fail('size')
}
function text(v: unknown): string {
  return typeof v === 'string' && v.length <= 1000 ? v : fail('text')
}
function flag(v: unknown): boolean {
  return typeof v === 'boolean' ? v : fail('flag')
}
/** Ids are a short prefix and a number; new ids count on from the highest. */
function id(v: unknown): string {
  return typeof v === 'string' && /^[a-z-]{1,10}\d{0,9}$/.test(v) ? v : fail('id')
}
function oneOf<T extends string>(v: unknown, options: Record<T, true>): T {
  return typeof v === 'string' && Object.hasOwn(options, v) ? (v as T) : fail('type')
}
function edge(v: unknown, outline: Point[]): number {
  const n = num(v)
  return Number.isInteger(n) && n >= 0 && n < outline.length ? n : fail('edge')
}
function uniqueIds<T extends { id: string }>(things: T[]): T[] {
  return new Set(things.map((t) => t.id)).size === things.length ? things : fail('repeated id')
}

const point = (f: Fields): Point => ({ x: num(f['x']), z: num(f['z']) })
function outline(v: unknown): Point[] {
  const points = list(v, point)
  return isSimplePolygon(points) ? points : fail('outline')
}

// Records, so that a type added to the design must be added here too.
const GROUND: Record<GroundType, true> = { lawn: true, gravel: true, soil: true, paving: true }
const SPECIES_KNOWN = Object.fromEntries(SPECIES_IDS.map((s) => [s, true])) as Record<SpeciesId, true>
const FORMS: Record<PlantForm, true> = { tree: true, shrub: true, perennial: true, grass: true, reeds: true, lily: true }
const ITEMS: Record<ItemType, true> = { bench: true, table: true, chair: true, lounger: true, parasol: true, shed: true, greenhouse: true, summerhouse: true, pergola: true }
const AREAS: Record<Area['type'], true> = { 'raised-bed': true, border: true, path: true, gravel: true, decking: true }
const LINES: Record<Line['type'], true> = { fence: true, wall: true, hedge: true }

function readDesign(f: Fields): Design {
  const boundary = outline(f['boundary'])
  const existing = record(f['existing'])
  return {
    boundary,
    groundType: oneOf(f['groundType'], GROUND),
    existing: { atHouse: num(existing['atHouse']), fall: num(existing['fall']) },
    terraces: uniqueTerraces(list(f['terraces'], readTerrace)),
    house: readHouse(record(f['house']), boundary),
    areas: uniqueIds(list(f['areas'], readArea)),
    ponds: uniqueIds(list(f['ponds'], readPond)),
    lines: uniqueIds(list(f['lines'], readLine)),
    objects: uniqueIds(list(f['objects'], readObject))
  }
}

function uniqueTerraces(terraces: Terrace[]): Terrace[] {
  uniqueIds(terraces.flatMap((t) => t.flights))
  return uniqueIds(terraces)
}

function readTerrace(f: Fields): Terrace {
  const shape = outline(f['outline'])
  const flight = (s: Fields): StepFlight => ({ id: id(s['id']), edgeIndex: edge(s['edgeIndex'], shape), offset: num(s['offset']), width: size(s['width']) })
  return { id: id(f['id']), name: text(f['name']), outline: shape, height: num(f['height']), surface: oneOf(f['surface'], GROUND), flights: list(f['flights'], flight) }
}

function readHouse(f: Fields, boundary: Point[]): House {
  const opening = (o: Fields): Opening => ({
    id: id(o['id']),
    kind: oneOf(o['kind'], { door: true, window: true }),
    offset: num(o['offset']),
    width: size(o['width']),
    height: size(o['height']),
    sill: num(o['sill'])
  })
  const house: House = {
    edgeIndex: edge(f['edgeIndex'], boundary),
    offset: num(f['offset']),
    width: size(f['width']),
    depth: size(f['depth']),
    height: size(f['height']),
    openings: uniqueIds(list(f['openings'], opening))
  }
  return openingsError(house) === null ? house : fail('openings')
}

function readArea(f: Fields): Area {
  const base = { id: id(f['id']), name: text(f['name']), outline: outline(f['outline']) }
  const type = oneOf(f['type'], AREAS)
  if (type !== 'raised-bed') return { ...base, type }
  return { ...base, type, height: size(f['height']), material: oneOf(f['material'], { timber: true, brick: true, sleeper: true }) }
}

function readPond(f: Fields): Pond {
  return { id: id(f['id']), name: text(f['name']), outline: outline(f['outline']), depth: size(f['depth']), edging: oneOf(f['edging'], { stone: true, decking: true, liner: true }) }
}

function readLine(f: Fields): Line {
  const points = list(f['points'], point)
  const closed = flag(f['closed'])
  if (!validPoints(points, closed)) fail('line')
  const base = { id: id(f['id']), name: text(f['name']), points, closed, height: size(f['height']) }
  const type = oneOf(f['type'], LINES)
  if (type === 'fence') return { ...base, type, style: oneOf(f['style'], { panel: true, picket: true }) }
  if (type === 'wall') return { ...base, type, thickness: size(f['thickness']) }
  return { ...base, type, width: size(f['width']) }
}

function readObject(f: Fields): GardenObject {
  const base = { id: id(f['id']), name: text(f['name']), position: point(record(f['position'])), height: size(f['height']) }
  if (oneOf(f['kind'], { plant: true, item: true }) === 'plant') {
    const spread = size(f['spread'])
    if (f['species'] === undefined) return { ...base, kind: 'plant', form: oneOf(f['form'], FORMS), spread }
    const species = oneOf(f['species'], SPECIES_KNOWN)
    const { form, flat } = SPECIES[species]
    return { ...base, kind: 'plant', form, species, spread, ...(flat === undefined ? {} : { rotation: num(f['rotation']) }) }
  }
  return { ...base, kind: 'item', type: oneOf(f['type'], ITEMS), rotation: num(f['rotation']), width: size(f['width']), depth: size(f['depth']) }
}
