/**
 * The only bridge between the renderer and the main process.
 * The renderer has no Node.js access; everything that touches the
 * file system or the OS goes through this API (exposed by the preload script).
 */
export interface GardenApi {
  getVersion(): Promise<string>
}
