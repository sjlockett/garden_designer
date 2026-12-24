import { formatLength } from '../units/units'

/** One end of the tape: a spot in the garden and its height. */
export type TapePoint = { x: number; y: number; z: number }

/** Height differences below this are rounding, not a slope. */
const LEVEL = 0.005

export const tapeLength = (a: TapePoint, b: TapePoint): number => Math.hypot(b.x - a.x, b.z - a.z)

/** The level distance from a to b, and how much higher or lower b is: "3.20 m · 45 cm lower". */
export function tapeText(a: TapePoint, b: TapePoint): string {
  const rise = b.y - a.y
  const level = formatLength(tapeLength(a, b))
  return Math.abs(rise) < LEVEL ? level : `${level} · ${formatLength(Math.abs(rise))} ${rise > 0 ? 'higher' : 'lower'}`
}
