import type { IconColors, LabelMode, LabelOption, LegendMode, PlotMode, ValueMode } from 'pltly/core'
import { LEGEND_TEXT, LEGEND_TIPS, SeriesIcon, labelToggleOptions, legendModeToggleOptions, modeToggleOptions, valueToggleOptions } from 'pltly/react/svg'
import { useControlStyle } from '../lib/control-style'
import Toggle, { ToggleButton } from './Toggle'

/** A plot's mode picker: an icon per mode the view allows (none when it allows one). */
export function ModeToggle({ modes, value, onChange }: {
  modes: readonly PlotMode[]
  value: PlotMode
  onChange: (mode: PlotMode) => void
}) {
  if (modes.length < 2) return null
  return <Toggle options={modeToggleOptions(modes)} value={value} onChange={onChange} className="mode-toggle" />
}

/** Counts or percentages; `pctOf` names the base, for the tip ("each year's total"). */
export function ValueToggle({ value, onChange, pctOf, pctLabel }: {
  value: ValueMode
  onChange: (v: ValueMode) => void
  pctOf: string
  pctLabel?: string
}) {
  return <Toggle options={valueToggleOptions({ pctOf, pctLabel })} value={value} onChange={onChange} />
}

/** Value labels: none, inside, above. All three always show, so the row keeps its width as the plot's mode or value
 *  changes; the ones this plot can't draw are disabled, with a tip saying why. */
export function LabelToggle({ options, value, onChange }: {
  /** `seriesTraces(…).labelOptions` */
  options: readonly LabelOption[]
  value: LabelMode
  onChange: (m: LabelMode) => void
}) {
  return <Toggle options={labelToggleOptions(options)} value={value} onChange={onChange} className="mode-toggle" />
}

/** SOLO / HIGHLIGHT, each icon drawn in the plot's mode (`plotMode`): as a `'pair'` of buttons, or one `'switch'`
 *  (HIGHLIGHT on or off). */
export function LegendModeToggle({ value, onChange, plotMode, variant = 'pair', colors }: {
  value: LegendMode
  onChange: (m: LegendMode) => void
  plotMode: PlotMode
  variant?: 'pair' | 'switch'
  colors?: IconColors
}) {
  const icons = useControlStyle() === 'icons'
  if (variant === 'switch') {
    const on = value === 'highlight'
    return (
      <span className="toggle mode-toggle">
        <ToggleButton active={on} onClick={() => onChange(on ? 'solo' : 'highlight')} tip={LEGEND_TIPS[value]}>
          {icons ? <SeriesIcon mode={plotMode} show="highlight" colors={colors} /> : LEGEND_TEXT.highlight}
        </ToggleButton>
      </span>
    )
  }
  return <Toggle options={legendModeToggleOptions(plotMode, colors)} value={value} onChange={onChange} className="mode-toggle" />
}
