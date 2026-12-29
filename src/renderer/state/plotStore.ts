import { create } from 'zustand'
import { addPoint, closeError, removeLastPoint, startDraw, tryClose, type DrawError, type DrawState } from '../plot/draw'
import { isUprightRectangle, bounds, EPS, edgeLengths, rectangle, setEdgeLength, snapPoint, type Point } from '../plot/geometry'
import { fitHouseToEdge, houseForNewBoundary, defaultHouse, newOpening, openingsError, openingTooHigh } from '../house/house'
import { newTerrace, terraceError, terracesOutside, type TerraceError } from '../terrain/terraces'
import type { CatalogueId, GardenObject, Item, Plant } from '../objects/types'
import { AREA_LABELS, BED_HEIGHT_LIMITS, movedOutline, newArea } from '../areas/areas'
import { areaConflictMessage, areaConflicts, areasOutside, moveAreaBy } from '../areas/rules'
import type { Area, AreaType, RaisedBed } from '../areas/types'
import { LINE_LABELS, newLine, patchedLine, validPoints, withSegmentLength } from '../lines/lines'
import { lineConflictMessage, lineConflicts, linesOutside } from '../lines/rules'
import type { Line, LinePatch, LineType } from '../lines/types'
import { edgingWidth, newPond, POND_DEPTH_LIMITS } from '../ponds/ponds'
import { movedPond, plantsIn, plantsLost, pondConflictMessage, pondConflicts, pondsOutside } from '../ponds/rules'
import type { Pond } from '../ponds/types'
import type { TapePoint } from '../measure/tape'
import { catalogueIdOf, isPlant, labelOf, newObjectFor } from '../objects/catalogue'
import { canTurn, PLANT_LIMITS } from '../objects/plant'
import { ITEM_SPECS } from '../objects/items'
import {
  conflictMessage,
  conflicts,
  duplicateSpot,
  footprintsOf,
  nearestFree,
  noWorse,
  objectsOutside,
  overlappedItemType,
  type Conflict
} from '../objects/placement'
import { areasInTheWayFor, edgesFor, inTheWayFor, linesInTheWayFor, pondsInTheWayFor } from '../objects/derived'
import { emptyHistory, record, redo as redoStep, undo as undoStep, type History } from './history'
import type { Design, ExistingGround, GroundType, House, Opening, StepFlight, Terrace } from '../terrain/types'

export type { GroundType }
export type Mode = 'select' | 'draw-plot' | 'draw-terrace' | 'draw-area' | 'draw-line' | 'draw-pond' | 'place' | 'measure'
/** True while an outline or line (the plot, a terrace, an area, a pond, a fence, wall or hedge) is being drawn. */
export const isDrawing = (mode: Mode): boolean => mode === 'draw-plot' || mode === 'draw-terrace' || mode === 'draw-area' || mode === 'draw-line' || mode === 'draw-pond'
/** Drawing something that is refused with a notice, which the next drawing action clears. */
const drawsWithNotice = (mode: Mode): boolean => mode === 'draw-area' || mode === 'draw-line' || mode === 'draw-pond'
export type View = 'orbit' | 'top' | 'walk'
/** Where the orbit camera was, saved on entering walk mode so leaving restores it. */
export type OrbitPose = { position: [number, number, number]; target: [number, number, number] }

const FLIGHT_WIDTH = 1.2

export type PlotData = {
  boundary: Point[]
  groundType: GroundType
  snapStep: number
  mode: Mode
  draft: DrawState | null
  /** Why the last attempt to finish the outline failed; cleared by the next drawing action. */
  drawError: DrawError | TerraceError | null
  view: View
  /** The view walk mode was entered from, restored by leaveWalk. */
  walkReturnView: 'orbit' | 'top'
  savedOrbit: OrbitPose | null
  existing: ExistingGround
  terraces: Terrace[]
  house: House
  areas: Area[]
  ponds: Pond[]
  lines: Line[]
  objects: GardenObject[]
  /** At most one of the six selections is set. */
  selectedTerraceId: string | null
  selectedAreaId: string | null
  selectedLineId: string | null
  selectedPondId: string | null
  selectedObjectId: string | null
  /** A door or window of the house. */
  selectedOpeningId: string | null
  /** The kind of area being drawn in draw-area mode. */
  drawAreaType: AreaType | null
  /** The kind of line being drawn in draw-line mode. */
  drawLineType: LineType | null
  /** What a click adds in place mode. */
  placeId: CatalogueId | null
  /** The ends of the tape in measure mode: none, the first, or both. Never saved, and not part of undo. */
  tape: TapePoint[]
  /** The last refusal message for the panel; cleared by the next successful design edit. */
  notice: string | null
  /** A new boundary waiting for confirmation because it would remove terraces, areas, ponds, lines or objects (by name). */
  pendingBoundary: { boundary: Point[]; removes: string[]; replaces: boolean } | null
  /** Undo and redo snapshots of the design. */
  history: History
  /** True while a handle drag is in progress; undo and redo wait for it to finish. */
  dragging: boolean
}

