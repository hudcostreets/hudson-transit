import { codeParam } from 'use-prms'

export type Theme = 'dark' | 'light' | 'system'

export const THEMES: Theme[] = ['dark', 'light', 'system']

/** `?T=`: site-wide color theme, synced to `<html data-theme>` by `SiteActions`. */
export const themeParam = codeParam<Theme>('dark', [
  ['dark', 'd'], ['light', 'l'], ['system', 's'],
])
