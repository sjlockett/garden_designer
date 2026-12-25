import type { AreaType } from '../areas/types'
import type { LineType } from '../lines/types'
import { useState } from 'react'
import type { DrawError } from '../plot/draw'
import { edgeLengths, polygonArea } from '../plot/geometry'
import type { TerraceError } from '../terrain/terraces'
import { LightPanel } from './LightPanel'
import { usePlotStore, type GroundType } from '../state/plotStore'
import { formatArea, parseLength } from '../units/units'
import { LengthInput } from './LengthInput'

export const GROUND_TYPES: { value: GroundType; label: string }[] = [
  { value: 'lawn', label: 'Lawn' },
  { value: 'gravel', label: 'Gravel' },
  { value: 'soil', label: 'Soil' },
  { value: 'paving', label: 'Paving' }
]

function RectangleForm() {
  const setRectangle = usePlotStore((s) => s.setRectangle)
  const [width, setWidth] = useState('10 m')
  const [length, setLength] = useState('8 m')
  const [error, setError] = useState(false)

  const apply = () => {
    const w = parseLength(width)
    const l = parseLength(length)
    if (w === null || l === null || w <= 0 || l <= 0) {
      setError(true)
      return
    }
    setError(false)
    setRectangle(w, l)
  }

  return (
    <section className="panel-section">
      <h3>Start from a rectangle</h3>
      <div className="row">
        <label>
          Width
          <input value={width} onChange={(e) => setWidth(e.target.value)} data-testid="rect-width" className={error ? 'invalid' : ''} />
        </label>
        <label>
          Length
          <input value={length} onChange={(e) => setLength(e.target.value)} data-testid="rect-length" className={error ? 'invalid' : ''} />
        </label>
      </div>
      <button type="button" onClick={apply} data-testid="rect-apply">
        Apply rectangle
      </button>
      {error && <p className="error">Enter sizes like 12 m or 450 cm.</p>}
    </section>
  )
}

const DRAW_ERROR_TEXT: Record<DrawError | TerraceError, string> = {
  'too-few-points': 'Place at least 3 corners before finishing.',
  'invalid-shape': 'The outline crosses itself, so it can’t be finished. Press Backspace to remove corners.',
  'outside-plot': 'The terrace must be inside the plot.',
  overlaps: 'The terrace overlaps another terrace. Terraces may share an edge but not overlap.'
}

/** One point can't make a line, and two can't make a loop. */
const LINE_TOO_FEW = (count: number): string =>
  count < 2 ? 'Place at least 2 points before finishing.' : 'A loop needs at least 3 points. Press Enter to finish the line as it is.'

const AREA_TITLES: Record<AreaType, string> = {
  'raised-bed': 'Drawing a raised bed',
  border: 'Drawing a border',
  path: 'Drawing a path',
  gravel: 'Drawing gravel',
  decking: 'Drawing decking'
}

const LINE_TITLES: Record<LineType, string> = { fence: 'Drawing a fence', wall: 'Drawing a garden wall', hedge: 'Drawing a hedge' }

export function DrawingHelp() {
  const title = usePlotStore((s) => {
    if (s.mode === 'draw-terrace') return 'Drawing a terrace'
    if (s.mode === 'draw-area' && s.drawAreaType !== null) return AREA_TITLES[s.drawAreaType]
    if (s.mode === 'draw-line' && s.drawLineType !== null) return LINE_TITLES[s.drawLineType]
    if (s.mode === 'draw-pond') return 'Drawing a pond'
    return 'Drawing the plot'
  })
  const line = usePlotStore((s) => s.mode === 'draw-line')
  const noun = line ? 'point' : 'corner'
  const count = usePlotStore((s) => s.draft?.points.length ?? 0)
  const error = usePlotStore((s) => s.drawError)
  return (
    <section className="panel-section">
      <h3>{title}</h3>
      <ul className="help">
        <li>Click on the ground to place {noun}s.</li>
        <li>{line ? 'Press Enter to finish, or click the first point to close a loop.' : 'Click the first corner or press Enter to finish.'}</li>
        <li>Backspace removes the last {noun}. Esc cancels.</li>
        <li>Drag to move the camera while drawing.</li>
      </ul>
      <p data-testid="draft-count">{count} {noun}{count === 1 ? '' : 's'} placed</p>
      {error && (
        <p className="error" data-testid="draw-error" role="alert">
          {line && error === 'too-few-points' ? LINE_TOO_FEW(count) : DRAW_ERROR_TEXT[error]}
        </p>
      )}
    </section>
  )
}

export function PlotPanel() {
  const boundary = usePlotStore((s) => s.boundary)
  const groundType = usePlotStore((s) => s.groundType)
  const mode = usePlotStore((s) => s.mode)
  const { setGroundType, setEdgeLength } = usePlotStore.getState()
  const lengths = edgeLengths(boundary)

  return (
    <>
      {mode === 'draw-plot' ? (
        <DrawingHelp />
      ) : (
        <>
          <section className="panel-section">
            <div className="stat">
              <span>Area</span>
              <strong data-testid="plot-area">{formatArea(polygonArea(boundary))}</strong>
            </div>
            <label className="field">
              Ground
              <select value={groundType} onChange={(e) => setGroundType(e.target.value as GroundType)}>
                {GROUND_TYPES.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="panel-section">
            <h3>Edges</h3>
            <p className="note">Changing an edge slides the next edge along with it.</p>
            <ol className="edges" data-testid="edge-list">
              {lengths.map((len, i) => (
                <li key={`${i}-${len.toFixed(6)}`}>
                  <span>Edge {i + 1}</span>
                  <LengthInput value={len} testId={`edge-input-${i}`} onCommit={(m) => setEdgeLength(i, m)} />
                </li>
              ))}
            </ol>
          </section>

          <RectangleForm />
          <LightPanel />
        </>
      )}
    </>
  )
}
