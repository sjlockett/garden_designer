import type { PlantForm } from './types'

export const SPECIES_GROUPS = ['Trees', 'Shrubs', 'Climbers', 'Flowers', 'Bulbs', 'Grasses and ferns'] as const
export type SpeciesGroup = (typeof SPECIES_GROUPS)[number]

/** A real plant. `form` decides the rules it follows; sizes are typical ones in a UK garden, in metres. `flat` is for a plant trained to a flat panel: its depth as a part of its spread. */
export type Species = { label: string; latin: string; group: SpeciesGroup; form: PlantForm; height: number; spread: number; flat?: number }

/** Common UK garden plants. The ids are saved in garden files, so never change or reuse one. */
const LIST = {
  'silver-birch': { label: 'Silver birch', latin: 'Betula pendula', group: 'Trees', form: 'tree', height: 6, spread: 3.5 },
  'tree-fern': { label: 'Tree fern', latin: 'Dicksonia antarctica', group: 'Trees', form: 'tree', height: 2.2, spread: 3 },
  'japanese-maple': { label: 'Japanese maple', latin: 'Acer palmatum', group: 'Trees', form: 'tree', height: 2.5, spread: 2.5 },
  apple: { label: 'Apple', latin: 'Malus domestica', group: 'Trees', form: 'tree', height: 4, spread: 3.5 },
  'crab-apple': { label: 'Crab apple', latin: 'Malus sylvestris', group: 'Trees', form: 'tree', height: 4.5, spread: 3.5 },
  cherry: { label: 'Flowering cherry', latin: 'Prunus serrulata', group: 'Trees', form: 'tree', height: 5, spread: 5 },
  magnolia: { label: 'Magnolia', latin: 'Magnolia × soulangeana', group: 'Trees', form: 'tree', height: 4, spread: 4 },
  rowan: { label: 'Rowan', latin: 'Sorbus aucuparia', group: 'Trees', form: 'tree', height: 7, spread: 4 },
  holly: { label: 'Holly', latin: 'Ilex aquifolium', group: 'Trees', form: 'tree', height: 5, spread: 3 },
  olive: { label: 'Olive', latin: 'Olea europaea', group: 'Trees', form: 'tree', height: 3, spread: 2 },
  bay: { label: 'Bay', latin: 'Laurus nobilis', group: 'Trees', form: 'tree', height: 2, spread: 0.95 },
  leylandii: { label: 'Leyland cypress', latin: 'Cupressus × leylandii', group: 'Trees', form: 'tree', height: 6, spread: 2.4 },
  'photinia-tree': { label: 'Photinia Red Robin tree', latin: "Photinia × fraseri 'Red Robin'", group: 'Trees', form: 'tree', height: 3.5, spread: 1.8 },
  'photinia-pleached': { label: 'Pleached Photinia Red Robin', latin: "Photinia × fraseri 'Red Robin'", group: 'Trees', form: 'tree', height: 3.2, spread: 1.5, flat: 0.3 },
  lavender: { label: 'Lavender', latin: 'Lavandula angustifolia', group: 'Shrubs', form: 'shrub', height: 0.6, spread: 0.8 },
  rose: { label: 'Rose', latin: 'Rosa', group: 'Shrubs', form: 'shrub', height: 1.2, spread: 1 },
  hydrangea: { label: 'Hydrangea', latin: 'Hydrangea macrophylla', group: 'Shrubs', form: 'shrub', height: 1.4, spread: 1.5 },
  rhododendron: { label: 'Rhododendron', latin: 'Rhododendron', group: 'Shrubs', form: 'shrub', height: 2, spread: 2 },
  camellia: { label: 'Camellia', latin: 'Camellia japonica', group: 'Shrubs', form: 'shrub', height: 2.2, spread: 1.7 },
  buddleja: { label: 'Buddleja', latin: 'Buddleja davidii', group: 'Shrubs', form: 'shrub', height: 2.5, spread: 2.4 },
  fuchsia: { label: 'Fuchsia', latin: 'Fuchsia magellanica', group: 'Shrubs', form: 'shrub', height: 1.1, spread: 1.1 },
  box: { label: 'Box', latin: 'Buxus sempervirens', group: 'Shrubs', form: 'shrub', height: 0.85, spread: 0.9 },
  forsythia: { label: 'Forsythia', latin: 'Forsythia × intermedia', group: 'Shrubs', form: 'shrub', height: 2, spread: 2 },
  lilac: { label: 'Lilac', latin: 'Syringa vulgaris', group: 'Shrubs', form: 'shrub', height: 3, spread: 2.5 },
  viburnum: { label: 'Viburnum', latin: 'Viburnum tinus', group: 'Shrubs', form: 'shrub', height: 1.8, spread: 1.8 },
  hebe: { label: 'Hebe', latin: 'Hebe', group: 'Shrubs', form: 'shrub', height: 0.8, spread: 1 },
  pieris: { label: 'Pieris', latin: 'Pieris japonica', group: 'Shrubs', form: 'shrub', height: 1.5, spread: 1.4 },
  photinia: { label: 'Photinia', latin: 'Photinia × fraseri', group: 'Shrubs', form: 'shrub', height: 2.5, spread: 1.9 },
  choisya: { label: 'Mexican orange blossom', latin: 'Choisya ternata', group: 'Shrubs', form: 'shrub', height: 1.5, spread: 1.6 },
  rosemary: { label: 'Rosemary', latin: 'Salvia rosmarinus', group: 'Shrubs', form: 'shrub', height: 1, spread: 0.9 },
  skimmia: { label: 'Skimmia', latin: 'Skimmia japonica', group: 'Shrubs', form: 'shrub', height: 1, spread: 1 },
  clematis: { label: 'Clematis', latin: 'Clematis', group: 'Climbers', form: 'shrub', height: 2.1, spread: 0.9 },
  wisteria: { label: 'Wisteria', latin: 'Wisteria sinensis', group: 'Climbers', form: 'shrub', height: 2.2, spread: 2 },
  honeysuckle: { label: 'Honeysuckle', latin: 'Lonicera periclymenum', group: 'Climbers', form: 'shrub', height: 2.1, spread: 0.9 },
  ivy: { label: 'Ivy', latin: 'Hedera helix', group: 'Climbers', form: 'shrub', height: 2.1, spread: 0.9 },
  'star-jasmine': { label: 'Star jasmine', latin: 'Trachelospermum jasminoides', group: 'Climbers', form: 'shrub', height: 2.1, spread: 0.9 },
  hosta: { label: 'Hosta', latin: 'Hosta', group: 'Flowers', form: 'perennial', height: 0.6, spread: 0.9 },
  geranium: { label: 'Hardy geranium', latin: 'Geranium', group: 'Flowers', form: 'perennial', height: 0.45, spread: 0.6 },
  foxglove: { label: 'Foxglove', latin: 'Digitalis purpurea', group: 'Flowers', form: 'perennial', height: 1.5, spread: 0.5 },
  delphinium: { label: 'Delphinium', latin: 'Delphinium elatum', group: 'Flowers', form: 'perennial', height: 1.7, spread: 0.6 },
  lupin: { label: 'Lupin', latin: 'Lupinus polyphyllus', group: 'Flowers', form: 'perennial', height: 1, spread: 0.75 },
  peony: { label: 'Peony', latin: 'Paeonia lactiflora', group: 'Flowers', form: 'perennial', height: 0.85, spread: 0.9 },
  echinacea: { label: 'Coneflower', latin: 'Echinacea purpurea', group: 'Flowers', form: 'perennial', height: 0.9, spread: 0.5 },
  rudbeckia: { label: 'Black-eyed Susan', latin: 'Rudbeckia fulgida', group: 'Flowers', form: 'perennial', height: 0.7, spread: 0.55 },
  aster: { label: 'Aster', latin: 'Aster amellus', group: 'Flowers', form: 'perennial', height: 0.75, spread: 0.6 },
  penstemon: { label: 'Penstemon', latin: 'Penstemon', group: 'Flowers', form: 'perennial', height: 0.75, spread: 0.5 },
  salvia: { label: 'Salvia', latin: 'Salvia nemorosa', group: 'Flowers', form: 'perennial', height: 0.6, spread: 0.5 },
  heuchera: { label: 'Heuchera', latin: 'Heuchera', group: 'Flowers', form: 'perennial', height: 0.5, spread: 0.45 },
  sedum: { label: 'Sedum', latin: 'Hylotelephium spectabile', group: 'Flowers', form: 'perennial', height: 0.45, spread: 0.5 },
  agapanthus: { label: 'Agapanthus', latin: 'Agapanthus', group: 'Flowers', form: 'perennial', height: 0.95, spread: 0.6 },
  crocosmia: { label: 'Crocosmia', latin: 'Crocosmia', group: 'Flowers', form: 'perennial', height: 0.95, spread: 0.7 },
  hellebore: { label: 'Hellebore', latin: 'Helleborus × hybridus', group: 'Flowers', form: 'perennial', height: 0.42, spread: 0.5 },
  daffodil: { label: 'Daffodil', latin: 'Narcissus', group: 'Bulbs', form: 'perennial', height: 0.4, spread: 0.4 },
  tulip: { label: 'Tulip', latin: 'Tulipa', group: 'Bulbs', form: 'perennial', height: 0.48, spread: 0.38 },
  allium: { label: 'Allium', latin: 'Allium hollandicum', group: 'Bulbs', form: 'perennial', height: 0.9, spread: 0.5 },
  'feather-grass': { label: 'Feather grass', latin: 'Nassella tenuissima', group: 'Grasses and ferns', form: 'grass', height: 0.6, spread: 0.6 },
  'male-fern': { label: 'Male fern', latin: 'Dryopteris filix-mas', group: 'Grasses and ferns', form: 'perennial', height: 0.9, spread: 1.05 }
} satisfies Record<string, Species>

export type SpeciesId = keyof typeof LIST
export const SPECIES: Record<SpeciesId, Species> = LIST
export const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[]

/** The plants whose common or Latin name has every word of `text` in it; all of them for an empty search. */
export function findSpecies(text: string): SpeciesId[] {
  const words = text.toLowerCase().split(/\s+/).filter((w) => w !== '')
  return SPECIES_IDS.filter((id) => words.every((w) => `${SPECIES[id].label} ${SPECIES[id].latin}`.toLowerCase().includes(w)))
}
