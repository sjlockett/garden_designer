import type { PlotStore } from '../state/plotStore'
import { isTypingTarget } from './keys'

/**
 * Editing shortcuts: undo/redo, delete, duplicate and Escape. True means the key was handled
 * (the caller prevents the default). Ignored in text fields and while walking.
 */
export function handleShortcut(e: KeyboardEvent, s: PlotStore): boolean {
  if (isTypingTarget(e.target) || s.view === 'walk' || e.altKey) return false
  const mod = e.ctrlKey || e.metaKey
  const k = e.key.toLowerCase()
  const drawing = s.mode === 'draw-plot' || s.mode === 'draw-terrace'
  /** Delete and duplicate wait for a boundary confirmation, a drag or a drawing to finish. */
  const busy = drawing || s.dragging || s.pendingBoundary !== null

  if (mod) {
    if (k === 'z' && !e.shiftKey) s.undo()
    else if (k === 'y' || (k === 'z' && e.shiftKey)) s.redo()
    else if (k === 'd' && !e.shiftKey && !busy && s.selectedObjectId !== null) s.duplicateObject(s.selectedObjectId)
    else return false
    return true
  }

  if (e.key === 'Delete' || (e.key === 'Backspace' && s.mode === 'select')) {
    if (s.selectedObjectId === null || busy) return false
    s.deleteObject(s.selectedObjectId)
    return true
  }

  if (e.key === 'Escape') {
    if (busy) return false
    if (s.mode === 'place') {
      s.stopPlacing()
      return true
    }
    if (s.selectedObjectId === null && s.selectedTerraceId === null) return false
    s.selectObject(null)
    s.selectTerrace(null)
    return true
  }
  return false
}
