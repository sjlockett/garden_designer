import { useState, type KeyboardEvent } from 'react'
import { edgeLengths, polygonArea } from '../plot/geometry'
import { usePlotStore, type GroundType } from '../state/plotStore'
import { formatArea, formatLength, parseLength } from '../units/units'

const GROUND_TYPES: { value: GroundType; label: string }[] = [
  { value: 'lawn', label: 'Lawn' },
  { value: 'gravel', label: 'Gravel' },
  { value: 'soil', label: 'Soil' },
  { value: 'paving', label: 'Paving' }
]

const commitOnEnter = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key === 'Enter') e.currentTarget.blur()
  if (e.key === 'Escape') e.currentTarget.blur()
}

/** Length input that applies on Enter / blur, and shows an error and restores the value if rejected. */
function LengthInput(props: { value: number; onCommit: (metres: number) => boolean; testId: string }) {
  const [text, setText] = useState(formatLength(props.value))
  const [error, setError] = useState(false)

  const commit = () => {
    const metres = parseLength(text)
    if (metres !== null && Math.abs(metres - props.value) < 1e-9) {
      setText(formatLength(props.value))
      return
    }
    const ok = metres !== null && props.onCommit(metres)
    setError(!ok)
    if (!ok) setText(formatLength(props.value))
  }

  return (
    <input
      className={error ? 'invalid' : ''}
      value={text}
      data-testid={props.testId}
      title={error ? 'That length would not make a valid plot shape' : undefined}
      onChange={(e) => {
        setText(e.target.value)
        setError(false)
      }}
      onBlur={commit}
      onKeyDown={commitOnEnter}
    />
  )
}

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

function DrawingHelp() {
  const count = usePlotStore((s) => s.draft?.points.length ?? 0)
  return (
    <section className="panel-section">
      <h3>Drawing the plot</h3>
      <ul className="help">
        <li>Click on the ground to place corners.</li>
        <li>Click the first corner or press Enter to finish.</li>
        <li>Backspace removes the last corner. Esc cancels.</li>
        <li>Drag to move the camera while drawing.</li>
      </ul>
      <p data-testid="draft-count">{count} corner{count === 1 ? '' : 's'} placed</p>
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
    <aside className="panel">
      <h2>Plot</h2>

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
        </>
      )}
    </aside>
  )
}
