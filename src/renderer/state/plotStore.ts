import { create } from 'zustand'
import { addPoint, closeError, removeLastPoint, startDraw, tryClose, type DrawError, type DrawState } from '../plot/draw'
import { EPS, edgeLengths, rectangle, setEdgeLength, snapPoint, type Point } from '../plot/geometry'
import { fitHouseToEdge, houseForNewBoundary, defaultHouse, openingsError } from '../house/house'
import { newTerrace, terraceError, terracesOutside, type TerraceError } from '../terrain/terraces'
import type { CatalogueId, GardenObject, Item, Plant } from '../objects/types'
import { catalogueIdOf, isPlantForm, labelOf, newObjectFor } from '../objects/catalogue'
import { PLANT_LIMITS } from '../objects/plant'
import { ITEM_SPECS } from '../objects/items'
import {
  conflictMessage,
  conflicts,
  duplicateSpot,
  footprintsOf,
  noWorse,
  objectsOutside,
  overlappedItemType,
  type Conflict
} from '../objects/placement'
import { edgesFor, inTheWayFor } from '../objects/derived'
import { emptyHistory, record, redo as redoStep, undo as undoStep, type History } from './history'
import type { Design, ExistingGround, GroundType, House, Opening, StepFlight, Terrace } from '../terrain/types'

export type { GroundType }
export type Mode = 'select' | 'draw-plot' | 'draw-terrace' | 'place'
export type View = 'orbit' | 'top' | 'walk'
/** Where the orbit camera was, saved on entering walk mode so leaving restores it. */
export type OrbitPose = { position: [number, number, number]; target: [number, number, number] }

const FLIGHT_WIDTH = 1.2
const WINDOW_SIZE = 1.2
const WINDOW_SILL = 0.9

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
  objects: GardenObject[]
  selectedTerraceId: string | null
  selectedObjectId: string | null
  /** What a click adds in place mode. */
  placeId: CatalogueId | null
  /** The last refusal message for the panel; cleared by the next successful design edit. */
  notice: string | null
  /** A new boundary waiting for confirmation because it would remove terraces or objects (by name). */
  pendingBoundary: { boundary: Point[]; removes: string[] } | null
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
  /** Start walking (stopping placing). Refused (false) while drawing, while a boundary change awaits confirmation, or when already walking. */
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

  addFlight(terraceId: string, edgeIndex: number): void
  updateFlight(terraceId: string, flightId: string, patch: Partial<Pick<StepFlight, 'offset' | 'width'>>): void
  removeFlight(terraceId: string, flightId: string): void

  setHouse(patch: Partial<Pick<House, 'edgeIndex' | 'offset' | 'width' | 'depth' | 'height'>>): boolean
  addWindow(): boolean
  updateOpening(id: string, patch: Partial<Pick<Opening, 'offset' | 'width' | 'height' | 'sill'>>): boolean
  removeOpening(id: string): boolean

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
  setItemRotation(id: string, degrees: number): boolean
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
    objects: [],
    selectedTerraceId: null,
    selectedObjectId: null,
    placeId: null,
    notice: null,
    pendingBoundary: null,
    history: emptyHistory(),
    dragging: false
  }
}

export function designOf(s: PlotData): Design {
  return { boundary: s.boundary, groundType: s.groundType, existing: s.existing, terraces: s.terraces, house: s.house, objects: s.objects }
}

const DESIGN_KEYS = ['boundary', 'groundType', 'existing', 'terraces', 'house', 'objects'] as const satisfies readonly (keyof Design)[]

const TERRAIN_KEYS = DESIGN_KEYS.filter((k) => k !== 'objects')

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
  const drawing = s.mode === 'draw-plot' || s.mode === 'draw-terrace'
  return drawing || s.pendingBoundary !== null || s.dragging || s.view === 'walk'
}

/**
 * The "Now in the way…" notice for objects that `after` newly puts on a wall or flight, or null. Both sets come from
 * the shared cache: `before` is the current design, already computed by the scene or the previous edit.
 */
function inTheWayNotice(before: Design, after: Design): string | null {
  if (after.objects.length === 0) return null
  const was = inTheWayFor(before)
  const now = new Set([...inTheWayFor(after)].filter((id) => !was.has(id)))
  if (now.size === 0) return null
  const names = after.objects.filter((o) => now.has(o.id)).map((o) => o.name)
  return `Now in the way of a wall or steps: ${names.join(', ')}.`
}

const inLimits = (v: number, [lo, hi]: readonly number[]): boolean => Number.isFinite(v) && v >= lo && v <= hi

/** The lowest `<prefix> n` not already used by an object. */
function freeNumber(objects: GardenObject[], prefix: string): number {
  const taken = new Set(objects.map((o) => o.name))
  let n = 1
  while (taken.has(`${prefix} ${n}`)) n++
  return n
}

