/**
 * Metric units. 1 scene unit = 1 metre throughout the app.
 */

const NUMBER = String.raw`\d+(?:[.,]\d+)?`

// "<n> [mm|cm|m]", optionally followed by "<n> [cm]" when the first unit is m (e.g. "1 m 20 cm", "1m20").
const LENGTH_PATTERN = new RegExp(
  String.raw`^(-)?(${NUMBER})\s*(mm|cm|m)?(?:\s*(${NUMBER})\s*(cm)?)?$`,
  'i'
)

const UNIT_TO_METRES: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1 }

function toNumber(text: string): number {
  return Number(text.replace(',', '.'))
}

/**
 * Parse a length typed by the user into metres.
 * Accepts m, cm or mm (a bare number means metres), a decimal comma,
 * and compound "1 m 20 cm" / "1m20". Returns null if the text is not a valid length.
 */
export function parseLength(input: string): number | null {
  const match = LENGTH_PATTERN.exec(input.trim())
  if (!match) return null

  const [, sign, first, firstUnitRaw, second] = match
  const firstUnit = (firstUnitRaw ?? 'm').toLowerCase()

  if (second !== undefined && firstUnitRaw?.toLowerCase() !== 'm') return null

  let metres = toNumber(first) * UNIT_TO_METRES[firstUnit]
  if (second !== undefined) metres += toNumber(second) * UNIT_TO_METRES.cm

  return sign ? -metres : metres
}

/** Format a length in metres: cm below 1 m (to 0.1 cm), otherwise m to 2 decimal places. */
export function formatLength(metres: number): string {
  if (Math.abs(metres) < 1) {
    const cm = Math.round(metres * 1000) / 10
    return `${Object.is(cm, -0) ? 0 : cm} cm`
  }
  return `${metres.toFixed(2)} m`
}

/** Format an area in square metres to 2 decimal places. */
export function formatArea(squareMetres: number): string {
  return `${squareMetres.toFixed(2)} m²`
}

/** Cubic metres of water as litres, to about three figures: "about 1,840 litres". */
export function formatLitres(cubicMetres: number): string {
  const litres = cubicMetres * 1000
  const step = litres >= 1000 ? 10 : 1
  return `about ${(Math.round(litres / step) * step).toLocaleString('en-GB')} litres`
}