export type PlotActions = {
  setRectangle(width: number, length: number): void
  /** Returns false (and changes nothing) if the new length is invalid or would strand a terrace or the house. */
  setEdgeLength(index: number, length: number): boolean
  setGroundType(type: GroundType): void
  setSnapStep(step: number): void
  startDrawing(): void
  cancelDrawing(): void
  /** Add a (snapped) point; closes the outline when clicking near the first point. */
  drawClick(p: Point): void
  drawUndoPoint(): void
  /** Close the outline from the current points. Returns false if they are not a valid shape. */
  finishDrawing(): boolean
  toggleView(): void
  /** Start walking (stopping placing or measuring). Refused (false) while drawing, while a boundary change awaits confirmation, or when already walking. */
  enterWalk(): boolean
  leaveWalk(): void
  saveOrbitPose(pose: OrbitPose): void
  /** The saved orbit pose, cleared as it is taken. */
  takeOrbitPose(): OrbitPose | null

  confirmBoundary(): void
  cancelBoundary(): void

  setExistingGround(patch: Partial<ExistingGround>): void

  setNotice(text: string | null): void

  startTerrace(): void
  selectTerrace(id: string | null): void
  /** `group`: consecutive updates with the same key (e.g. typing a name) make one undo step. */
  updateTerrace(id: string, patch: Partial<Pick<Terrace, 'name' | 'height' | 'surface'>>, group?: string): void
  setTerraceOutline(id: string, outline: Point[]): TerraceError | null
  setTerraceEdgeLength(id: string, index: number, length: number): boolean
  deleteTerrace(id: string): void

  /** Start drawing an area of `type`. Refused while walking; replaces any other drawing or placing. */
  startArea(type: AreaType): void
  selectArea(id: string | null): void
  /**
   * The area edits below are accepted when the area gains no new conflict (one already in the way may stay so);
   * otherwise false, with a notice.
   */
  setAreaOutline(id: string, outline: Point[]): boolean
  setAreaEdgeLength(id: string, index: number, length: number): boolean
  /** Move an area by `delta` (not snapped); a bed takes the plants inside it along, in the same undo step. */
  moveArea(id: string, delta: Point): boolean
  /** Raised beds only; the height must be within BED_HEIGHT_LIMITS. */
  updateArea(id: string, patch: Partial<Pick<RaisedBed, 'height' | 'material'>>): boolean
  /** Rename an area; consecutive renames of the same area make one undo step. */
  renameArea(id: string, name: string): void
  /** Copy the area, without its plants, to the nearest free spot and select the copy; false with a notice if there is none. */
  duplicateArea(id: string): boolean
  deleteArea(id: string): void

  /** Start drawing a fence, garden wall or hedge. Refused while walking; replaces any other drawing or placing. */
  startLine(type: LineType): void
  selectLine(id: string | null): void
  /** The line edits below are accepted when the line gains no new conflict; otherwise false, with a notice for a conflict. */
  setLinePoints(id: string, points: Point[]): boolean
  setLineEdgeLength(id: string, index: number, length: number): boolean
  /** Move a line by `delta` (not snapped). */
  moveLine(id: string, delta: Point): boolean
  /** Change a line's sizes or style, each within LINE_LIMITS. */
  updateLine(id: string, patch: LinePatch): boolean
  /** Rename a line; consecutive renames of the same line make one undo step. */
  renameLine(id: string, name: string): void
  /** Copy the line to the nearest free spot and select the copy; false with a notice if there is none. */
  duplicateLine(id: string): boolean
  deleteLine(id: string): void

  /** Start drawing a pond. Refused while walking; replaces any other drawing or placing. */
  startPond(): void
  selectPond(id: string | null): void
  /**
   * The pond edits below are accepted when the pond gains no new conflict and none of its plants would be left dry or
   * too deep; otherwise false, with a notice.
   */
  setPondOutline(id: string, outline: Point[]): boolean
  setPondEdgeLength(id: string, index: number, length: number): boolean
  /** Move a pond by `delta` (not snapped), taking the plants in it along, in one undo step. */
  movePond(id: string, delta: Point): boolean
  /** The depth must be within POND_DEPTH_LIMITS. */
  updatePond(id: string, patch: Partial<Pick<Pond, 'depth' | 'edging'>>): boolean
  /** Rename a pond; consecutive renames of the same pond make one undo step. */
  renamePond(id: string, name: string): void
  /** Copy the pond, without its plants, to the nearest free spot and select the copy; false with a notice if there is none. */
  duplicatePond(id: string): boolean
  /** Delete a pond and the reeds and lilies in it. */
  deletePond(id: string): void

  addFlight(terraceId: string, edgeIndex: number): void
  updateFlight(terraceId: string, flightId: string, patch: Partial<Pick<StepFlight, 'offset' | 'width'>>): void
  removeFlight(terraceId: string, flightId: string): void

  setHouse(patch: Partial<Pick<House, 'edgeIndex' | 'offset' | 'width' | 'depth' | 'height'>>): boolean
  /** Add a door or window in the first free space and select it; false with a notice if the wall is full. */
  addOpening(kind: Opening['kind']): boolean
  updateOpening(id: string, patch: Partial<Pick<Opening, 'offset' | 'width' | 'height' | 'sill'>>): boolean
  /** Refused, with a notice, for the last door. */
  removeOpening(id: string): boolean
  selectOpening(id: string | null): void

  /** Get the tape measure out, clearing the selection. Refused (false) while drawing, walking, dragging or confirming a boundary. */
  startMeasure(): boolean
  stopMeasure(): void
  /** Put down the next end of the tape; with both ends down, start a new measurement. */
  measureClick(p: TapePoint): void
  clearTape(): void

  /** Enter place mode for catalogue `id`. Refused while drawing, walking or confirming a boundary; clears both selections. */
  startPlacing(id: CatalogueId): void
  stopPlacing(): void
  /** Add an object of the place kind at the snapped point. Refused (false, with a notice) on a conflict; stays in place mode. */
  placeObject(p: Point): boolean
  /** Add an object of `id` at the snapped point, from a catalogue drag, and select it. Refused (false) while drawing, walking or confirming a boundary, and (false, with a notice) on a conflict; the mode is unchanged. */
  dropObject(id: CatalogueId, p: Point): boolean
  selectObject(id: string | null): void
  /**
   * The edits below are accepted when the object gains no new conflict (an object already in the way may stay so)
   * and its values are within limits; otherwise false, with a notice for a conflict.
   * `snap` (default true) snaps the point; typed positions pass `{ snap: false }`.
   */
  moveObject(id: string, p: Point, opts?: { snap?: boolean }): boolean
  /** Turns an item or a flat plant. */
  setRotation(id: string, degrees: number): boolean
  updatePlant(id: string, patch: Partial<Pick<Plant, 'height' | 'spread' | 'form'>>): boolean
  /** Only the sizes the item's spec lists as editable, each within its range; a round item keeps depth = width. */
  updateItem(id: string, patch: Partial<Pick<Item, 'width' | 'depth' | 'height'>>): boolean
  /** Copy the object to the nearest free spot and select the copy; false with a notice if there is none. */
  duplicateObject(id: string): boolean
  deleteObject(id: string): void
  /** Rename an object; consecutive renames of the same object make one undo step. */
  renameObject(id: string, name: string): void

  /**
   * Replace the whole design (a file load, the stress test): clears history, selections, mode, draft, notice and any
   * pending boundary, and moves the id counters past the highest id in `d` so new objects never collide.
   */
  loadDesign(d: Design): void

  /** Step back one design change. Refused (false) while drawing, confirming a boundary, dragging or walking. */
  undo(): boolean
  /** Reapply the last undone change; refused in the same situations as undo. */
  redo(): boolean
  canUndo(): boolean
  canRedo(): boolean
  setDragging(on: boolean): void
  /** Close the current edit group (e.g. on leaving the name field) so the next edit is a new undo step. */
  endGroup(): void
}

export type PlotStore = PlotData & PlotActions

const NO_SELECTION = { selectedTerraceId: null, selectedAreaId: null, selectedLineId: null, selectedPondId: null, selectedObjectId: null, selectedOpeningId: null } as const

