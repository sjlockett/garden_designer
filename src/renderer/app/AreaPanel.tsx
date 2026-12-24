import { AREA_GROUPS, AREA_LABELS, BED_MATERIALS } from '../areas/areas'
import type { Area, AreaType, BedMaterial } from '../areas/types'
import { edgeLengths, polygonArea } from '../plot/geometry'
import { usePlotStore } from '../state/plotStore'
import { formatArea } from '../units/units'
import { LengthInput } from './LengthInput'
import { Stat } from './Stat'

function AreaButton({ type }: { type: AreaType }) {
  const pressed = usePlotStore((s) => s.mode === 'draw-area' && s.drawAreaType === type)
  return (
    <button
      type="button"
      data-testid={`draw-${type}`}
      aria-pressed={pressed}
      className={pressed ? 'active' : ''}
      title="Click, then draw the outline"
      onClick={() => (pressed ? usePlotStore.getState().cancelDrawing() : usePlotStore.getState().startArea(type))}
    >
      {AREA_LABELS[type]}
    </button>
  )
}

/** The catalogue's groups of areas, which are drawn as outlines and not placed. */
export function AreaCatalogue() {
  return (
    <>
      {AREA_GROUPS.map(({ group, types }) => (
        <section className="panel-section" key={group}>
          <h3>{group}</h3>
          <div className="row" role="group" aria-label={group}>
            {types.map((t) => (
              <AreaButton key={t} type={t} />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

/** The selected area's name, sizes and buttons. */
export function AreaFields({ area }: { area: Area }) {
  const { renameArea, endGroup, updateArea, setAreaEdgeLength, duplicateArea, deleteArea } = usePlotStore.getState()
  const { id } = area
  return (
    <section className="panel-section" data-testid="area-editor">
      <label className="field">
        Name
        <input
          key={`${id}-name`}
          value={area.name}
          data-testid="area-name"
          onChange={(e) => renameArea(id, e.target.value)}
          onBlur={endGroup}
        />
      </label>
      <Stat label="Area" value={formatArea(polygonArea(area.outline))} testId="area-size" />
      {area.type === 'raised-bed' && (
        <>
          <label className="field">
            Height
            <LengthInput
              key={`${id}-h-${area.height}`}
              value={area.height}
              testId="bed-height"
              errorTitle="Raised beds can be 15 cm to 1 m high"
              onCommit={(m) => updateArea(id, { height: m })}
            />
          </label>
          <label className="field">
            Material
            <select
              value={area.material}
              data-testid="bed-material"
              onChange={(e) => updateArea(id, { material: e.target.value as BedMaterial })}
            >
              {BED_MATERIALS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <h3>Edges</h3>
      <ol className="edges">
        {edgeLengths(area.outline).map((len, i) => (
          <li key={i}>
            <span>Edge {i + 1}</span>
            <LengthInput
              key={`${id}-${i}-${len.toFixed(6)}`}
              value={len}
              testId={`area-edge-input-${i}`}
              errorTitle="That length was not accepted"
              onCommit={(m) => setAreaEdgeLength(id, i, m)}
            />
          </li>
        ))}
      </ol>
      <div className="row">
        <button type="button" data-testid="duplicate-area" onClick={() => duplicateArea(id)}>
          Duplicate
        </button>
        <button type="button" data-testid="delete-area" onClick={() => deleteArea(id)}>
          Delete
        </button>
      </div>
    </section>
  )
}
