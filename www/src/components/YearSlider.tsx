/** A year slider over `years` (sorted, consecutive). */
export function YearSlider({ years, value, onChange }: {
  years: number[]
  value: number
  onChange: (y: number) => void
}) {
  return (
    <label className="slider-control">
      <span>Year</span>
      <input
        type="range"
        min={years[0]}
        max={years[years.length - 1]}
        step={1}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        aria-label="Year"
      />
      <span className="slider-value">{value}</span>
    </label>
  )
}
