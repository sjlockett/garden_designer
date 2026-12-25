import { Fragment } from 'react'
import { CATALOGUE } from '../objects/catalogue'
import { CatalogueButton } from './CatalogueButton'
import { PlantPicker } from './PlantPicker'
import { PondButton } from './PondPanel'

export function CataloguePanel() {
  return (
    <>
      {CATALOGUE.map(({ group, ids }) => (
        <Fragment key={group}>
        <section className="panel-section">
          <h3>{group === 'Plants' ? 'Simple plants' : group}</h3>
          <div className="row" role="group" aria-label={group}>
            {group === 'Water' && <PondButton />}
            {ids.map((id) => (
              <CatalogueButton key={id} id={id} />
            ))}
          </div>
        </section>
        {group === 'Plants' && <PlantPicker />}
        </Fragment>
      ))}
    </>
  )
}
