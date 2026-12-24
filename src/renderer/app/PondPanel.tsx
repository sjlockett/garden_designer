import { edgeLengths, polygonArea } from '../plot/geometry'
import { EDGINGS } from '../ponds/ponds'
import { pondShape, pondVolume } from '../ponds/shape'
import type { Pond, PondEdging } from '../ponds/types'
import { usePlotStore } from '../state/plotStore'
import { useEdges, useTerrain } from '../scene/useDesign'
import { formatArea, formatLitres } from '../units/units'
import { LengthInput } from './LengthInput'
import { Stat } from './Stat'

/** Ponds are drawn as outlines; the plants beside this button in the Water group are placed. */
export function PondButton() {
  const pressed = usePlotStore((s) => s.mode === 'draw-pond')
  return (
    <button
      type="button"
      data-testid="draw-pond"
      aria-pressed={pressed}
      className={pressed ? 'active' : ''}
      title="Click, then draw the outline"
      onClick={() => (pressed ? usePlotStore.getState().cancelDrawing() : usePlotStore.getState().startPond())}
    >
      Pond
    </button>
  )
}

/** The selected pond's name, depth, edging, edge lengths and buttons. */
export function PondFields({ pond }: { pond: Pond }) {
  const { renamePond, endGroup, updatePond, setPondEdgeLength, duplicatePond, deletePond } = usePlotStore.getState()
  const { id } = pond
  const shape = pondShape(useTerrain(), useEdges(), pond)
  return (
    <section className="panel-section" data-testid="pond-editor">
      <label className="field">
        Name
        <input key={`${id}-name`} value={pond.name} data-testid="pond-name" onChange={(e) => renamePond(id, e.target.value)} onBlur={endGroup} />
      </label>
      <Stat label="Area" value={formatArea(polygonArea(pond.outline))} testId="pond-size" />
      {!shape.flagged && <Stat label="Water" value={formatLitres(pondVolume(shape))} testId="pond-volume" />}
      <label className="field">
        Depth
        <LengthInput
          key={`${id}-d-${pond.depth}`}
          value={pond.depth}
          testId="pond-depth"
          errorTitle="Ponds can be 20 cm to 1.5 m deep, and not too deep for their plants"
          onCommit={(m) => updatePond(id, { depth: m })}
        />
      </label>
      <label className="field">
        Edging
        <select value={pond.edging} data-testid="pond-edging" onChange={(e) => updatePond(id, { edging: e.target.value as PondEdging })}>
          {EDGINGS.map((e) => (
            <option key={e.value} value={e.value}>
              {e.label}
            </option>
          ))}
        </select>
      </label>
      <h3>Edges</h3>
      <ol className="edges">
        {edgeLengths(pond.outline).map((len, i) => (
          <li key={i}>
            <span>Edge {i + 1}</span>
            <LengthInput
              key={`${id}-${i}-${len.toFixed(6)}`}
              value={len}
              testId={`pond-edge-input-${i}`}
              errorTitle="That length was not accepted"
              onCommit={(m) => setPondEdgeLength(id, i, m)}
            />
          </li>
        ))}
      </ol>
      <div className="row">
        <button type="button" data-testid="duplicate-pond" onClick={() => duplicatePond(id)}>
          Duplicate
        </button>
        <button type="button" data-testid="delete-pond" onClick={() => deletePond(id)}>
          Delete
        </button>
      </div>
    </section>
  )
}
