import type { AttributionControlOptions } from 'maplibre-gl'

/**
 * The maps' credits, always open. MapLibre's default control is compact, folding them into an (i) after any drag; hbt
 * hides that (i) (`App.scss`), so folded they couldn't be shown again. Giving options replaces MapLibre's defaults,
 * its own credit with them, so that's restated.
 */
export const MAP_CREDITS: AttributionControlOptions = {
  compact: false,
  customAttribution: '<a href="https://maplibre.org/" target="_blank">MapLibre</a>',
}
