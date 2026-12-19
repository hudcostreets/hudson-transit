import { FADED, ICON_COLORS, ICON_H, ICON_W, type IconColors, type IconMode, type IconShow, iconShapes, MONO_OPACITY } from '../lib/series-icons'

/** A plot icon (`iconShapes`), in series colors (`ICON_COLORS` by default) or `'mono'`. */
export function SeriesIcon({ mode, show, colors = ICON_COLORS }: { mode: IconMode, show: IconShow, colors?: IconColors }) {
  return (
    <svg width={ICON_W} height={ICON_H} viewBox={`0 0 ${ICON_W} ${ICON_H}`} aria-hidden className="series-icon">
      {iconShapes(mode, show).map((sh, k) => {
        const color = colors === 'mono' ? 'currentColor' : colors[sh.s]
        const base = colors === 'mono' ? MONO_OPACITY[sh.s] : 1
        const opacity = sh.faded ? base * FADED : base < 1 ? base : undefined
        return sh.kind === 'rect'
          ? <rect key={k} x={sh.x} y={sh.y} width={sh.w} height={sh.h} fill={color} opacity={opacity} />
          : <polyline key={k} points={sh.points.map(p => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={sh.width} strokeLinejoin="round" strokeLinecap="round" opacity={opacity} />
      })}
    </svg>
  )
}
