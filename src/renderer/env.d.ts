import type { GardenApi } from '../shared/api'

declare global {
  interface Window {
    gardenApi: GardenApi
  }
}
