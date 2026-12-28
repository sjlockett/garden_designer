import type { BufferGeometry } from 'three'
import type { SpeciesId } from '../../objects/types'
import type { Detail } from './builder'
import * as flowers from './flowers'
import { birch, hosta, lavender, treeFern } from './models'
import * as woody from './woody'

/** Each plant's model and the size it is made at, in metres; drawing scales it to the plant's own height and spread. */
export const MODELS: Record<SpeciesId, { make: (detail: Detail) => BufferGeometry; height: number; spread: number }> = {
  'silver-birch': { make: birch, height: 6, spread: 4 },
  'tree-fern': { make: treeFern, height: 2.1, spread: 3 },
  'japanese-maple': { make: woody.japaneseMaple, height: 2.5, spread: 2.5 },
  apple: { make: woody.apple, height: 4, spread: 3.5 },
  'crab-apple': { make: woody.crabApple, height: 4.5, spread: 3.5 },
  cherry: { make: woody.cherry, height: 5, spread: 5 },
  magnolia: { make: woody.magnolia, height: 4, spread: 4 },
  rowan: { make: woody.rowan, height: 7, spread: 4 },
  holly: { make: woody.holly, height: 5, spread: 3 },
  olive: { make: woody.olive, height: 3, spread: 2 },
  bay: { make: woody.bay, height: 2, spread: 0.95 },
  leylandii: { make: woody.leylandii, height: 6, spread: 2.4 },
  'photinia-tree': { make: woody.photiniaTree, height: 3.5, spread: 1.8 },
  'photinia-pleached': { make: woody.photiniaPleached, height: 3.2, spread: 1.5 },
  lavender: { make: lavender, height: 0.64, spread: 0.84 },
  rose: { make: woody.rose, height: 1.2, spread: 1 },
  hydrangea: { make: woody.hydrangea, height: 1.4, spread: 1.5 },
  rhododendron: { make: woody.rhododendron, height: 2, spread: 2 },
  camellia: { make: woody.camellia, height: 2.2, spread: 1.7 },
  buddleja: { make: woody.buddleja, height: 2.5, spread: 2.4 },
  fuchsia: { make: woody.fuchsia, height: 1.1, spread: 1.1 },
  box: { make: woody.box, height: 0.85, spread: 0.9 },
  forsythia: { make: woody.forsythia, height: 2, spread: 2 },
  lilac: { make: woody.lilac, height: 3, spread: 2.5 },
  viburnum: { make: woody.viburnum, height: 1.8, spread: 1.8 },
  hebe: { make: woody.hebe, height: 0.8, spread: 1 },
  pieris: { make: woody.pieris, height: 1.5, spread: 1.4 },
  photinia: { make: woody.photinia, height: 2.5, spread: 1.9 },
  choisya: { make: woody.choisya, height: 1.5, spread: 1.6 },
  rosemary: { make: woody.rosemary, height: 1, spread: 0.9 },
  skimmia: { make: woody.skimmia, height: 1, spread: 1 },
  clematis: { make: woody.clematis, height: 2.1, spread: 0.9 },
  wisteria: { make: woody.wisteria, height: 2.2, spread: 2 },
  honeysuckle: { make: woody.honeysuckle, height: 2.1, spread: 0.9 },
  ivy: { make: woody.ivy, height: 2.1, spread: 0.9 },
  'star-jasmine': { make: woody.starJasmine, height: 2.1, spread: 0.9 },
  hosta: { make: hosta, height: 0.62, spread: 0.9 },
  geranium: { make: flowers.geranium, height: 0.45, spread: 0.6 },
  foxglove: { make: flowers.foxglove, height: 1.5, spread: 0.5 },
  delphinium: { make: flowers.delphinium, height: 1.7, spread: 0.6 },
  lupin: { make: flowers.lupin, height: 1, spread: 0.75 },
  peony: { make: flowers.peony, height: 0.85, spread: 0.9 },
  echinacea: { make: flowers.echinacea, height: 0.9, spread: 0.5 },
  rudbeckia: { make: flowers.rudbeckia, height: 0.7, spread: 0.55 },
  aster: { make: flowers.aster, height: 0.75, spread: 0.6 },
  penstemon: { make: flowers.penstemon, height: 0.75, spread: 0.5 },
  salvia: { make: flowers.salvia, height: 0.6, spread: 0.5 },
  heuchera: { make: flowers.heuchera, height: 0.5, spread: 0.45 },
  sedum: { make: flowers.sedum, height: 0.45, spread: 0.5 },
  agapanthus: { make: flowers.agapanthus, height: 0.95, spread: 0.6 },
  crocosmia: { make: flowers.crocosmia, height: 0.95, spread: 0.7 },
  hellebore: { make: flowers.hellebore, height: 0.42, spread: 0.5 },
  daffodil: { make: flowers.daffodil, height: 0.4, spread: 0.4 },
  tulip: { make: flowers.tulip, height: 0.48, spread: 0.38 },
  allium: { make: flowers.allium, height: 0.9, spread: 0.5 },
  'feather-grass': { make: flowers.featherGrass, height: 0.6, spread: 0.6 },
  'male-fern': { make: flowers.maleFern, height: 0.9, spread: 1.05 }
}

const made = new Map<string, BufferGeometry>()

/** The model of a plant at a level of detail: made on first use and then shared, so never dispose of it. */
export function plantGeometry(species: SpeciesId, detail: Detail): BufferGeometry {
  const key = `${species}-${detail}`
  let g = made.get(key)
  if (g === undefined) {
    g = MODELS[species].make(detail)
    made.set(key, g)
  }
  return g
}

/** True when `plantGeometry` can answer at once. */
export const isMade = (species: SpeciesId, detail: Detail): boolean => made.has(`${species}-${detail}`)

export const triangles = (g: BufferGeometry): number => g.getAttribute('position').count / 3