export function initialPlotState(): PlotData {
  const boundary = rectangle(10, 8)
  return {
    boundary,
    groundType: 'lawn',
    snapStep: 0.5,
    mode: 'select',
    draft: null,
    drawError: null,
    view: 'orbit',
    walkReturnView: 'orbit',
    savedOrbit: null,
    existing: { atHouse: -0.15, fall: 0 },
    terraces: [],
    house: defaultHouse(boundary),
    areas: [],
    ponds: [],
    lines: [],
    objects: [],
    ...NO_SELECTION,
    drawAreaType: null,
    drawLineType: null,
    placeId: null,
    tape: [],
    notice: null,
    pendingBoundary: null,
    history: emptyHistory(),
    dragging: false
  }
}

export function designOf(s: PlotData): Design {
  return { boundary: s.boundary, groundType: s.groundType, existing: s.existing, terraces: s.terraces, house: s.house, areas: s.areas, ponds: s.ponds, lines: s.lines, objects: s.objects }
}

export const DESIGN_KEYS = ['boundary', 'groundType', 'existing', 'terraces', 'house', 'areas', 'ponds', 'lines', 'objects'] as const satisfies readonly (keyof Design)[]

const TERRAIN_KEYS = DESIGN_KEYS.filter((k) => k !== 'areas' && k !== 'ponds' && k !== 'lines' && k !== 'objects')

/** Whether applying `patch` would change any of `keys`' values (not just their identity); by default every design field. */
function changesDesign(s: PlotData, patch: Partial<PlotData>, keys: readonly (keyof Design)[] = DESIGN_KEYS): boolean {
  return keys.some((k) => k in patch && patch[k] !== s[k] && JSON.stringify(patch[k]) !== JSON.stringify(s[k]))
}

/** The history with its edit group closed; the same object if no group is open. */
function endedGroup(h: History): History {
  return h.lastGroup === null ? h : { ...h, lastGroup: null }
}

/** Undo and redo wait while a drawing, a boundary confirmation, a drag or a walk is in progress (placing is fine). */
function historyBlocked(s: PlotData): boolean {
  return isDrawing(s.mode) || s.pendingBoundary !== null || s.dragging || s.view === 'walk'
}

/**
 * The notice for what `after` newly puts in the way, or null: anything on a wall or flight after a terrain change, or
 * over water after an area change (a deck taken away). The sets come from the shared cache: `before` is the current
 * design, already computed by the scene or the previous edit.
 */
function inTheWayNotice(before: Design, after: Design, change: 'terrain' | 'areas'): string | null {
  const newly = (list: { id: string; name: string }[], idsOf: (d: Design) => Set<string>): string[] => {
    if (list.length === 0) return []
    const was = idsOf(before)
    const now = idsOf(after)
    return list.filter((x) => now.has(x.id) && !was.has(x.id)).map((x) => x.name)
  }
  const standing = [...newly(after.lines, linesInTheWayFor), ...newly(after.objects, inTheWayFor)]
  if (change === 'areas') return standing.length === 0 ? null : `Now over water: ${standing.join(', ')}.`
  const names = [...newly(after.areas, areasInTheWayFor), ...newly(after.ponds, pondsInTheWayFor), ...standing]
  if (names.length === 0) return null
  return `Now in the way of a wall or steps: ${names.join(', ')}.`
}

const inLimits = (v: number, [lo, hi]: readonly number[]): boolean => Number.isFinite(v) && v >= lo && v <= hi

/** The lowest `<prefix> n` not already used as a name in `named`. */
function freeNumber(named: { name: string }[], prefix: string): number {
  const taken = new Set(named.map((o) => o.name))
  let n = 1
  while (taken.has(`${prefix} ${n}`)) n++
  return n
}

let terraceCounter = 0
let flightCounter = 0
let plantCounter = 0
let itemCounter = 0
let areaCounter = 0
let lineCounter = 0
let pondCounter = 0

/** The highest number in ids of the form `<prefix><n>`, or 0. */
function highestId(ids: string[], prefix: string): number {
  let max = 0
  for (const id of ids) {
    if (!id.startsWith(prefix)) continue
    const n = Number(id.slice(prefix.length))
    if (Number.isInteger(n) && n > max) max = n
  }
  return max
}

