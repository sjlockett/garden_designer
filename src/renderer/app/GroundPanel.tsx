import { edgeLengths, polygonArea } from '../plot/geometry'
import { useEdges, useTerrain } from '../scene/useDesign'
import { usePlotStore } from '../state/plotStore'
import type { FlightInfo } from '../terrain/edges'
import type { GroundType, Terrace } from '../terrain/types'
import { formatArea, formatLength } from '../units/units'
import { LengthInput } from './LengthInput'
import { Stat } from './Stat'
import { DrawingHelp, GROUND_TYPES } from './PlotPanel'

const HEIGHT_ERROR = 'That height was not accepted'

function flightText(info: FlightInfo): string {
  const head =
    info.hiddenReason === 'edge-too-short'
      ? 'Not drawn: the edge is too short'
      : info.hiddenReason === 'drop-too-small'
        ? 'Not drawn: less than 5 cm drop'
        : info.count === 1
          ? `1 step, ${formatLength(info.rise)}`
          : `${info.count} steps, ${formatLength(info.rise)} each`
  const warnings = info.warnings.map((w) => (w.kind === 'outside-plot' ? 'Runs outside the plot.' : `Runs into ${w.name}.`))
  return [head, ...warnings].join(' ')
}

function TerraceEditor({ terrace, flights, wallEdges }: { terrace: Terrace; flights: FlightInfo[]; wallEdges: number }) {
  const { updateTerrace, endGroup, setTerraceEdgeLength, addFlight, updateFlight, removeFlight, deleteTerrace } =
    usePlotStore.getState()
  const lengths = edgeLengths(terrace.outline)

  return (
    <section className="panel-section" data-testid="terrace-editor">
      <h3>Selected terrace</h3>
      <label className="field">
        Name
        <input
          value={terrace.name}
          data-testid="terrace-name"
          onChange={(e) => updateTerrace(terrace.id, { name: e.target.value }, `terrace-name:${terrace.id}`)}
          onBlur={endGroup}
        />
      </label>
      <label className="field">
        Height
        <LengthInput
          key={`h-${terrace.height}`}
          value={terrace.height}
          testId="terrace-height"
          errorTitle={HEIGHT_ERROR}
          onCommit={(m) => {
            updateTerrace(terrace.id, { height: m })
            return true
          }}
        />
      </label>
      <label className="field">
        Surface
        <select
          value={terrace.surface}
          data-testid="terrace-surface"
          onChange={(e) => updateTerrace(terrace.id, { surface: e.target.value as GroundType })}
        >
          {GROUND_TYPES.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
      </label>

      <Stat label="Area" value={formatArea(polygonArea(terrace.outline))} testId="terrace-size" />

      <h3>Edges</h3>
      <ol className="edges">
        {lengths.map((len, i) => (
          <li key={i}>
            <span>Edge {i + 1}</span>
            <LengthInput
              key={`${i}-${len.toFixed(6)}`}
              value={len}
              testId={`terrace-edge-input-${i}`}
              errorTitle="That length would not make a valid terrace shape"
              onCommit={(m) => setTerraceEdgeLength(terrace.id, i, m)}
            />
            <button type="button" data-testid={`add-steps-${i}`} onClick={() => addFlight(terrace.id, i)}>
              Add steps
            </button>
          </li>
        ))}
      </ol>

      {terrace.flights.length > 0 && <h3>Steps</h3>}
      {terrace.flights.map((f) => {
        const info = flights.find((x) => x.flightId === f.id)
        return (
          <div className="flight" key={f.id}>
            <div className="flight-head">
              <span>Edge {f.edgeIndex + 1}</span>
              <button type="button" aria-label="Remove steps" onClick={() => removeFlight(terrace.id, f.id)}>
                Remove
              </button>
            </div>
            <div className="row">
              <label>
                Offset
                <LengthInput
                  key={`o-${f.offset}`}
                  value={f.offset}
                  testId={`flight-offset-${f.id}`}
                  errorTitle="That offset was not accepted"
                  onCommit={(m) => {
                    if (m < 0) return false
                    updateFlight(terrace.id, f.id, { offset: m })
                    return true
                  }}
                />
              </label>
              <label>
                Width
                <LengthInput
                  key={`w-${f.width}`}
                  value={f.width}
                  testId={`flight-width-${f.id}`}
                  errorTitle="That width was not accepted"
                  onCommit={(m) => {
                    if (m <= 0) return false
                    updateFlight(terrace.id, f.id, { width: m })
                    return true
                  }}
                />
              </label>
            </div>
            {info && (
              <p className="note" data-testid={`flight-info-${f.id}`}>
                {flightText(info)}
              </p>
            )}
          </div>
        )
      })}

      <p className="note" data-testid="wall-summary">
        Retaining wall on {wallEdges} edge{wallEdges === 1 ? '' : 's'}
      </p>
      <button type="button" data-testid="delete-terrace" onClick={() => deleteTerrace(terrace.id)}>
        Delete terrace
      </button>
    </section>
  )
}

export function GroundPanel() {
  const design = useTerrain()
  const { walls, flights } = useEdges()
  const mode = usePlotStore((s) => s.mode)
  const selectedId = usePlotStore((s) => s.selectedTerraceId)
  const { setExistingGround, selectTerrace, startTerrace } = usePlotStore.getState()

  if (mode === 'draw-terrace') return <DrawingHelp />

  const selected = design.terraces.find((t) => t.id === selectedId) ?? null
  const wallEdges = selected
    ? new Set(walls.filter((w) => w.terraceId === selected.id).map((w) => w.edgeIndex)).size
    : 0

  return (
    <>
      <section className="panel-section">
        <label className="field">
          Ground at the house
          <LengthInput
            key={`a-${design.existing.atHouse}`}
            value={design.existing.atHouse}
            testId="ground-at-house"
            errorTitle={HEIGHT_ERROR}
            onCommit={(m) => {
              setExistingGround({ atHouse: m })
              return true
            }}
          />
        </label>
        <label className="field">
          Fall towards the back
          <LengthInput
            key={`f-${design.existing.fall}`}
            value={design.existing.fall}
            testId="ground-fall"
            errorTitle={HEIGHT_ERROR}
            onCommit={(m) => {
              setExistingGround({ fall: m })
              return true
            }}
          />
        </label>
        <p className="note">Heights are measured from the back door (0 cm). A positive fall drops away from the house.</p>
      </section>

      <section className="panel-section">
        <h3>Terraces</h3>
        <ul className="terraces" data-testid="terrace-list">
          {design.terraces.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className={t.id === selectedId ? 'active' : ''}
                onClick={() => selectTerrace(t.id)}
              >
                <span>{t.name}</span>
                <span>
                  {formatLength(t.height)} · {GROUND_TYPES.find((g) => g.value === t.surface)?.label}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" data-testid="start-terrace" onClick={startTerrace}>
          Draw terrace
        </button>
      </section>

      {selected && <TerraceEditor terrace={selected} flights={flights} wallEdges={wallEdges} />}
    </>
  )
}