let terraceCounter = 0
let flightCounter = 0
let windowCounter = 2
let plantCounter = 0
let itemCounter = 0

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
  const idle = { mode: 'select', draft: null, drawError: null, placeId: null } as const

  /**
   * A successful design edit: record an undo step if the design changes, apply it and clear any
   * earlier refusal notice. Consecutive edits sharing a `group` key make a single step.
   * An edit to anything but the objects that newly puts objects on a wall or flight names them in the notice instead.
   * Do not call this per frame (e.g. during a drag): the no-op check JSON-compares every changed
   * design field. Drags should commit once on release.
   */
  const edit = (patch: Partial<PlotData>, group?: string) => {
    const s = get()
    const changes = changesDesign(s, patch)
    const history = changes ? record(s.history, designOf(s), group) : s.history
    const notice = changes && changesDesign(s, patch, TERRAIN_KEYS) ? inTheWayNotice(designOf(s), designOf({ ...s, ...patch })) : null
    set({ ...patch, history, notice })
  }

  /** Restore a design from history in a clean select mode, dropping a selection whose target vanished. */
  const restore = (step: ReturnType<typeof undoStep>): boolean => {
    if (!step) return false
    const { design, history } = step
    const { selectedTerraceId, selectedObjectId } = get()
    set({
      ...design,
      history,
      ...idle,
      notice: null,
      selectedTerraceId:
        selectedTerraceId !== null && design.terraces.some((t) => t.id === selectedTerraceId) ? selectedTerraceId : null,
      selectedObjectId:
        selectedObjectId !== null && design.objects.some((o) => o.id === selectedObjectId) ? selectedObjectId : null
    })
    return true
  }

  const applyBoundary = (boundary: Point[]) =>
    edit({ boundary, house: houseForNewBoundary(boundary, get().house), pendingBoundary: null, ...idle })

  /** Names of the terraces, then the objects, that `boundary` would leave outside. */
  const strandedNames = (boundary: Point[]): string[] => {
    const { terraces, objects } = get()
    return [...terracesOutside(boundary, terraces), ...objectsOutside(boundary, objects)].map((x) => x.name)
  }

  /** Apply the boundary now, or park it for confirmation if it would strand terraces or objects. */
  const proposeBoundary = (next: Point[]) => {
    const removes = strandedNames(next)
    if (removes.length === 0) applyBoundary(next)
    else set({ pendingBoundary: { boundary: next, removes }, ...idle })
  }

  /** The refusal notice for conflict `c` of `o`, naming the overlapped item's type for an item conflict. */
  const conflictNotice = (design: Design, o: GardenObject, c: Conflict, ignoreId?: string): string =>
    conflictMessage(c, c === 'item' ? overlappedItemType(design, o, ignoreId) : undefined)

  /** A new object for catalogue `id` at `position`, with the next id and the lowest free name number. */
  const makeObject = (id: CatalogueId, position: Point): GardenObject => {
    const { objects } = get()
    const ids = new Set(objects.map((o) => o.id))
    const plant = isPlantForm(id)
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
    edit({ terraces: [...get().terraces, terrace], selectedTerraceId: terrace.id, selectedObjectId: null, ...idle })
    return true
  }

  const mapTerrace = (id: string, fn: (t: Terrace) => Terrace, group?: string) =>
    edit({ terraces: get().terraces.map((t) => (t.id === id ? fn(t) : t)) }, group)

  return {
    ...initialPlotState(),

    setRectangle(width, length) {
      if (width > 0 && length > 0) proposeBoundary(rectangle(width, length))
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
      set({ mode: 'draw-plot', draft: startDraw(), drawError: null, placeId: null, pendingBoundary: null, selectedObjectId: null }),
    cancelDrawing: () => set({ ...idle }),

    drawClick(p) {
      const { mode, draft, snapStep } = get()
      if ((mode !== 'draw-plot' && mode !== 'draw-terrace') || !draft) return
      const { state, closed, error } = addPoint(draft, snapPoint(p, snapStep))
      if (!closed) set({ draft: state, drawError: error })
      else if (mode === 'draw-plot') proposeBoundary(closed)
      else if (!addTerrace(closed)) set({ draft: state })
    },

    drawUndoPoint() {
      const { draft } = get()
      if (draft) set({ draft: removeLastPoint(draft), drawError: null })
    },

    finishDrawing() {
      const { draft, mode } = get()
      if (!draft) return false
      const closed = tryClose(draft)
      if (!closed) {
        set({ drawError: closeError(draft) })
        return false
      }
      if (mode === 'draw-terrace') return addTerrace(closed)
      proposeBoundary(closed)
      return true
    },

    toggleView() {
      const { view } = get()
      if (view !== 'walk') set({ view: view === 'orbit' ? 'top' : 'orbit' })
    },

    enterWalk() {
      const { mode, pendingBoundary, view } = get()
      if ((mode !== 'select' && mode !== 'place') || pendingBoundary !== null || view === 'walk') return false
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
      const { pendingBoundary, terraces, objects, selectedTerraceId, selectedObjectId, house } = get()
      if (!pendingBoundary) return
      const { boundary } = pendingBoundary
      const removed = new Set([...terracesOutside(boundary, terraces), ...objectsOutside(boundary, objects)].map((x) => x.id))
      edit({
        boundary,
        house: houseForNewBoundary(boundary, house),
        terraces: terraces.filter((t) => !removed.has(t.id)),
        objects: objects.filter((o) => !removed.has(o.id)),
        selectedTerraceId: selectedTerraceId !== null && removed.has(selectedTerraceId) ? null : selectedTerraceId,
        selectedObjectId: selectedObjectId !== null && removed.has(selectedObjectId) ? null : selectedObjectId,
        pendingBoundary: null,
        ...idle
      })
    },

    cancelBoundary: () => set({ pendingBoundary: null }),

    setExistingGround: (patch) => edit({ existing: { ...get().existing, ...patch } }),

    setNotice: (notice) => set({ notice }),

    startTerrace: () =>
      set({ mode: 'draw-terrace', draft: startDraw(), drawError: null, placeId: null, pendingBoundary: null, selectedObjectId: null }),
    selectTerrace: (selectedTerraceId) => set({ selectedTerraceId, selectedObjectId: null, history: endedGroup(get().history) }),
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
      edit({ house: fitted })
      return true
    },

    addWindow() {
      const { house } = get()
      const fits = (offset: number) =>
        offset + WINDOW_SIZE <= house.width + EPS &&
        house.openings.every((o) => offset + WINDOW_SIZE <= o.offset + EPS || o.offset + o.width <= offset + EPS)
      const offset = [0, ...house.openings.map((o) => o.offset + o.width)].sort((a, b) => a - b).find(fits)
      if (offset === undefined) return false
      const opening: Opening = {
        id: `w${++windowCounter}`,
        kind: 'window',
        offset,
        width: WINDOW_SIZE,
        height: WINDOW_SIZE,
        sill: WINDOW_SILL
      }
      edit({ house: { ...house, openings: [...house.openings, opening] } })
      return true
    },

    updateOpening(id, patch) {
      const { house } = get()
      const current = house.openings.find((o) => o.id === id)
      if (!current) return false
      const next = { ...current, ...patch }
      if (next.width <= 0 || next.height <= 0 || next.sill < 0) return false
      if (next.kind === 'door' && next.sill !== 0) return false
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
      if (!opening || opening.kind === 'door') return false
      edit({ house: { ...house, openings: house.openings.filter((o) => o.id !== id) } })
      return true
    },

    startPlacing(id) {
      const { mode, view, pendingBoundary } = get()
      if (mode === 'draw-plot' || mode === 'draw-terrace' || view === 'walk' || pendingBoundary !== null) return
      set({
        mode: 'place',
        placeId: id,
        draft: null,
        drawError: null,
        selectedTerraceId: null,
        selectedObjectId: null,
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
      if (s.mode === 'draw-plot' || s.mode === 'draw-terrace' || s.view === 'walk' || s.pendingBoundary !== null) return false
      const o = makeObject(id, snapPoint(p, s.snapStep))
      const design = designOf(s)
      const found = conflicts(design, edgesFor(design), o)
      if (found.length > 0) {
        set({ notice: conflictNotice(design, o, found[0]) })
        return false
      }
      edit({ objects: [...s.objects, o], selectedObjectId: o.id, selectedTerraceId: null, ...(s.mode === 'place' ? idle : {}) })
      return true
    },

    selectObject: (id) =>
      set({
        selectedObjectId: id !== null && get().objects.some((o) => o.id === id) ? id : null,
        selectedTerraceId: null,
        history: endedGroup(get().history)
      }),

    moveObject(id, p, opts) {
      const position = opts?.snap === false ? { ...p } : snapPoint(p, get().snapStep)
      if (!Number.isFinite(position.x) || !Number.isFinite(position.z)) return false
      return changeObject(id, (o) => ({ ...o, position }))
    },

    setItemRotation(id, degrees) {
      if (!Number.isFinite(degrees)) return false
      const rotation = (((degrees % 360) + 360) % 360) + 0
      return changeObject(id, (o) => (o.kind === 'item' ? { ...o, rotation } : null))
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
      edit({ objects: [...s.objects, copy], selectedObjectId: copy.id, selectedTerraceId: null, ...(s.mode === 'place' ? idle : {}) })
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
      windowCounter = Math.max(windowCounter, highestId(d.house.openings.map((o) => o.id), 'w'))
      plantCounter = Math.max(plantCounter, highestId(d.objects.map((o) => o.id), 'p'))
      itemCounter = Math.max(itemCounter, highestId(d.objects.map((o) => o.id), 'i'))
      set({
        boundary: d.boundary,
        groundType: d.groundType,
        existing: d.existing,
        terraces: d.terraces,
        house: d.house,
        objects: d.objects,
        history: emptyHistory(),
        selectedTerraceId: null,
        selectedObjectId: null,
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
