import { PauseIcon, PlayIcon } from './control-icons'
import { ToggleButton } from './Toggle'
import type { YearPlayer } from '../lib/year-player'

/** ▶ / ⏸ for a year control (`useYearPlayer`). An icon whatever the site's icons/text setting: ▶ and ⏸ need no words,
 *  and its width stays put as it plays and pauses. */
export function PlayButton({ player: { playing, toggle } }: { player: YearPlayer }) {
  const label = playing ? 'Pause' : 'Play through the years'
  return (
    <ToggleButton
      label={label}
      icon={playing ? <PauseIcon /> : <PlayIcon />}
      show="icons"
      tip={`${label} (y)`}
      pressed={playing}
      onChange={toggle}
    />
  )
}
