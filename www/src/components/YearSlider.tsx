import { useYearPlayer } from '../lib/year-player'
import { PlayButton } from './PlayButton'

/** A year slider over `years` (sorted, consecutive), with a play button. `keys`: bind the year hotkeys
 *  (`useYearPlayer`); one slider per page should. */
export function YearSlider({ years, value, onChange, keys }: {
  years: number[]
  value: number
  onChange: (y: number) => void
  keys?: boolean
}) {
  const player = useYearPlayer(years, value, onChange, { keys })
  return (
    <span className="year-control">
      <PlayButton player={player} />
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
    </span>
  )
}
