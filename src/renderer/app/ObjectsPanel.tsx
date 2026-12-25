import { useRef, useState, type KeyboardEvent } from 'react'
import { usePlotStore } from '../state/plotStore'
import type { GardenObject, Item, PlantForm } from '../objects/types'
import { AreaCatalogue, AreaFields } from './AreaPanel'
import { LengthInput } from './LengthInput'
import { LineCatalogue, LineFields } from './LinePanel'
import { PondFields } from './PondPanel'
import { DrawingHelp } from './PlotPanel'
import { CataloguePanel } from './CataloguePanel'
import { sizeLabel } from '../objects/catalogue'
import { ITEM_SPECS } from '../objects/items'
import { SPECIES } from '../objects/species'
import { isPondPlant, PLANT_FORMS } from '../objects/plant'

const NOT_ACCEPTED = 'That value was not accepted'

/** A number in degrees that applies on Enter / blur and cancels on Escape, like LengthInput. */
function DegreesInput(props: { value: number; onCommit: (degrees: number) => boolean; testId: string }) {
  const shown = String(Math.round(props.value * 100) / 100)
  const [text, setText] = useState(shown)
  const [error, setError] = useState(false)
  const cancelled = useRef(false)

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      return
    }
    if (text.trim() === shown) {
      setText(shown)
      return
    }
    const n = text.trim() === '' ? NaN : Number(text)
    const ok = Number.isFinite(n) && props.onCommit(n)
    setError(!ok)
    if (!ok) setText(shown)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur()
    else if (e.key === 'Escape') {
      cancelled.current = true
      setText(shown)
      setError(false)
      e.currentTarget.blur()
    }
  }

  return (
    <input
      className={error ? 'invalid' : ''}
      value={text}
      inputMode="decimal"
      data-testid={props.testId}
      title={error ? NOT_ACCEPTED : undefined}
      onChange={(e) => {
        setText(e.target.value)
        setError(false)
      }}
      onFocus={() => {
        cancelled.current = false
      }}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}

function ItemSizeFields({ object }: { object: Item }) {
  const { id } = object
  const spec = ITEM_SPECS[object.type]
  const fields = [
    { key: 'width', label: spec.round ? 'Diameter' : 'Width', testId: 'item-width' },
    { key: 'depth', label: 'Depth', testId: 'item-depth' },
    { key: 'height', label: 'Height', testId: 'item-height' },
  ] as const
  const shown = fields.filter((f) => spec.editable[f.key] !== undefined && !(spec.round && f.key === 'depth'))
  if (shown.length === 0) {
    return (
      <p className="field" data-testid="item-size">
        {sizeLabel(object.type)}
      </p>
    )
  }
  return (
    <>
      {shown.map((f) => (
        <label className="field" key={f.key}>
          {f.label}
          <LengthInput
            key={`${id}-${f.key}-${object[f.key]}`}
            value={object[f.key]}
            testId={f.testId}
            errorTitle={NOT_ACCEPTED}
            onCommit={(m) => usePlotStore.getState().updateItem(id, { [f.key]: m })}
          />
        </label>
      ))}
    </>
  )
}

function ObjectFields({ object }: { object: GardenObject }) {
  const { moveObject, setItemRotation, updatePlant, duplicateObject, deleteObject } = usePlotStore.getState()
  const { id, position } = object
  // A land plant can't become a pond plant where it stands, or the other way round.
  const forms = (Object.keys(PLANT_FORMS) as PlantForm[]).filter((f) => object.kind === 'plant' && isPondPlant(f) === isPondPlant(object.form))
  return (
    <section className="panel-section">
      <label className="field">
        Name
        <input
          key={`${id}-name`}
          value={object.name}
          data-testid="object-name"
          onChange={(e) => usePlotStore.getState().renameObject(id, e.target.value)}
          onBlur={() => usePlotStore.getState().endGroup()}
        />
      </label>
      <label className="field">
        X
        <LengthInput
          key={`${id}-x-${position.x}`}
          value={position.x}
          testId="object-x"
          errorTitle={NOT_ACCEPTED}
          onCommit={(m) => moveObject(id, { x: m, z: position.z }, { snap: false })}
        />
      </label>
      <label className="field">
        Z
        <LengthInput
          key={`${id}-z-${position.z}`}
          value={position.z}
          testId="object-z"
          errorTitle={NOT_ACCEPTED}
          onCommit={(m) => moveObject(id, { x: position.x, z: m }, { snap: false })}
        />
      </label>
      {object.kind === 'item' ? (
        <>
          <label className="field">
            Rotation (°)
            <DegreesInput
              key={`${id}-rot-${object.rotation}`}
              value={object.rotation}
              testId="object-rotation"
              onCommit={(d) => setItemRotation(id, d)}
            />
          </label>
          <ItemSizeFields object={object} />
        </>
      ) : (
        <>
          {object.species !== undefined && (
            <p className="field" data-testid="plant-latin">
              Plant <em>{SPECIES[object.species].latin}</em>
            </p>
          )}
          {object.species === undefined && (
          <label className="field">
            Form
            <select
              value={object.form}
              data-testid="plant-form"
              onChange={(e) => updatePlant(id, { form: e.target.value as PlantForm })}
            >
              {forms.map((f) => (
                <option key={f} value={f}>
                  {PLANT_FORMS[f].label}
                </option>
              ))}
            </select>
          </label>
          )}
          <label className="field">
            Height
            <LengthInput
              key={`${id}-h-${object.height}`}
              value={object.height}
              testId="plant-height"
              errorTitle={NOT_ACCEPTED}
              onCommit={(m) => updatePlant(id, { height: m })}
            />
          </label>
          <label className="field">
            Spread
            <LengthInput
              key={`${id}-s-${object.spread}`}
              value={object.spread}
              testId="plant-spread"
              errorTitle={NOT_ACCEPTED}
              onCommit={(m) => updatePlant(id, { spread: m })}
            />
          </label>
        </>
      )}
      <div className="row">
        <button type="button" data-testid="duplicate-object" onClick={() => duplicateObject(id)}>
          Duplicate
        </button>
        <button type="button" data-testid="delete-object" onClick={() => deleteObject(id)}>
          Delete
        </button>
      </div>
    </section>
  )
}

export function ObjectsPanel() {
  const selected = usePlotStore((s) => s.objects.find((o) => o.id === s.selectedObjectId) ?? null)
  const area = usePlotStore((s) => s.areas.find((a) => a.id === s.selectedAreaId) ?? null)
  const line = usePlotStore((s) => s.lines.find((l) => l.id === s.selectedLineId) ?? null)
  const drawing = usePlotStore((s) => s.mode === 'draw-area' || s.mode === 'draw-line' || s.mode === 'draw-pond')
  const pond = usePlotStore((s) => s.ponds.find((o) => o.id === s.selectedPondId) ?? null)
  return (
    <>
      <CataloguePanel />
      <AreaCatalogue />
      <LineCatalogue />
      {drawing && <DrawingHelp />}
      {selected && <ObjectFields object={selected} />}
      {area && <AreaFields area={area} />}
      {line && <LineFields line={line} />}
      {pond && <PondFields pond={pond} />}
    </>
  )
}
