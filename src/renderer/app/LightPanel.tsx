import { LIGHT_LIMITS, setLight, useLightStore, type Light } from '../state/lightStore'

function Slider({ label, name, value }: { label: string; name: keyof Light; value: number }) {
  const [min, max] = LIGHT_LIMITS[name]
  return (
    <label className="slider">
      <span>{label}</span>
      <output>{value}°</output>
      <input type="range" min={min} max={max} step={5} value={value} data-testid={`light-${name}`} onChange={(e) => setLight({ [name]: Number(e.target.value) })} />
    </label>
  )
}

export function LightPanel() {
  const { direction, height } = useLightStore()
  return (
    <section className="panel-section">
      <h3>Light</h3>
      <Slider label="Direction" name="direction" value={direction} />
      <Slider label="Height" name="height" value={height} />
      <p className="note">Direction goes clockwise from the top of the top view. A lower light casts longer shadows.</p>
    </section>
  )
}
