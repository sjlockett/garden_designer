/** A garden file's text and the name to show for it. */
export type GardenFile = { name: string; text: string }

export type StartupResult = {
  /** The last garden, if it could be read. */
  file: GardenFile | null
  /** The last garden's name when it could not be read. */
  missing: string | null
  /** Work that was never saved because the app ended unexpectedly. `savedAt` is in milliseconds. */
  recovery: (GardenFile & { savedAt: number }) | null
}
/** `cancelled`: the person closed the file dialog. */
export type OpenResult = { ok: true; file: GardenFile } | { ok: false; cancelled: true } | { ok: false; cancelled: false; name: string; error: string }
export type SaveResult = { ok: true; name: string } | { ok: false; cancelled: true } | { ok: false; cancelled: false; name: string; error: string }

/** What the menus and the window's close button ask for. `recent` is a place in the recent list. */
export type Command = { type: 'new' | 'open' | 'save' | 'save-as' | 'shortcuts' | 'close' } | { type: 'open-recent'; recent: number }

/**
 * The only bridge between the renderer and the main process.
 * The renderer has no Node.js access; everything that touches the
 * file system or the OS goes through this API (exposed by the preload script).
 * The main process keeps the current garden's path: the renderer never names one.
 */
export interface GardenApi {
  getVersion(): Promise<string>
  startup(): Promise<StartupResult>
  /** Read a garden chosen in a dialog, or from the recent list. It becomes the current one only on `acceptOpened`. */
  open(recent?: number): Promise<OpenResult>
  acceptOpened(): Promise<void>
  /** The renderer has started a new, untitled garden. */
  newGarden(): Promise<void>
  /** Save to the current file, asking where if there is none or `as` is set. */
  save(text: string, as: boolean): Promise<SaveResult>
  /** Write a safety copy. False if it could not be written. */
  autosave(text: string): Promise<boolean>
  /** Nothing is unsaved any more: don't offer the safety copy at the next start. */
  discardAutosave(): Promise<void>
  /** The recovered work is now the open garden. */
  acceptRecovery(): Promise<void>
  /** Close the window for good. `keepRecovery` leaves an unanswered recovery for the next start. */
  close(keepRecovery: boolean): Promise<void>
  /** The renderer can no longer answer: let the window close without asking it. */
  crashed(): Promise<void>
  onCommand(run: (command: Command) => void): void
}
