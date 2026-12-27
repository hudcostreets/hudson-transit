import { Toggle as TkToggle, ToggleButton as TkToggleButton, type TipProps, type ToggleButtonProps, type ToggleProps } from 'tk-toggle'
import { useControlStyle } from '../lib/control-style'
import { Tooltip } from './Tooltip'

export type { ToggleOption } from 'tk-toggle'

/** A toggle's tips open on a tap too, unlike other tips: they name its icons. */
function ToggleTip(props: TipProps) {
  return <Tooltip {...props} mouseOnly={false} />
}

/** `tk-toggle`'s row of radios, with hbt's tips and the site's icons/text setting (`useControlStyle`). */
export default function Toggle<V extends string>(props: ToggleProps<V>) {
  return <TkToggle Tip={ToggleTip} show={useControlStyle()} {...props} />
}

/** `tk-toggle`'s on/off button (`<button aria-pressed>`), with hbt's tips and the site's icons/text setting. */
export function ToggleButton(props: ToggleButtonProps) {
  return <TkToggleButton Tip={ToggleTip} show={useControlStyle()} {...props} />
}
