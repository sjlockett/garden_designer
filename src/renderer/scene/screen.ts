/** A canvas's place on the page, as from getBoundingClientRect(). */
export type ClientRect = { left: number; top: number; width: number; height: number }

/** Normalised device coordinates (-1..1, y up) to page (client) pixels for a canvas at `rect`. */
export function ndcToClient(ndc: { x: number; y: number }, rect: ClientRect): { x: number; y: number } {
  return { x: rect.left + ((ndc.x + 1) / 2) * rect.width, y: rect.top + ((1 - ndc.y) / 2) * rect.height }
}
