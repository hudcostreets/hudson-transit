// Daily mode colors and stacking order for the all-sector mode charts (`ModeShareChart`,
// `HistoryChart`). Keys are `hourly.json`'s mode names.
export const MODE_COLORS: Record<string, string> = {
  Subway: '#3366cc',
  Auto: '#dc3912',
  Rail: '#ff9900',
  Bus: '#109618',
  Ferry: '#0099c6',
  Bicycle: '#66aa00',
  Tramway: '#990099',
}

// Bottom-to-top stacking order (most dominant at bottom)
export const MODE_ORDER = ['Subway', 'Auto', 'Rail', 'Bus', 'Ferry', 'Bicycle', 'Tramway']
