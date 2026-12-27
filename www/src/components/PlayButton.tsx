import { PauseIcon, PlayIcon } from './control-icons'
import { Tooltip } from './Tooltip'
import type { YearPlayer } from '../lib/year-player'

/** ▶ / ⏸ for a year control (`useYearPlayer`). */
export function PlayButton({ player: { playing, toggle } }: { player: YearPlayer }) {
  const label = playing ? 'Pause' : 'Play through the years'
  return (
    <Tooltip content={`${label} (y)`}>
      <button
        type="button"
        className={`toggle-standalone play-button${playing ? ' active' : ''}`}
        aria-label={label}
        aria-pressed={playing}
        onClick={toggle}
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
      </button>
    </Tooltip>
  )
}
