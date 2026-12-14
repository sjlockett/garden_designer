import type { GardenApi } from '../shared/api'
import type { usePlotStore } from './state/plotStore'

declare global {
  interface Window {
    gardenApi: GardenApi
    /** The active camera's position, updated each frame by CameraProbe (read by the end-to-end tests). */
    __gardenCamera?: { x: number; y: number; z: number }
    /** Test hooks set by TestProbe: project a world point to page (client) pixels with the current camera, and the plot store. */
    __gardenTest?: {
      toScreen(x: number, y: number, z: number): { x: number; y: number }
      store: typeof usePlotStore
      /** Replace the design with the performance stress design. */
      loadStress(): void
    }
  }
}
