import { create } from 'zustand'
import { addPoint, closeError, removeLastPoint, startDraw, tryClose, type DrawError, type DrawState } from '../plot/draw'
import { rectangle, setEdgeLength, snapPoint, type Point } from '../plot/geometry'

import type { GroundType } from '../terrain/types'
export type { GroundType }
export type Mode = 'select' | 'draw-plot'
export type View = 'orbit' | 'top'

export type PlotData = {
  boundary: Point[]
  groundType: GroundType
  snapStep: number
  mode: Mode
  draft: DrawState | null
  /** Why the last attempt to finish the outline failed; cleared by the next drawing action. */
  drawError: DrawError | null
  view: View
}

export type PlotActions = {
  setRectangle(width: number, length: number): void
  /** Returns false (and changes nothing) if the new length is invalid. */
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
}

export type PlotStore = PlotData & PlotActions

export function initialPlotState(): PlotData {
  return {
    boundary: rectangle(10, 8),
    groundType: 'lawn',
    snapStep: 0.5,
    mode: 'select',
    draft: null,
    drawError: null,
    view: 'orbit'
  }
}

export const usePlotStore = create<PlotStore>()((set, get) => {
  const finishWith = (boundary: Point[]) => set({ boundary, mode: 'select', draft: null, drawError: null })

  return {
    ...initialPlotState(),

    setRectangle(width, length) {
      if (width > 0 && length > 0) set({ boundary: rectangle(width, length) })
    },

    setEdgeLength(index, length) {
      const next = setEdgeLength(get().boundary, index, length)
      if (!next) return false
      set({ boundary: next })
      return true
    },

    setGroundType: (groundType) => set({ groundType }),
    setSnapStep: (snapStep) => set({ snapStep }),

    startDrawing: () => set({ mode: 'draw-plot', draft: startDraw(), drawError: null }),
    cancelDrawing: () => set({ mode: 'select', draft: null, drawError: null }),

    drawClick(p) {
      const { mode, draft, snapStep } = get()
      if (mode !== 'draw-plot' || !draft) return
      const { state, closed, error } = addPoint(draft, snapPoint(p, snapStep))
      if (closed) finishWith(closed)
      else set({ draft: state, drawError: error })
    },

    drawUndoPoint() {
      const { draft } = get()
      if (draft) set({ draft: removeLastPoint(draft), drawError: null })
    },

    finishDrawing() {
      const { draft } = get()
      if (!draft) return false
      const closed = tryClose(draft)
      if (!closed) {
        set({ drawError: closeError(draft) })
        return false
      }
      finishWith(closed)
      return true
    },

    toggleView: () => set({ view: get().view === 'orbit' ? 'top' : 'orbit' })
  }
})
