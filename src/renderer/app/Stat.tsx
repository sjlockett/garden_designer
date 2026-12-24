/** A figure worked out from the design, in a row like the fields around it. */
export function Stat({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <p className="field">
      <span>{label}</span>
      <strong data-testid={testId}>{value}</strong>
    </p>
  )
}
