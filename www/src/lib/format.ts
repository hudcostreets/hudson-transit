/** A count in a sentence or label: `1.07M`, `448k`, or `950`. */
export function fmtCount(n: number): string {
  if (Math.round(n / 1000) >= 1000) return `${(n / 1e6).toFixed(2)}M`
  if (n >= 1000) return `${Math.round(n / 1000)}k`
  return Math.round(n).toLocaleString()
}
