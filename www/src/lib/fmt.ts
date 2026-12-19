const { abs, round } = Math

const UNITS: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']]

/** A short label for a count: whole units from 10 up ("17k", "405k"), one decimal below ("9.6k", "1.5M"). */
export function fmtNum(v: number): string {
  const a = abs(v)
  for (const [scale, suffix] of UNITS) {
    if (a >= scale * 0.9995) {
      const x = v / scale
      return `${abs(x) >= 9.95 ? round(x) : round(x * 10) / 10}${suffix}`
    }
  }
  return String(round(v))
}

/** A short label for a fraction: whole percents from 10% up, one decimal below ("40%", "4.5%"). */
export function fmtPct(f: number): string {
  const p = f * 100
  return `${abs(p) >= 9.95 ? round(p) : round(p * 10) / 10}%`
}
