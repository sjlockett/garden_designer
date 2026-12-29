import { useState } from 'react'
import { findSpecies, SPECIES, SPECIES_GROUPS } from '../objects/species'
import { CatalogueButton } from './CatalogueButton'

/** The real plants, in groups that open and close, with a search over their common and Latin names. */
export function PlantPicker() {
  const [text, setText] = useState('')
  const [open, setOpen] = useState<readonly string[]>([])
  const searching = text.trim() !== ''
  const found = findSpecies(text)
  return (
    <section className="panel-section">
      <h3>Garden plants</h3>
      <input
        type="search"
        className="search"
        placeholder="Search by name"
        aria-label="Search plants"
        data-testid="plant-search"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {found.length === 0 && <p className="note">No plant matches “{text.trim()}”.</p>}
      {SPECIES_GROUPS.map((group) => {
        const ids = found.filter((id) => SPECIES[id].group === group)
        if (ids.length === 0) return null
        const shown = searching || open.includes(group)
        return (
          <div key={group} className="plant-group">
            <button
              type="button"
              className="plant-group-head"
              aria-expanded={shown}
              disabled={searching}
              data-testid={`plants-${group.split(' ')[0].toLowerCase()}`}
              onClick={() => setOpen(shown ? open.filter((g) => g !== group) : [...open, group])}
            >
              <span>
                {shown ? '▾' : '▸'} {group}
              </span>
              <span>{ids.length}</span>
            </button>
            {shown && (
              <div className="row" role="group" aria-label={group}>
                {ids.map((id) => (
                  <CatalogueButton key={id} id={id} />
                ))}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
