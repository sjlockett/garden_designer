import { FENCE_STYLES, LINE_LABELS, LINE_TYPES, segmentLengths } from '../lines/lines'
import type { FenceStyle, Line, LineType } from '../lines/types'
import { usePlotStore } from '../state/plotStore'
import { formatLength } from '../units/units'
import { LengthInput } from './LengthInput'
import { Stat } from './Stat'

const HEIGHT_HELP: Record<LineType, string> = {
  fence: 'Fences can be 30 cm to 2.5 m high',
  wall: 'Garden walls can be 30 cm to 2.5 m high',
  hedge: 'Hedges can be 30 cm to 4 m high'
}

function LineButton({ type }: { type: LineType }) {
  const pressed = usePlotStore((s) => s.mode === 'draw-line' && s.drawLineType === type)
  return (
    <button
      type="button"
      data-testid={`draw-${type}`}
      aria-pressed={pressed}
      className={pressed ? 'active' : ''}
      title="Click, then draw the line"
      onClick={() => (pressed ? usePlotStore.getState().cancelDrawing() : usePlotStore.getState().startLine(type))}
    >
      {LINE_LABELS[type]}
    </button>
  )
}

/** The catalogue's fences, walls and hedges, which are drawn as lines and not placed. */
export function LineCatalogue() {
  return (
    <section className="panel-section">
      <h3>Boundaries</h3>
      <div className="row" role="group" aria-label="Boundaries">
        {LINE_TYPES.map((t) => (
          <LineButton key={t} type={t} />
        ))}
      </div>
    </section>
  )
}

/** The selected line's name, sizes and buttons. */
export function LineFields({ line }: { line: Line }) {
  const { renameLine, endGroup, updateLine, setLineEdgeLength, duplicateLine, deleteLine } = usePlotStore.getState()
  const { id } = line
  return (
    <section className="panel-section" data-testid="line-editor">
      <label className="field">
        Name
        <input
          key={`${id}-name`}
          value={line.name}
          data-testid="line-name"
          onChange={(e) => renameLine(id, e.target.value)}
          onBlur={endGroup}
        />
      </label>
      <Stat label="Total length" value={formatLength(segmentLengths(line).reduce((a, b) => a + b, 0))} testId="line-length" />
      {line.type === 'fence' && (
        <label className="field">
          Style
          <select value={line.style} data-testid="fence-style" onChange={(e) => updateLine(id, { style: e.target.value as FenceStyle })}>
            {FENCE_STYLES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        Height
        <LengthInput
          key={`${id}-h-${line.height}`}
          value={line.height}
          testId="line-height"
          errorTitle={HEIGHT_HELP[line.type]}
          onCommit={(m) => updateLine(id, { height: m })}
        />
      </label>
      {line.type === 'wall' && (
        <label className="field">
          Thickness
          <LengthInput
            key={`${id}-t-${line.thickness}`}
            value={line.thickness}
            testId="wall-thickness"
            errorTitle="Garden walls can be 10 to 40 cm thick, with room on both sides"
            onCommit={(m) => updateLine(id, { thickness: m })}
          />
        </label>
      )}
      {line.type === 'hedge' && (
        <label className="field">
          Width
          <LengthInput
            key={`${id}-w-${line.width}`}
            value={line.width}
            testId="hedge-width"
            errorTitle="Hedges can be 30 cm to 2 m wide, with room on both sides"
            onCommit={(m) => updateLine(id, { width: m })}
          />
        </label>
      )}
      <h3>Edges</h3>
      <ol className="edges">
        {segmentLengths(line).map((len, i) => (
          <li key={i}>
            <span>Edge {i + 1}</span>
            <LengthInput
              key={`${id}-${i}-${len.toFixed(6)}`}
              value={len}
              testId={`line-edge-input-${i}`}
              errorTitle="That length was not accepted"
              onCommit={(m) => setLineEdgeLength(id, i, m)}
            />
          </li>
        ))}
      </ol>
      <div className="row">
        <button type="button" data-testid="duplicate-line" onClick={() => duplicateLine(id)}>
          Duplicate
        </button>
        <button type="button" data-testid="delete-line" onClick={() => deleteLine(id)}>
          Delete
        </button>
      </div>
    </section>
  )
}
