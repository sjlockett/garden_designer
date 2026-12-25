import { isDrawing, type PlotStore } from '../state/plotStore'
import { isTypingTarget } from './keys'

/**
 * Editing shortcuts: undo/redo, delete, duplicate and Escape. True means the key was handled
 * (the caller prevents the default). Ignored in text fields and while walking.
 */
export function handleShortcut(e: KeyboardEvent, s: PlotStore): boolean {
  if (isTypingTarget(e.target) || s.view === 'walk' || e.altKey) return false
  const mod = e.ctrlKey || e.metaKey
  const k = e.key.toLowerCase()
  /** Delete and duplicate wait for a boundary confirmation, a drag or a drawing to finish. */
  const busy = isDrawing(s.mode) || s.dragging || s.pendingBoundary !== null

  if (mod) {
    if (k === 'z' && !e.shiftKey) s.undo()
    else if (k === 'y' || (k === 'z' && e.shiftKey)) s.redo()
    else if (k === 'd' && !e.shiftKey && !busy && s.selectedObjectId !== null) s.duplicateObject(s.selectedObjectId)
    else if (k === 'd' && !e.shiftKey && !busy && s.selectedAreaId !== null) s.duplicateArea(s.selectedAreaId)
    else if (k === 'd' && !e.shiftKey && !busy && s.selectedLineId !== null) s.duplicateLine(s.selectedLineId)
    else if (k === 'd' && !e.shiftKey && !busy && s.selectedPondId !== null) s.duplicatePond(s.selectedPondId)
    else return false
    return true
  }

  if (e.key === 'Delete' || (e.key === 'Backspace' && s.mode === 'select')) {
    if (busy) return false
    if (s.selectedObjectId !== null) s.deleteObject(s.selectedObjectId)
    else if (s.selectedAreaId !== null) s.deleteArea(s.selectedAreaId)
    else if (s.selectedLineId !== null) s.deleteLine(s.selectedLineId)
    else if (s.selectedPondId !== null) s.deletePond(s.selectedPondId)
    else if (s.selectedOpeningId !== null) s.removeOpening(s.selectedOpeningId)
    else return false
    return true
  }

  if (e.key === 'Escape') {
    if (busy) return false
    if (s.mode === 'place') {
      s.stopPlacing()
      return true
    }
    if (s.mode === 'measure') {
      if (s.tape.length > 0) s.clearTape()
      else s.stopMeasure()
      return true
    }
    if (s.selectedObjectId === null && s.selectedAreaId === null && s.selectedLineId === null && s.selectedPondId === null && s.selectedTerraceId === null && s.selectedOpeningId === null) return false
    s.selectTerrace(null) // clears every selection
    return true
  }
  return false
}
