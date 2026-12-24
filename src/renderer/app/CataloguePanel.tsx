import { usePlotStore } from '../state/plotStore'
import { CATALOGUE, catalogueDragType, labelOf, sizeLabel } from '../objects/catalogue'
import type { CatalogueId } from '../objects/types'
import { PondButton } from './PondPanel'

function CatalogueButton({ id }: { id: CatalogueId }) {
  const pressed = usePlotStore((s) => s.mode === 'place' && s.placeId === id)
  return (
    <button
      type="button"
      data-testid={`place-${id}`}
      aria-pressed={pressed}
      className={pressed ? 'active' : ''}
      title={sizeLabel(id)}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(catalogueDragType(id), id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onClick={() => (pressed ? usePlotStore.getState().stopPlacing() : usePlotStore.getState().startPlacing(id))}
    >
      {labelOf(id)}
    </button>
  )
}

export function CataloguePanel() {
  return (
    <>
      {CATALOGUE.map(({ group, ids }) => (
        <section className="panel-section" key={group}>
          <h3>{group}</h3>
          <div className="row" role="group" aria-label={group}>
            {group === 'Water' && <PondButton />}
            {ids.map((id) => (
              <CatalogueButton key={id} id={id} />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