export const usePlotStore = create<PlotStore>()((set, get) => {
  const idle = { mode: 'select', draft: null, drawError: null, placeId: null, drawAreaType: null, drawLineType: null, tape: [] as TapePoint[] } as const

  /**
   * A successful design edit: record an undo step if the design changes, apply it and clear any
   * earlier refusal notice. Consecutive edits sharing a `group` key make a single step.
   * An edit that newly puts things on a wall or flight, or over water, names them in the notice instead.
   * Do not call this per frame (e.g. during a drag): the no-op check JSON-compares every changed
   * design field. Drags should commit once on release.
   */
  const edit = (patch: Partial<PlotData>, group?: string) => {
    const s = get()
    const changes = changesDesign(s, patch)
    const history = changes ? record(s.history, designOf(s), group) : s.history
    const change = !changes ? null : changesDesign(s, patch, TERRAIN_KEYS) ? 'terrain' : 'areas' in patch && s.ponds.length > 0 ? 'areas' : null
    const notice = change === null ? null : inTheWayNotice(designOf(s), designOf({ ...s, ...patch }), change)
    // A measurement of the old design would be wrong.
    // Nothing changed: keep the very same design objects, so that the design still counts as saved.
    const same = changes ? {} : designOf(s)
    set({ ...(changes && s.tape.length > 0 ? { tape: [] } : {}), ...patch, ...same, history, notice })
  }

  /** Restore a design from history in a clean select mode, dropping a selection whose target vanished. */
  const restore = (step: ReturnType<typeof undoStep>): boolean => {
    if (!step) return false
    const { design, history } = step
    const { selectedTerraceId, selectedAreaId, selectedLineId, selectedPondId, selectedObjectId, selectedOpeningId } = get()
    const kept = (id: string | null, list: { id: string }[]) => (id !== null && list.some((x) => x.id === id) ? id : null)
    set({
      ...design,
      history,
      ...idle,
      notice: null,
      selectedTerraceId: kept(selectedTerraceId, design.terraces),
      selectedAreaId: kept(selectedAreaId, design.areas),
      selectedLineId: kept(selectedLineId, design.lines),
      selectedPondId: kept(selectedPondId, design.ponds),
      selectedObjectId: kept(selectedObjectId, design.objects),
      selectedOpeningId: kept(selectedOpeningId, design.house.openings)
    })
    return true
  }

  const applyBoundary = (boundary: Point[]) =>
    edit({ boundary, house: houseForNewBoundary(boundary, get().house), pendingBoundary: null, selectedOpeningId: null, ...idle })

  /** The terraces, areas, ponds (with the plants in them), lines and objects that `boundary` would leave outside. */
  const stranded = (boundary: Point[]): { id: string; name: string }[] => {
    const { terraces, areas, ponds, lines, objects } = get()
    const lost = pondsOutside(boundary, ponds)
    const gone = new Set([...lost.flatMap((o) => plantsIn(o, objects)), ...objectsOutside(boundary, objects)])
    return [...terracesOutside(boundary, terraces), ...areasOutside(boundary, areas), ...lost, ...linesOutside(boundary, lines), ...gone]
  }
  const strandedNames = (boundary: Point[]): string[] => stranded(boundary).map((x) => x.name)

  /** Apply the boundary now, or park it for confirmation if it would strand anything. */
  const proposeBoundary = (next: Point[], replaces = false) => {
    const removes = strandedNames(next)
    if (removes.length === 0 && !replaces) applyBoundary(next)
    else set({ pendingBoundary: { boundary: next, removes, replaces }, ...idle })
  }

  /** The refusal notice for conflict `c` of `o`, naming the overlapped item's type for an item conflict. */
  const conflictNotice = (design: Design, o: GardenObject, c: Conflict, ignoreId?: string): string =>
    conflictMessage(c, c === 'item' ? overlappedItemType(design, o, ignoreId) : undefined)

  /** A new object for catalogue `id` at `position`, with the next id and the lowest free name number. */
  const makeObject = (id: CatalogueId, position: Point): GardenObject => {
    const { objects } = get()
    const ids = new Set(objects.map((o) => o.id))
    const plant = isPlant(id)
    let objectId: string
    do objectId = plant ? `p${++plantCounter}` : `i${++itemCounter}`
    while (ids.has(objectId))
    return newObjectFor(id, objectId, freeNumber(objects, labelOf(id)), position)
  }

  /** Replace object `id` with `fn` of it, if the result gains no new conflict. */
  const changeObject = (id: string, fn: (o: GardenObject) => GardenObject | null): boolean => {
    const s = get()
    const current = s.objects.find((o) => o.id === id)
    const next = current && fn(current)
    if (!current || !next) return false
    const design = designOf(s)
    const edges = edgesFor(design)
    const footprints = footprintsOf(design, edges)
    const before = conflicts(design, edges, current, id, footprints)
    const after = conflicts(design, edges, next, id, footprints)
    if (!noWorse(before, after)) {
      set({ notice: conflictNotice(design, next, after.find((c) => !before.includes(c))!, id) })
      return false
    }
    edit({ objects: s.objects.map((o) => (o.id === id ? next : o)) })
    return true
  }

  const addTerrace = (outline: Point[]): boolean => {
    const design = designOf(get())
    const error = terraceError(design, outline)
    if (error) {
      set({ drawError: error })
      return false
    }
    const terrace = newTerrace(design, outline, `t${++terraceCounter}`)
    edit({ terraces: [...get().terraces, terrace], ...NO_SELECTION, selectedTerraceId: terrace.id, ...idle })
    return true
  }

  /** A new area of `type`, with the next id and the lowest free name number. */
  const makeArea = (type: AreaType, outline: Point[]): Area => {
    const { areas } = get()
    const ids = new Set(areas.map((a) => a.id))
    let id: string
    do id = `a${++areaCounter}`
    while (ids.has(id))
    return newArea(type, id, freeNumber(areas, AREA_LABELS[type]), outline)
  }

  /** Add the drawn outline as an area; refused (the drawing stays open, with a notice) if it can't lie there. */
  const addArea = (outline: Point[]): boolean => {
    const s = get()
    if (s.drawAreaType === null) return false
    const area = makeArea(s.drawAreaType, outline)
    const design = designOf(s)
    const found = areaConflicts(design, edgesFor(design), area)
    if (found.length > 0) {
      set({ notice: areaConflictMessage(design, area, found[0]) })
      return false
    }
    edit({ areas: [...s.areas, area], ...NO_SELECTION, selectedAreaId: area.id, ...idle })
    return true
  }

  /** Replace area `id` with `fn` of it, if the result gains no new conflict. */
  const changeArea = (id: string, fn: (a: Area) => Area | null): boolean => {
    const s = get()
    const current = s.areas.find((a) => a.id === id)
    const next = current && fn(current)
    if (!current || !next) return false
    const design = designOf(s)
    const edges = edgesFor(design)
    const before = areaConflicts(design, edges, current, id)
    const gained = areaConflicts(design, edges, next, id).find((c) => !before.includes(c))
    if (gained !== undefined) {
      set({ notice: areaConflictMessage(design, next, gained, id) })
      return false
    }
    edit({ areas: s.areas.map((a) => (a.id === id ? next : a)) })
    return true
  }

  /** A new line of `type`, with the next id and the lowest free name number. */
  const makeLine = (type: LineType, points: Point[], closed: boolean): Line => {
    const { lines } = get()
    const ids = new Set(lines.map((l) => l.id))
    let id: string
    do id = `l${++lineCounter}`
    while (ids.has(id))
    return newLine(type, id, freeNumber(lines, LINE_LABELS[type]), points, closed)
  }

  /** Add the drawn points as a line; refused (the drawing stays open, with a notice) if it can't stand there. */
  const addLine = (points: Point[], closed: boolean): boolean => {
    const s = get()
    if (s.drawLineType === null) return false
    const line = makeLine(s.drawLineType, points, closed)
    const design = designOf(s)
    const found = lineConflicts(design, edgesFor(design), line)
    if (found.length > 0) {
      set({ notice: lineConflictMessage(design, line, found[0]) })
      return false
    }
    edit({ lines: [...s.lines, line], ...NO_SELECTION, selectedLineId: line.id, ...idle })
    return true
  }

  /** Replace line `id` with `fn` of it, if the result gains no new conflict. */
  const changeLine = (id: string, fn: (l: Line) => Line | null): boolean => {
    const s = get()
    const current = s.lines.find((l) => l.id === id)
    const next = current && fn(current)
    if (!current || !next) return false
    const design = designOf(s)
    const edges = edgesFor(design)
    const before = lineConflicts(design, edges, current)
    const gained = lineConflicts(design, edges, next).find((c) => !before.includes(c))
    if (gained !== undefined) {
      set({ notice: lineConflictMessage(design, next, gained) })
      return false
    }
    edit({ lines: s.lines.map((l) => (l.id === id ? next : l)) })
    return true
  }

  /** A new pond with the next id and the lowest free name number. */
  const makePond = (outline: Point[]): Pond => {
    const { ponds } = get()
    const ids = new Set(ponds.map((o) => o.id))
    let id: string
    do id = `o${++pondCounter}`
    while (ids.has(id))
    return newPond(id, freeNumber(ponds, 'Pond'), outline)
  }

  /** Add the drawn outline as a pond; refused (the drawing stays open, with a notice) if it can't lie there. */
  const addPond = (outline: Point[]): boolean => {
    const s = get()
    const pond = makePond(outline)
    const design = designOf(s)
    const found = pondConflicts(design, edgesFor(design), pond)
    if (found.length > 0) {
      set({ notice: pondConflictMessage(design, pond, found[0]) })
      return false
    }
    edit({ ponds: [...s.ponds, pond], ...NO_SELECTION, selectedPondId: pond.id, ...idle })
    return true
  }

  /** The notice for the first conflict `next` has that `current` doesn't, or null. */
  const pondGains = (design: Design, current: Pond, next: Pond): string | null => {
    const edges = edgesFor(design)
    const before = pondConflicts(design, edges, current, current.id)
    const gained = pondConflicts(design, edges, next, current.id).find((c) => !before.includes(c))
    return gained === undefined ? null : pondConflictMessage(design, next, gained, current.id)
  }

  /** Replace pond `id` with `fn` of it, if the result gains no new conflict and keeps its plants growing. */
  const changePond = (id: string, fn: (o: Pond) => Pond | null): boolean => {
    const s = get()
    const current = s.ponds.find((o) => o.id === id)
    const next = current && fn(current)
    if (!current || !next) return false
    const design = designOf(s)
    const notice = pondGains(design, current, next) ?? plantsLost(design, edgesFor(design), current, next)
    if (notice !== null) {
      set({ notice })
      return false
    }
    edit({ ponds: s.ponds.map((o) => (o.id === id ? next : o)) })
    return true
  }

  /** Try to finish the shape being drawn; false (the drawing stays open) if it is refused. */
  const addClosed = (mode: Mode, closed: Point[]): boolean => {
    if (mode === 'draw-area') return addArea(closed)
    if (mode === 'draw-pond') return addPond(closed)
    return mode === 'draw-line' ? addLine(closed, true) : addTerrace(closed)
  }

  const mapTerrace = (id: string, fn: (t: Terrace) => Terrace, group?: string) =>
    edit({ terraces: get().terraces.map((t) => (t.id === id ? fn(t) : t)) }, group)

  return {
    ...initialPlotState(),

    setRectangle(width, length) {
      // One rectangle for another is easily put back; a drawn shape took work, so ask first.
      if (width > 0 && length > 0) proposeBoundary(rectangle(width, length), !isUprightRectangle(get().boundary))
    },

    setEdgeLength(index, length) {
      const { boundary, house } = get()
      const next = setEdgeLength(boundary, index, length)
      if (!next) return false
      const outside = strandedNames(next)
      if (outside.length > 0) {
        set({ notice: `Edge change refused: it would leave ${outside.join(', ')} outside the plot.` })
        return false
      }
      const fitted = fitHouseToEdge(house, edgeLengths(next)[house.edgeIndex])
      if (!fitted) {
        set({ notice: 'Edge change refused: the house openings would no longer fit.' })
        return false
      }
      edit({ boundary: next, house: fitted })
      return true
    },

    setGroundType: (groundType) => edit({ groundType }),
    setSnapStep: (snapStep) => set({ snapStep }),

    startDrawing: () =>
      set({ ...idle, mode: 'draw-plot', draft: startDraw(), pendingBoundary: null, selectedAreaId: null, selectedLineId: null, selectedPondId: null, selectedObjectId: null, selectedOpeningId: null }),
    cancelDrawing: () => set({ ...idle, ...(drawsWithNotice(get().mode) ? { notice: null } : {}) }),

    drawClick(p) {
      const { mode, draft, snapStep } = get()
      if (!isDrawing(mode) || !draft) return
      if (drawsWithNotice(mode)) set({ notice: null })
      const { state, closed, error } = addPoint(draft, snapPoint(p, snapStep))
      if (!closed) set({ draft: state, drawError: error })
      else if (mode === 'draw-plot') proposeBoundary(closed)
      else if (!addClosed(mode, closed)) set({ draft: state })
    },

    drawUndoPoint() {
      const { draft, mode } = get()
      if (draft) set({ draft: removeLastPoint(draft), drawError: null, ...(drawsWithNotice(mode) ? { notice: null } : {}) })
    },

    finishDrawing() {
      const { draft, mode } = get()
      if (!draft) return false
      if (mode === 'draw-line') {
        if (validPoints(draft.points, false)) return addLine(draft.points, false)
        set({ drawError: 'too-few-points' })
        return false
      }
      const closed = tryClose(draft)
      if (!closed) {
        set({ drawError: closeError(draft) })
        return false
      }
      if (mode !== 'draw-plot') return addClosed(mode, closed)
      proposeBoundary(closed)
      return true
    },

    toggleView() {
      const { view } = get()
      if (view !== 'walk') set({ view: view === 'orbit' ? 'top' : 'orbit' })
    },

    enterWalk() {
      const { mode, pendingBoundary, view } = get()
      if (isDrawing(mode) || pendingBoundary !== null || view === 'walk') return false
      set({ ...idle, walkReturnView: view, view: 'walk' })
      return true
    },

    leaveWalk() {
      if (get().view === 'walk') set({ view: get().walkReturnView })
    },

    saveOrbitPose: (savedOrbit) => set({ savedOrbit }),

    takeOrbitPose() {
      const pose = get().savedOrbit
      if (pose !== null) set({ savedOrbit: null })
      return pose
    },

    confirmBoundary() {
      const { pendingBoundary, terraces, areas, ponds, lines, objects, selectedTerraceId, selectedAreaId, selectedLineId, selectedPondId, selectedObjectId, house } = get()
      if (!pendingBoundary) return
      const { boundary } = pendingBoundary
      const removed = new Set(stranded(boundary).map((x) => x.id))
      const kept = (id: string | null) => (id !== null && removed.has(id) ? null : id)
      edit({
        boundary,
        house: houseForNewBoundary(boundary, house),
        terraces: terraces.filter((t) => !removed.has(t.id)),
        areas: areas.filter((a) => !removed.has(a.id)),
        ponds: ponds.filter((o) => !removed.has(o.id)),
        lines: lines.filter((l) => !removed.has(l.id)),
        objects: objects.filter((o) => !removed.has(o.id)),
        selectedTerraceId: kept(selectedTerraceId),
        selectedAreaId: kept(selectedAreaId),
        selectedLineId: kept(selectedLineId),
        selectedPondId: kept(selectedPondId),
        selectedObjectId: kept(selectedObjectId),
        selectedOpeningId: null,
        pendingBoundary: null,
        ...idle
      })
    },

    cancelBoundary: () => set({ pendingBoundary: null }),

    setExistingGround: (patch) => edit({ existing: { ...get().existing, ...patch } }),

    setNotice: (notice) => set({ notice }),

    startTerrace: () =>
      set({ ...idle, mode: 'draw-terrace', draft: startDraw(), pendingBoundary: null, selectedAreaId: null, selectedLineId: null, selectedPondId: null, selectedObjectId: null, selectedOpeningId: null }),
    selectTerrace: (selectedTerraceId) => set({ ...NO_SELECTION, selectedTerraceId, history: endedGroup(get().history) }),
    updateTerrace: (id, patch, group) => mapTerrace(id, (t) => ({ ...t, ...patch }), group),

    setTerraceOutline(id, outline) {
      const terrace = get().terraces.find((t) => t.id === id)
      if (!terrace || outline.length !== terrace.outline.length) return 'invalid-shape'
      const error = terraceError(designOf(get()), outline, id)
      if (error) return error
      mapTerrace(id, (t) => ({ ...t, outline }))
      return null
    },

    setTerraceEdgeLength(id, index, length) {
      const terrace = get().terraces.find((t) => t.id === id)
      if (!terrace) return false
      const next = setEdgeLength(terrace.outline, index, length)
      if (!next) return false
      return get().setTerraceOutline(id, next) === null
    },

    deleteTerrace(id) {
      const { terraces, selectedTerraceId } = get()
      edit({
        terraces: terraces.filter((t) => t.id !== id),
        selectedTerraceId: selectedTerraceId === id ? null : selectedTerraceId
      })
    },

    startArea(type) {
      if (get().view === 'walk') return
      set({
        ...idle,
        ...NO_SELECTION,
        mode: 'draw-area',
        drawAreaType: type,
        draft: startDraw(),
        pendingBoundary: null,
        notice: null,
        history: endedGroup(get().history)
      })
    },

    selectArea: (id) =>
      set({
        ...NO_SELECTION,
        selectedAreaId: id !== null && get().areas.some((a) => a.id === id) ? id : null,
        history: endedGroup(get().history)
      }),

    setAreaOutline: (id, outline) =>
      changeArea(id, (a) => (outline.length === a.outline.length ? { ...a, outline } : null)),

    setAreaEdgeLength(id, index, length) {
      return changeArea(id, (a) => {
        const outline = setEdgeLength(a.outline, index, length)
        return outline && { ...a, outline }
      })
    },

    moveArea(id, delta) {
      const s = get()
      const area = s.areas.find((a) => a.id === id)
      if (!area || !Number.isFinite(delta.x) || !Number.isFinite(delta.z)) return false
      const design = designOf(s)
      const result = moveAreaBy(design, edgesFor(design), area, delta)
      if (result.ok) {
        edit({ areas: result.areas, objects: result.objects })
        return true
      }
      const notice =
        'area' in result
          ? areaConflictMessage(design, result.area, result.conflict, id)
          : `${result.plant.name}: ${conflictNotice(design, result.plant, result.conflict, result.plant.id)}`
      set({ notice })
      return false
    },

    updateArea(id, patch) {
      return changeArea(id, (a) => {
        if (a.type !== 'raised-bed') return null
        const next = { ...a, ...patch }
        return inLimits(next.height, BED_HEIGHT_LIMITS) ? next : null
      })
    },

    renameArea(id, name) {
      const { areas } = get()
      if (!areas.some((a) => a.id === id)) return
      edit({ areas: areas.map((a) => (a.id === id ? { ...a, name } : a)) }, `rename-area:${id}`)
    },

    duplicateArea(id) {
      const s = get()
      const area = s.areas.find((a) => a.id === id)
      if (!area) return false
      const design = designOf(s)
      const edges = edgesFor(design)
      const box = bounds(area.outline)
      // Far enough to clear a large area, which can't be put down until it is past the original.
      const reach = Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ)
      const delta = nearestFree(s.snapStep, (d) => areaConflicts(design, edges, { ...area, outline: movedOutline(area.outline, d) }).length === 0, reach)
      if (delta === null) {
        set({ notice: 'No free spot for the copy nearby.' })
        return false
      }
      const outline = movedOutline(area.outline, delta)
      const fresh = makeArea(area.type, outline)
      const copy: Area = { ...area, id: fresh.id, name: fresh.name, outline }
      edit({ areas: [...s.areas, copy], ...NO_SELECTION, selectedAreaId: copy.id })
      return true
    },

    deleteArea(id) {
      const { areas, selectedAreaId } = get()
      edit({ areas: areas.filter((a) => a.id !== id), selectedAreaId: selectedAreaId === id ? null : selectedAreaId })
    },

    startLine(type) {
      if (get().view === 'walk') return
      set({
        ...idle,
        ...NO_SELECTION,
        mode: 'draw-line',
        drawLineType: type,
        draft: startDraw(),
        pendingBoundary: null,
        notice: null,
        history: endedGroup(get().history)
      })
    },

    selectLine: (id) =>
      set({
        ...NO_SELECTION,
        selectedLineId: id !== null && get().lines.some((l) => l.id === id) ? id : null,
        history: endedGroup(get().history)
      }),

    setLinePoints: (id, points) => changeLine(id, (l) => (points.length === l.points.length ? { ...l, points } : null)),

    setLineEdgeLength(id, index, length) {
      return changeLine(id, (l) => {
        const points = withSegmentLength(l, index, length)
        return points && { ...l, points }
      })
    },

    moveLine(id, delta) {
      if (!Number.isFinite(delta.x) || !Number.isFinite(delta.z)) return false
      return changeLine(id, (l) => ({ ...l, points: movedOutline(l.points, delta) }))
    },

    updateLine: (id, patch) => changeLine(id, (l) => patchedLine(l, patch)),

    renameLine(id, name) {
      const { lines } = get()
      if (!lines.some((l) => l.id === id)) return
      edit({ lines: lines.map((l) => (l.id === id ? { ...l, name } : l)) }, `rename-line:${id}`)
    },

    duplicateLine(id) {
      const s = get()
      const line = s.lines.find((l) => l.id === id)
      if (!line) return false
      const design = designOf(s)
      const edges = edgesFor(design)
      const box = bounds(line.points)
      const reach = Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ)
      const plot = bounds(design.boundary)
      const fits = (d: Point): boolean => {
        // The cheap checks first: most spots for a long line are outside the plot.
        if (box.minX + d.x < plot.minX - EPS || box.maxX + d.x > plot.maxX + EPS || box.minZ + d.z < plot.minZ - EPS || box.maxZ + d.z > plot.maxZ + EPS) return false
        const moved = { ...line, points: movedOutline(line.points, d) }
        return linesOutside(design.boundary, [moved]).length === 0 && lineConflicts(design, edges, moved).length === 0
      }
      const delta = nearestFree(s.snapStep, fits, reach)
      if (delta === null) {
        set({ notice: 'No free spot for the copy nearby.' })
        return false
      }
      const points = movedOutline(line.points, delta)
      const fresh = makeLine(line.type, points, line.closed)
      const copy: Line = { ...line, id: fresh.id, name: fresh.name, points }
      edit({ lines: [...s.lines, copy], ...NO_SELECTION, selectedLineId: copy.id })
      return true
    },

    deleteLine(id) {
      const { lines, selectedLineId } = get()
      edit({ lines: lines.filter((l) => l.id !== id), selectedLineId: selectedLineId === id ? null : selectedLineId })
    },

    startPond() {
      if (get().view === 'walk') return
      set({ ...idle, ...NO_SELECTION, mode: 'draw-pond', draft: startDraw(), pendingBoundary: null, notice: null, history: endedGroup(get().history) })
    },

    selectPond: (id) =>
      set({
        ...NO_SELECTION,
        selectedPondId: id !== null && get().ponds.some((o) => o.id === id) ? id : null,
        history: endedGroup(get().history)
      }),

    setPondOutline: (id, outline) => changePond(id, (o) => (outline.length === o.outline.length ? { ...o, outline } : null)),

    setPondEdgeLength(id, index, length) {
      return changePond(id, (o) => {
        const outline = setEdgeLength(o.outline, index, length)
        return outline && { ...o, outline }
      })
    },

    movePond(id, delta) {
      const s = get()
      const pond = s.ponds.find((o) => o.id === id)
      if (!pond || !Number.isFinite(delta.x) || !Number.isFinite(delta.z)) return false
      const design = designOf(s)
      const notice = pondGains(design, pond, { ...pond, outline: movedOutline(pond.outline, delta) })
      if (notice !== null) {
        set({ notice })
        return false
      }
      edit(movedPond(design, pond, delta))
      return true
    },

    updatePond(id, patch) {
      return changePond(id, (o) => {
        const next = { ...o, ...patch }
        return inLimits(next.depth, POND_DEPTH_LIMITS) ? next : null
      })
    },

    renamePond(id, name) {
      const { ponds } = get()
      if (!ponds.some((o) => o.id === id)) return
      edit({ ponds: ponds.map((o) => (o.id === id ? { ...o, name } : o)) }, `rename-pond:${id}`)
    },

    duplicatePond(id) {
      const s = get()
      const pond = s.ponds.find((o) => o.id === id)
      if (!pond) return false
      const design = designOf(s)
      const edges = edgesFor(design)
      const box = bounds(pond.outline)
      const reach = Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ) + 2 * edgingWidth(pond)
      const fits = (d: Point): boolean => {
        const moved = { ...pond, outline: movedOutline(pond.outline, d) }
        // The cheap check first: most spots for a large pond are outside the plot.
        return pondsOutside(design.boundary, [moved]).length === 0 && pondConflicts(design, edges, moved).length === 0
      }
      const delta = nearestFree(s.snapStep, fits, reach)
      if (delta === null) {
        set({ notice: 'No free spot for the copy nearby.' })
        return false
      }
      const outline = movedOutline(pond.outline, delta)
      const fresh = makePond(outline)
      const copy: Pond = { ...pond, id: fresh.id, name: fresh.name, outline }
      edit({ ponds: [...s.ponds, copy], ...NO_SELECTION, selectedPondId: copy.id })
      return true
    },

    deletePond(id) {
      const { ponds, objects, selectedPondId } = get()
      const pond = ponds.find((o) => o.id === id)
      if (!pond) return
      const gone = new Set(plantsIn(pond, objects).map((p) => p.id))
      edit({
        ponds: ponds.filter((o) => o.id !== id),
        ...(gone.size === 0 ? {} : { objects: objects.filter((o) => !gone.has(o.id)) }),
        selectedPondId: selectedPondId === id ? null : selectedPondId
      })
    },

    addFlight(terraceId, edgeIndex) {
      const terrace = get().terraces.find((t) => t.id === terraceId)
      const length = terrace && edgeLengths(terrace.outline)[edgeIndex]
      if (length === undefined) return
      const flight: StepFlight = {
        id: `f${++flightCounter}`,
        edgeIndex,
        offset: Math.max(0, (length - FLIGHT_WIDTH) / 2),
        width: FLIGHT_WIDTH
      }
      mapTerrace(terraceId, (t) => ({ ...t, flights: [...t.flights, flight] }))
    },

    updateFlight: (terraceId, flightId, patch) =>
      mapTerrace(terraceId, (t) => ({ ...t, flights: t.flights.map((f) => (f.id === flightId ? { ...f, ...patch } : f)) })),

    removeFlight: (terraceId, flightId) =>
      mapTerrace(terraceId, (t) => ({ ...t, flights: t.flights.filter((f) => f.id !== flightId) })),

    setHouse(patch) {
      const { house, boundary } = get()
      const next = { ...house, ...patch }
      if (next.width <= 0 || next.depth <= 0 || next.height <= 0) return false
      const edgeLength = edgeLengths(boundary)[next.edgeIndex]
      if (edgeLength === undefined) return false
      const changesEdge = next.edgeIndex !== house.edgeIndex
      if (!changesEdge && (next.offset < -EPS || next.offset + next.width > edgeLength + EPS)) return false
      const fitted = fitHouseToEdge(next, edgeLength)
      if (!fitted) {
        set({ notice: 'The door and windows would not fit.' })
        return false
      }
      if (next.height < house.height && fitted.openings.some((o) => openingTooHigh(fitted, o))) {
        set({ notice: 'The door and windows would not fit under that height.' })
        return false
      }
      edit({ house: fitted })
      return true
    },

    addOpening(kind) {
      const { house } = get()
      let n = 0
      let id: string
      do id = `${kind === 'door' ? 'd' : 'w'}${++n}`
      while (house.openings.some((o) => o.id === id))
      const opening = newOpening(house, kind, id)
      if (opening === null) {
        set({ notice: `There is no room on the wall for another ${kind}.` })
        return false
      }
      edit({ house: { ...house, openings: [...house.openings, opening] }, ...NO_SELECTION, selectedOpeningId: id })
      return true
    },

    selectOpening: (id) =>
      set({
        ...NO_SELECTION,
        selectedOpeningId: id !== null && get().house.openings.some((o) => o.id === id) ? id : null,
        history: endedGroup(get().history)
      }),

    updateOpening(id, patch) {
      const { house } = get()
      const current = house.openings.find((o) => o.id === id)
      if (!current) return false
      const next = { ...current, ...patch }
      if (next.width <= 0 || next.height <= 0 || next.sill < 0) return false
      if (next.kind === 'door' && next.sill !== 0) return false
      if (openingTooHigh(house, next) && next.sill + next.height > current.sill + current.height + EPS) {
        set({ notice: 'That would reach above the top of the wall.' })
        return false
      }
      const updated = { ...house, openings: house.openings.map((o) => (o.id === id ? next : o)) }
      if (openingsError(updated) !== null) {
        set({ notice: 'That opening would overlap another or leave the wall.' })
        return false
      }
      edit({ house: updated })
      return true
    },

    removeOpening(id) {
      const { house } = get()
      const opening = house.openings.find((o) => o.id === id)
      if (!opening) return false
      const openings = house.openings.filter((o) => o.id !== id)
      if (!openings.some((o) => o.kind === 'door')) {
        set({ notice: 'The house needs at least one door.' })
        return false
      }
      edit({ house: { ...house, openings }, ...(get().selectedOpeningId === id ? { selectedOpeningId: null } : {}) })
      return true
    },

    startMeasure() {
      const s = get()
      if (isDrawing(s.mode) || s.view === 'walk' || s.dragging || s.pendingBoundary !== null) return false
      set({ ...idle, ...NO_SELECTION, mode: 'measure', notice: null, history: endedGroup(s.history) })
      return true
    },

    stopMeasure() {
      if (get().mode === 'measure') set({ ...idle })
    },

    measureClick(p) {
      const { mode, tape } = get()
      if (mode === 'measure') set({ tape: tape.length === 1 ? [tape[0], p] : [p] })
    },

    clearTape: () => set({ tape: [] }),

    startPlacing(id) {
      const { mode, view, pendingBoundary } = get()
      if (isDrawing(mode) || view === 'walk' || pendingBoundary !== null) return
      set({
        ...idle,
        mode: 'place',
        placeId: id,
        ...NO_SELECTION,
        history: endedGroup(get().history)
      })
    },

    stopPlacing() {
      if (get().mode === 'place') set({ ...idle })
    },

    placeObject(p) {
      const s = get()
      if (s.mode !== 'place' || s.placeId === null) return false
      const o = makeObject(s.placeId, snapPoint(p, s.snapStep))
      const design = designOf(s)
      const found = conflicts(design, edgesFor(design), o)
      if (found.length > 0) {
        set({ notice: conflictNotice(design, o, found[0]) })
        return false
      }
      edit({ objects: [...s.objects, o] })
      return true
    },

    dropObject(id, p) {
      const s = get()
      if (isDrawing(s.mode) || s.view === 'walk' || s.pendingBoundary !== null) return false
      const o = makeObject(id, snapPoint(p, s.snapStep))
      const design = designOf(s)
      const found = conflicts(design, edgesFor(design), o)
      if (found.length > 0) {
        set({ notice: conflictNotice(design, o, found[0]) })
        return false
      }
      edit({ objects: [...s.objects, o], ...NO_SELECTION, selectedObjectId: o.id, ...(s.mode === 'select' ? {} : idle) })
      return true
    },

    selectObject: (id) =>
      set({
        ...NO_SELECTION,
        selectedObjectId: id !== null && get().objects.some((o) => o.id === id) ? id : null,
        history: endedGroup(get().history)
      }),

    moveObject(id, p, opts) {
      const position = opts?.snap === false ? { ...p } : snapPoint(p, get().snapStep)
      if (!Number.isFinite(position.x) || !Number.isFinite(position.z)) return false
      return changeObject(id, (o) => ({ ...o, position }))
    },

    setRotation(id, degrees) {
      if (!Number.isFinite(degrees)) return false
      const rotation = (((degrees % 360) + 360) % 360) + 0
      return changeObject(id, (o) => (canTurn(o) ? { ...o, rotation } : null))
    },

    updatePlant(id, patch) {
      return changeObject(id, (o) => {
        if (o.kind !== 'plant') return null
        const next = { ...o, ...patch }
        return inLimits(next.height, PLANT_LIMITS.height) && inLimits(next.spread, PLANT_LIMITS.spread) ? next : null
      })
    },

    updateItem(id, patch) {
      return changeObject(id, (o) => {
        if (o.kind !== 'item') return null
        const { editable, round } = ITEM_SPECS[o.type]
        const next = { ...o }
        for (const k of ['width', 'depth', 'height'] as const) {
          const v = patch[k]
          if (v === undefined) continue
          const range = editable[k]
          if (range === undefined || !inLimits(v, range)) return null
          next[k] = v
        }
        if (round) next.depth = next.width
        return next
      })
    },

    duplicateObject(id) {
      const s = get()
      const o = s.objects.find((x) => x.id === id)
      if (!o) return false
      const design = designOf(s)
      const spot = duplicateSpot(design, edgesFor(design), o, s.snapStep)
      if (spot === null) {
        set({ notice: 'No free spot for the copy nearby.' })
        return false
      }
      const fresh = makeObject(catalogueIdOf(o), spot)
      const copy: GardenObject = { ...o, id: fresh.id, name: fresh.name, position: spot }
      edit({ objects: [...s.objects, copy], ...NO_SELECTION, selectedObjectId: copy.id, ...(s.mode === 'select' ? {} : idle) })
      return true
    },

    renameObject(id, name) {
      const { objects } = get()
      if (!objects.some((o) => o.id === id)) return
      edit({ objects: objects.map((o) => (o.id === id ? { ...o, name } : o)) }, `rename-object:${id}`)
    },

    deleteObject(id) {
      const { objects, selectedObjectId } = get()
      edit({
        objects: objects.filter((o) => o.id !== id),
        selectedObjectId: selectedObjectId === id ? null : selectedObjectId
      })
    },

    loadDesign(d) {
      terraceCounter = Math.max(terraceCounter, highestId(d.terraces.map((t) => t.id), 't'))
      flightCounter = Math.max(flightCounter, highestId(d.terraces.flatMap((t) => t.flights.map((f) => f.id)), 'f'))
      plantCounter = Math.max(plantCounter, highestId(d.objects.map((o) => o.id), 'p'))
      itemCounter = Math.max(itemCounter, highestId(d.objects.map((o) => o.id), 'i'))
      areaCounter = Math.max(areaCounter, highestId(d.areas.map((a) => a.id), 'a'))
      lineCounter = Math.max(lineCounter, highestId(d.lines.map((l) => l.id), 'l'))
      pondCounter = Math.max(pondCounter, highestId(d.ponds.map((o) => o.id), 'o'))
      set({
        boundary: d.boundary,
        groundType: d.groundType,
        existing: d.existing,
        terraces: d.terraces,
        house: d.house,
        areas: d.areas,
        ponds: d.ponds,
        lines: d.lines,
        objects: d.objects,
        history: emptyHistory(),
        ...NO_SELECTION,
        notice: null,
        pendingBoundary: null,
        ...idle
      })
    },

    undo() {
      const s = get()
      return !historyBlocked(s) && restore(undoStep(s.history, designOf(s)))
    },

    redo() {
      const s = get()
      return !historyBlocked(s) && restore(redoStep(s.history, designOf(s)))
    },

    canUndo: () => !historyBlocked(get()) && get().history.past.length > 0,
    canRedo: () => !historyBlocked(get()) && get().history.future.length > 0,

    setDragging: (dragging) => set({ dragging }),

    endGroup: () => set({ history: endedGroup(get().history) })
  }
})
