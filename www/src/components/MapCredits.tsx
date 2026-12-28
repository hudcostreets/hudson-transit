import { AttributionControl } from 'react-map-gl/maplibre'

/**
 * A map's credits, always open and at its bottom left, clear of the panels hbt puts at the bottom right (`/`'s
 * "Total"). Pair with `attributionControl={false}` on the map. MapLibre's default control is compact, folding them
 * into an (i) after any drag; hbt hides that (i) (`App.scss`), so folded they couldn't be shown again. Giving options
 * replaces MapLibre's defaults, its own credit with them, so that's restated.
 */
export function MapCredits() {
  return <AttributionControl
    position="bottom-left"
    compact={false}
    customAttribution='<a href="https://maplibre.org/" target="_blank">MapLibre</a>'
  />
}
