import { AttributionControl } from 'react-map-gl/maplibre'

/**
 * A map's credits, always open and at its bottom left, clear of the panels hbt puts at the bottom right (`/`'s
 * "Total"). Pair with `attributionControl={false}` on the map. MapLibre's default control is compact, folding them
 * into an (i) after any drag; hbt hides that (i) (`App.scss`), and CARTO's terms want them "Not hidden, faded or
 * behind a click" anyway. Only the basemap's credits (© OpenStreetMap contributors, © CARTO, from its style) must be
 * on the map: giving options replaces MapLibre's defaults, its own credit with them, which the footer gives instead.
 */
export function MapCredits() {
  return <AttributionControl position="bottom-left" compact={false} />
}
