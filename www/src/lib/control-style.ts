/**
 * Whether toggle buttons show icons (with tooltips naming them) or text: one site-wide preference, kept in
 * `localStorage` and switched from the speed dial or with Shift+I.
 */
import { showSetting, type Show } from 'tk-toggle'

export type ControlStyle = Show
export const controlStyle = showSetting('hbt:control-style')
export const useControlStyle = controlStyle.useShow
export const toggleControlStyle = controlStyle.toggle
