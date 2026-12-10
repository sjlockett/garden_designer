import { useEffect } from 'react'
import { usePlotStore } from '../state/plotStore'
import { isTypingTarget } from './keys'
import { handleShortcut } from './shortcuts'

const SNAP_OPTIONS = [
  { label: 'Off', value: 0 },
  { label: '10 cm', value: 0.1 },
  { label: '50 cm', value: 0.5 },
  { label: '1 m', value: 1 }
]

export function Toolbar({ version }: { version: string }) {
  const mode = usePlotStore((s) => s.mode)
  const view = usePlotStore((s) => s.view)
  const snapStep = usePlotStore((s) => s.snapStep)
  const canUndo = usePlotStore((s) => s.canUndo())
  const canRedo = usePlotStore((s) => s.canRedo())
  const { startDrawing, startTerrace, cancelDrawing, toggleView, setSnapStep, enterWalk, undo, redo } = usePlotStore.getState()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (handleShortcut(e, usePlotStore.getState())) {
        e.preventDefault()
        return
      }
      if (isTypingTarget(e.target) || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.code === 'KeyW' && !e.repeat) {
        if (usePlotStore.getState().enterWalk()) e.preventDefault()
      } else if (e.key === 't' || e.key === 'T') {
        usePlotStore.getState().toggleView()
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const drawing = mode === 'draw-plot'
  const drawingTerrace = mode === 'draw-terrace'

  return (
    <header className="toolbar" inert={view === 'walk'}>
      <span className="brand">Garden Designer</span>
      {version && <span className="version">v{version}</span>}

      <div className="toolbar-group">
        <button
          type="button"
          data-testid="draw-plot"
          className={drawing ? 'active' : ''}
          onClick={() => (drawing ? cancelDrawing() : startDrawing())}
        >
          {drawing ? 'Cancel drawing' : 'Draw plot'}
        </button>
        <button
          type="button"
          data-testid="draw-terrace"
          className={drawingTerrace ? 'active' : ''}
          onClick={() => (drawingTerrace ? cancelDrawing() : startTerrace())}
        >
          {drawingTerrace ? 'Cancel terrace' : 'Draw terrace'}
        </button>
        <button
          type="button"
          data-testid="top-view"
          className={view === 'top' ? 'active' : ''}
          title="Toggle top view (T)"
          onClick={toggleView}
        >
          Top view
        </button>
        <button
          type="button"
          data-testid="walk"
          title="Walk around (W)"
          disabled={mode !== 'select' && mode !== 'place'}
          onClick={() => enterWalk()}
        >
          Walk
        </button>
        <button type="button" data-testid="undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => undo()}>
          Undo
        </button>
        <button type="button" data-testid="redo" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={() => redo()}>
          Redo
        </button>
        <label className="field-inline">
          Snap
          <select value={snapStep} onChange={(e) => setSnapStep(Number(e.target.value))} data-testid="snap">
            {SNAP_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  )
}
