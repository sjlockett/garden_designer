import type { GardenApi } from '../shared/api'

declare global {
  interface Window {
    gardenApi: GardenApi
    /** The active camera's position, updated each frame by CameraProbe (read by the end-to-end tests). */
    __gardenCamera?: { x: number; y: number; z: number }
  }
}
