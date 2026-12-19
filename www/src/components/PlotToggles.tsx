import type { PlotMode, ValueMode } from '../lib/plot-modes'
import { SeriesIcon } from './SeriesIcon'
import Toggle, { type ToggleOption } from './Toggle'

const MODE_LABELS: Record<PlotMode, string> = { stack: 'Stacked bars', group: 'Grouped bars', lines: 'Lines' }

/** A plot's mode picker: an icon per mode the view allows (none when it allows one). */
export function ModeToggle({ modes, value, onChange }: {
  modes: readonly PlotMode[]
  value: PlotMode
  onChange: (mode: PlotMode) => void
}) {
  if (modes.length < 2) return null
  const options: ToggleOption<PlotMode>[] = modes.map(m => ({
    value: m,
    label: <SeriesIcon mode={m} show="all" />,
    tooltip: MODE_LABELS[m],
  }))
  return <Toggle options={options} value={value} onChange={onChange} className="mode-toggle" />
}

/** Counts or percentages; `pctOf` names the base, for the tooltip ("each year's total"). */
export function ValueToggle({ value, onChange, pctOf, pctLabel = '%' }: {
  value: ValueMode
  onChange: (v: ValueMode) => void
  pctOf: string
  pctLabel?: string
}) {
  const options: ToggleOption<ValueMode>[] = [
    { value: 'n', label: '#', tooltip: 'Counts' },
    { value: 'pct', label: pctLabel, tooltip: `Percent of ${pctOf}` },
  ]
  return <Toggle options={options} value={value} onChange={onChange} />
}
