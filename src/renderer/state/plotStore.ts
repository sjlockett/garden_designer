import { create } from 'zustand'
import { addPoint, closeError, removeLastPoint, startDraw, tryClose, type DrawError, type DrawState } from '../plot/draw'
import { EPS, edgeLengths, rectangle, setEdgeLength, snapPoint, type Point } from '../plot/geometry'
import { fitHouseToEdge, houseForNewBoundary, defaultHouse, openingsError } from '../house/house'
import { newTerrace, terraceError, terracesOutside, type TerraceError } from '../terrain/terraces'
import type { GardenObject } from '../objects/types'
import { emptyHistory, record, redo as redoStep, undo as undoStep, type History } from './history'
import type { Design, ExistingGround, GroundType, House, Opening, StepFlight, Terrace } from '../terrain/types'

export type { GroundType }
export type Mode = 'select' | 'draw-plot' | 'draw-terrace'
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
  /** The last refusal message for the panel; cleared by the next successful design edit. */
  notice: string | null
  /** A new boundary waiting for confirmation because it would remove terraces (by name). */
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
  /** Start walking. Refused (false) while drawing, while a boundary change awaits confirmation, or when already walking. */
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

/** Whether applying `patch` would change any design field's value (not just its identity). */
function changesDesign(s: PlotData, patch: Partial<PlotData>): boolean {
  return DESIGN_KEYS.some((k) => k in patch && patch[k] !== s[k] && JSON.stringify(patch[k]) !== JSON.stringify(s[k]))
}

/** The history with its edit group closed; the same object if no group is open. */
function endedGroup(h: History): History {
  return h.lastGroup === null ? h : { ...h, lastGroup: null }
}

/** Undo and redo wait while a drawing, a boundary confirmation, a drag or a walk is in progress. */
function historyBlocked(s: PlotData): boolean {
  return s.mode !== 'select' || s.pendingBoundary !== null || s.dragging || s.view === 'walk'
}

let terraceCounter = 0
let flightCounter = 0
let windowCounter = 2

export const usePlotStore = create<PlotStore>()((set, get) => {
  const idle = { mode: 'select', draft: null, drawError: null } as const

  /**
   * A successful design edit: record an undo step if the design changes, apply it and clear any
   * earlier refusal notice. Consecutive edits sharing a `group` key make a single step.
   * Do not call this per frame (e.g. during a drag): the no-op check JSON-compares every changed
   * design field. Drags should commit once on release.
   */
  const edit = (patch: Partial<PlotData>, group?: string) => {
    const s = get()
    const history = changesDesign(s, patch) ? record(s.history, designOf(s), group) : s.history
    set({ ...patch, history, notice: null })
  }

  /** Restore a design from history in a clean select mode, dropping a selection whose target vanished. */
  const restore = (step: ReturnType<typeof undoStep>): boolean => {
    if (!step) return false
    const { design, history } = step
    const { selectedTerraceId } = get()
    set({
      ...design,
      history,
      ...idle,
      notice: null,
      selectedTerraceId:
        selectedTerraceId !== null && design.terraces.some((t) => t.id === selectedTerraceId) ? selectedTerraceId : null
    })
    return true
  }

  const applyBoundary = (boundary: Point[]) =>
    edit({ boundary, house: houseForNewBoundary(boundary, get().house), pendingBoundary: null, ...idle })

  /** Apply the boundary now, or park it for confirmation if it would strand terraces. */
  const proposeBoundary = (next: Point[]) => {
    const outside = terracesOutside(next, get().terraces)
    if (outside.length === 0) applyBoundary(next)
    else set({ pendingBoundary: { boundary: next, removes: outside.map((t) => t.name) }, ...idle })
  }

  const addTerrace = (outline: Point[]): boolean => {
    const design = designOf(get())
    const error = terraceError(design, outline)
    if (error) {
      set({ drawError: error })
      return false
    }
    const terrace = newTerrace(design, outline, `t${++terraceCounter}`)
    edit({ terraces: [...get().terraces, terrace], selectedTerraceId: terrace.id, ...idle })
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
      const { boundary, terraces, house } = get()
      const next = setEdgeLength(boundary, index, length)
      if (!next) return false
      const outside = terracesOutside(next, terraces)
      if (outside.length > 0) {
        set({ notice: `Edge change refused: it would leave ${outside.map((t) => t.name).join(', ')} outside the plot.` })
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

    startDrawing: () => set({ mode: 'draw-plot', draft: startDraw(), drawError: null, pendingBoundary: null }),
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
      if (mode !== 'select' || pendingBoundary !== null || view === 'walk') return false
      set({ walkReturnView: view, view: 'walk' })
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
      const { pendingBoundary, terraces, selectedTerraceId, house } = get()
      if (!pendingBoundary) return
      const { boundary } = pendingBoundary
      const removed = new Set(terracesOutside(boundary, terraces).map((t) => t.id))
      edit({
        boundary,
        house: houseForNewBoundary(boundary, house),
        terraces: terraces.filter((t) => !removed.has(t.id)),
        selectedTerraceId: selectedTerraceId !== null && removed.has(selectedTerraceId) ? null : selectedTerraceId,
        pendingBoundary: null,
        ...idle
      })
    },

    cancelBoundary: () => set({ pendingBoundary: null }),

    setExistingGround: (patch) => edit({ existing: { ...get().existing, ...patch } }),

    setNotice: (notice) => set({ notice }),

    startTerrace: () => set({ mode: 'draw-terrace', draft: startDraw(), drawError: null, pendingBoundary: null }),
    selectTerrace: (selectedTerraceId) => set({ selectedTerraceId, history: endedGroup(get().history) }),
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
