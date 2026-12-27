import type { IconColors, LabelMode, LabelOption, LegendMode, PlotMode, ValueMode } from 'pltly/core'
import { LEGEND_TEXT, LEGEND_TIPS, SeriesIcon, labelToggleOptions, legendModeToggleOptions, modeToggleOptions, valueToggleOptions } from 'pltly/react/svg'
import Toggle, { ToggleButton } from './Toggle'

/** A plot's mode picker: an icon per mode the view allows (none when it allows one). */
export function ModeToggle({ modes, value, onChange }: {
  modes: readonly PlotMode[]
  value: PlotMode
  onChange: (mode: PlotMode) => void
}) {
  if (modes.length < 2) return null
  return <Toggle aria-label="Plot mode" options={modeToggleOptions(modes)} value={value} onChange={onChange} />
}

/** Counts or percentages; `pctOf` names the base, for the tip ("each year's total"). */
export function ValueToggle({ value, onChange, pctOf, pctLabel }: {
  value: ValueMode
  onChange: (v: ValueMode) => void
  pctOf: string
  pctLabel?: string
}) {
  return <Toggle aria-label="Values" options={valueToggleOptions({ pctOf, pctLabel })} value={value} onChange={onChange} />
}

/** Value labels: none, inside, above. All three always show, so the row keeps its width as the plot's mode or value
 *  changes; the ones this plot can't draw are disabled, with a tip saying why. */
export function LabelToggle({ options, value, onChange }: {
  /** `seriesTraces(…).labelOptions` */
  options: readonly LabelOption[]
  value: LabelMode
  onChange: (m: LabelMode) => void
}) {
  return <Toggle aria-label="Value labels" options={labelToggleOptions(options)} value={value} onChange={onChange} />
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
  if (variant === 'switch') {
    return (
      <ToggleButton
        label={LEGEND_TEXT.highlight}
        icon={<SeriesIcon mode={plotMode} show="highlight" colors={colors} />}
        tip={LEGEND_TIPS[value]}
        pressed={value === 'highlight'}
        onChange={on => onChange(on ? 'highlight' : 'solo')}
      />
    )
  }
  return <Toggle aria-label="Legend clicks" options={legendModeToggleOptions(plotMode, colors)} value={value} onChange={onChange} />
}
