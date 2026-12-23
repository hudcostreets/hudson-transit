import { ICON_COLORS, ICON_H, ICON_W, type IconColors, type LabelMode, type LabelOff, type LabelOption, type LegendMode, type PlotMode, type ValueMode } from 'pltly/core'
import { SeriesIcon } from 'pltly/react/svg'
import { useControlStyle } from '../lib/control-style'
import Toggle, { ToggleButton, type ToggleOption } from './Toggle'

const MODE_LABELS: Record<PlotMode, string> = { stack: 'Stacked bars', group: 'Grouped bars', lines: 'Lines' }
const MODE_TEXT: Record<PlotMode, string> = { stack: 'Stacked', group: 'Grouped', lines: 'Lines' }

/** A plot's mode picker: an icon per mode the view allows (none when it allows one). */
export function ModeToggle({ modes, value, onChange }: {
  modes: readonly PlotMode[]
  value: PlotMode
  onChange: (mode: PlotMode) => void
}) {
  if (modes.length < 2) return null
  const options: ToggleOption<PlotMode>[] = modes.map(m => ({
    value: m,
    label: MODE_TEXT[m],
    icon: <SeriesIcon mode={m} show="all" />,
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

const LABEL_TEXT: Record<LabelMode, string> = { off: 'No labels', in: 'Inside', out: 'Above' }
const LABEL_TIPS: Record<LabelMode, string> = {
  off: 'No value labels',
  in: 'Values inside bars (where they fit)',
  out: 'Values above bars (stacked: each total)',
}

/** Two bars, with their value labels (short bars of text color) inside or above them, or none. */
function LabelIcon({ mode }: { mode: LabelMode }) {
  const bars = mode === 'out' ? [[3, 7], [11, 10]] : [[3, 3], [11, 7]]
  const base = ICON_H - 1
  return (
    <svg width={ICON_W} height={ICON_H} viewBox={`0 0 ${ICON_W} ${ICON_H}`} aria-hidden className="series-icon">
      {bars.map(([x, top], k) => (
        <rect key={k} x={x} y={top} width={6} height={base - top} fill={k ? ICON_COLORS.b : ICON_COLORS.a} />
      ))}
      {mode === 'in' && bars.map(([x, top], k) => (
        <rect key={`t${k}`} x={x + 1} y={(top + base) / 2 - 0.75} width={4} height={1.5} fill="#fff" />
      ))}
      {mode === 'out' && bars.map(([x, top], k) => (
        <rect key={`t${k}`} x={x + 1} y={top - 3} width={4} height={1.5} fill="currentColor" />
      ))}
    </svg>
  )
}

/** Why a label option is disabled, for its tooltip. */
const LABEL_OFF: Record<LabelOff, string> = {
  lines: 'lines have no value labels',
  total: 'every stack is 100%',
  narrow: 'the bars are too narrow here',
}

/** Value labels: none, inside, above. All three always show, so the row keeps its width as the plot's mode or value
 *  changes; the ones this plot can't draw are disabled, with a tooltip saying why. */
export function LabelToggle({ options, value, onChange }: {
  /** `seriesTraces(…).labelOptions` */
  options: readonly LabelOption[]
  value: LabelMode
  onChange: (m: LabelMode) => void
}) {
  const buttons: ToggleOption<LabelMode>[] = options.map(({ mode, off }) => ({
    value: mode,
    label: LABEL_TEXT[mode],
    icon: <LabelIcon mode={mode} />,
    tooltip: off ? `${LABEL_TIPS[mode]}: ${LABEL_OFF[off]}` : LABEL_TIPS[mode],
    disabled: !!off,
  }))
  return <Toggle options={buttons} value={value} onChange={onChange} className="mode-toggle" />
}

const LEGEND_TEXT: Record<LegendMode, string> = { solo: 'Solo', highlight: 'Highlight' }
const LEGEND_TIPS: Record<LegendMode, string> = {
  solo: 'Solo: clicking a legend item hides the others',
  highlight: 'Highlight: clicking a legend item fades the others',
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
        <ToggleButton active={on} onClick={() => onChange(on ? 'solo' : 'highlight')} tooltip={LEGEND_TIPS[value]}>
          {icons ? <SeriesIcon mode={plotMode} show="highlight" colors={colors} /> : LEGEND_TEXT.highlight}
        </ToggleButton>
      </span>
    )
  }
  const options: ToggleOption<LegendMode>[] = (['solo', 'highlight'] as const).map(m => ({
    value: m,
    label: LEGEND_TEXT[m],
    icon: <SeriesIcon mode={plotMode} show={m} colors={colors} />,
    tooltip: LEGEND_TIPS[m],
  }))
  return <Toggle options={options} value={value} onChange={onChange} className="mode-toggle" />
}
