import type { PlantForm, SpeciesId } from './types'

/** A real plant. `form` decides the rules it follows (where it may stand, whether it blocks the walker); sizes are typical ones in a UK garden, in metres. */
export type Species = { label: string; latin: string; form: PlantForm; height: number; spread: number }

export const SPECIES: Record<SpeciesId, Species> = {
  'silver-birch': { label: 'Silver birch', latin: 'Betula pendula', form: 'tree', height: 6, spread: 3.5 },
  'tree-fern': { label: 'Tree fern', latin: 'Dicksonia antarctica', form: 'tree', height: 2.2, spread: 3 },
  lavender: { label: 'Lavender', latin: 'Lavandula angustifolia', form: 'shrub', height: 0.6, spread: 0.8 },
  hosta: { label: 'Hosta', latin: 'Hosta', form: 'perennial', height: 0.6, spread: 0.9 }
}
export const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[]
