/**
 * Icons for toggle buttons, at the plot toggles' size (20×16), drawn in `currentColor`. Each option keeps its text
 * label too, shown instead when the site's buttons are set to text (`useControlStyle`).
 */
import type { ReactNode } from 'react'

const { PI, sin, cos } = Math

function Icon({ children, fill = false }: { children: ReactNode, fill?: boolean }) {
  return (
    <svg
      className="ctl-icon" viewBox="0 0 20 16" width={20} height={16} aria-hidden
      fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

/** Into the box (the CBD) */
export const EnterIcon = () => <Icon>
  <rect x="10.5" y="2" width="8" height="12" rx="1.5" opacity={0.6} />
  <path d="M1.5 8h13M11.5 5l3 3-3 3" />
</Icon>

/** Out of the box */
export const LeaveIcon = () => <Icon>
  <rect x="10.5" y="2" width="8" height="12" rx="1.5" opacity={0.6} />
  <path d="M14.5 8h-13M4.5 5l-3 3 3 3" />
</Icon>

/** By mode: a transit vehicle, front on */
export const ModeIcon = () => <Icon>
  <rect x="5" y="1.5" width="10" height="11" rx="2.5" />
  <path d="M5 7h10M7.5 12.5v2M12.5 12.5v2" />
  <circle cx="7.6" cy="9.8" r="0.5" fill="currentColor" />
  <circle cx="12.4" cy="9.8" r="0.5" fill="currentColor" />
</Icon>

/** By sector: arrows converging on the box from every side */
export const SectorIcon = () => <Icon>
  <rect x="8" y="6" width="4" height="4" rx="0.8" fill="currentColor" />
  <path d="M1 8h4.5M3.8 6.3 5.5 8 3.8 9.7M19 8h-4.5M16.2 6.3 14.5 8l1.7 1.7M10 0.8v3M8.6 2.5 10 3.8l1.4-1.3M10 15.2v-3M8.6 13.5 10 12.2l1.4 1.3" />
</Icon>

/** Motor vehicles: a car */
export const CarIcon = () => <Icon>
  <path d="M2 11.5V9l2.2-4h11.6L18 9v2.5z" />
  <path d="M2 9h16" opacity={0.6} />
  <circle cx="5.5" cy="12.8" r="1.4" fill="currentColor" />
  <circle cx="14.5" cy="12.8" r="1.4" fill="currentColor" />
</Icon>

/** By crossing: routes across the river */
export const CrossingIcon = () => <Icon>
  <path d="M8 1c-1.8 2.3 1.8 4.7 0 7s1.8 4.7 0 7" opacity={0.5} />
  <path d="M1.5 4.5h15.5M14.8 2.5l2.2 2-2.2 2M1.5 11.5h15.5M14.8 9.5l2.2 2-2.2 2" />
</Icon>

/** A 12-hour clock with the hours from `from` to `to` filled in; the whole face for a day. */
export function ClockIcon({ from, to }: { from: number, to: number }) {
  const r = 6.5
  const at = (h: number) => {
    const a = (h % 12) / 12 * 2 * PI
    return `${(10 + r * sin(a)).toFixed(2)} ${(8 - r * cos(a)).toFixed(2)}`
  }
  const span = to - from
  return <Icon>
    <circle cx="10" cy="8" r={r} />
    {span >= 12
      ? <circle cx="10" cy="8" r={r} fill="currentColor" opacity={0.75} />
      : <path d={`M10 8L${at(from)}A${r} ${r} 0 ${span > 6 ? 1 : 0} 1 ${at(to)}Z`} fill="currentColor" stroke="none" />}
  </Icon>
}

/** One ribbon per trunk */
export const MergedIcon = () => <Icon fill>
  <path d="M1.5 5.5h11V3l6 5-6 5v-2.5h-11z" stroke="none" opacity={0.85} />
</Icon>

/** A ribbon per line */
export const SplitIcon = () => <Icon>
  <path d="M1.5 3.5h15M14.5 1.8l2 1.7-2 1.7M1.5 8h15M14.5 6.3l2 1.7-2 1.7M1.5 12.5h15M14.5 10.8l2 1.7-2 1.7" />
</Icon>

/** Y axis fit to the data: the line spans the plot */
export const FitIcon = () => <Icon>
  <path d="M2.5 1.5v13h16" opacity={0.6} />
  <path d="M5 12l3.5-7 3.5 4 4.5-7.5" />
</Icon>

/** Y axis from 0: the same line, up top, over a 0 */
export const ZeroIcon = () => <Icon>
  <path d="M5.5 1.5v13h13" opacity={0.6} />
  <path d="M7.5 6l3-3 3 2 4-3.5" />
  <text x="0.5" y="15" fontSize="6.5" fill="currentColor" stroke="none" fontFamily="sans-serif">0</text>
</Icon>

/** An axis break: a tear across the plot, with the spike above it */
export const BreakIcon = () => <Icon>
  <path d="M1 8.5l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5 2-1.5" opacity={0.6} />
  <path d="M2 13.5l4-1.5 3 1.5 2-2.5M11 5.5l1.2-4 1.3 4M13.5 11l2 2 2.5-1" />
</Icon>

/** Clipped: the spike runs off the top */
export const ClipIcon = () => <Icon>
  <path d="M1 2.5h18" strokeDasharray="1.5 2" opacity={0.6} />
  <path d="M2 13l4-1.5 3 1.5L11 .5l2.5 12.5 4.5-1.5" />
</Icon>

/** Play through the years */
export const PlayIcon = () => <Icon fill>
  <path d="M7 3.5v9l7.5-4.5z" />
</Icon>

/** Pause */
export const PauseIcon = () => <Icon fill>
  <rect x="6" y="3.5" width="2.6" height="9" rx="0.6" stroke="none" />
  <rect x="11.4" y="3.5" width="2.6" height="9" rx="0.6" stroke="none" />
</Icon>
