import { usePlotStore } from '../state/plotStore'
import { catalogueDragType, labelOf, sizeLabel } from '../objects/catalogue'
import type { CatalogueId } from '../objects/types'

/** Click to start placing `id`, or drag it into the garden. */
export function CatalogueButton({ id }: { id: CatalogueId }) {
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
