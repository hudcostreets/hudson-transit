# `tk-toggle` in place of `components/Toggle.tsx`'s rows

**Update from the tk session, 2026-12-27:** the pin below is now `f61e2c3`, the newest `dist`. Pin every tk package at that one commit. tk's options are now `box-sizing: border-box`, so drop that from the `.tk-tg-option` rule. Disabled options are now `aria-disabled`, as `initial.md` planned: still focusable, so their tips open on keyboard focus, and the table row above changes. The open question about an `aria-pressed` on/off button is still open.

From the tk session (`~/c/hccs/tk`), 2026-12-27. Do [`tk-tooltip.md`] first: this spec passes its `Tooltip` in as `Tip`.

## What hbt gains

[`tk-toggle`] takes its features from hbt's `Toggle`: icons or text site-wide, a tip naming the option whose icon shows, and disabled options that keep their tips. Its markup comes from njt's `Segmented`.

- **Native radios.** Each row is a `<fieldset>` of radios. Arrow keys move and pick, each row is one tab stop, and screen readers say "2 of 3, selected". hbt's rows are buttons, announced one by one as pressed or not.
- **Each row gets a name** (`aria-label`). None has one now.
- **The icons/text setting** (`showSetting`) also reaches other copies of the package on the page, not only other tabs.
- **One toggle** shared with path, njt, ctbk and disky. pltly's plot-toggle options are already in its shape.

## Inventory (hbt `5ec6648`)

| What | Uses |
|---|---|
| `Toggle`, the default export of `components/Toggle.tsx` | 23 in 11 files: `CrowdingChart` 3, `GeoSankey` 2, `HistoryChart` 1, `HourlyChart` 2, `JobsChart` 1, `ModeShareChart` 1, `NycBubbleChart` 3, `NycFlowMap` 3, `ReverseChart` 1, `SectorChart` 2, `UnifiedChart` 4 |
| Plot toggles: `PlotToggles.tsx`'s `ModeToggle`, `ValueToggle`, `LabelToggle` and `LegendModeToggle` | 22 in 8 charts. Each renders a pltly option builder (`modeToggleOptions` etc., from `pltly/react/svg`) with hbt's `Toggle` |
| `ToggleButton`, a single on/off button with a tip | 1: `UnifiedChart.tsx:412`, the annotations button. `LegendModeToggle`'s `'switch'` variant also uses it, but no caller passes that variant. `PlayButton` borrows its `.toggle-standalone` look |
| `lib/control-style.ts`, the icons/text setting (key `hbt:control-style`) | `App.tsx:118-124` (the `SpeedDial`'s "Aa"), `SiteNav.tsx:56-58` (Shift+I, `controls:style`), `PlotToggles.tsx:46` and `Toggle.tsx:39` |

**The plot toggles** are in scope only as far as their renderer. pltly's option arrays are pltly's own, from its `plot-kit` spec and hbt's [`pltly-toggle-options.md`]. pltly's `ToggleOption`, with a `string` label and tip, already fits tk's, so `PlotToggles.tsx` only gains group names.

Left out:
- `ToggleButton` and ▶ are single on/off buttons, not one-of-several, and stay hbt's (a question for tk is below).
- `PalettePicker` picks one of several from a popover, and imports only the `ToggleOption` type.
- `GeoSankey`'s year `<select>`.

| hbt's `Toggle` | `tk-toggle`'s `Toggle` |
|---|---|
| `options: { value, label, icon?, tip?, disabled? }[]` | The same. tk's `tip` is `ReactNode` (hbt's was `string`) |
| `value`, `onChange` | The same. Picking the option that's on does nothing |
| `className` | Goes on the `<fieldset>` |
| `prefix` | `legend`. Nothing passes `prefix` |
| `useControlStyle()`, read inside | `show`, passed in by the wrapper |
| `TooltipButton`'s tip: `tip ?? (icon ? label : undefined)` | `Tip`, with the same rule |
| An icon button's `aria-label`: the label | The radio's name: the label, visually hidden beside the icon. So the e2e names stay the same |
| A disabled option: `aria-disabled`, still focusable | Native `disabled`: skipped by Tab, though its tip still opens on hover (a question for tk is below) |

## Steps

1. **Pin**, at the SHA [`tk-tooltip.md`] uses:
   ```bash
   pnpm add "https://github.com/hudcostreets/tk#f61e2c36805da86604c382e7e1805ce69ff23e44&path:/js/packages/tk-toggle"
   ```
   In `main.tsx`, add `import 'tk-toggle/style.css'` beside the other tk imports, in the entry chunk ([`tk-tooltip.md`] step 2).
2. **`lib/control-style.ts`** becomes tk's setting. It keeps the same key and the same exports, so `App.tsx`, `SiteNav.tsx` and `PlotToggles.tsx` don't change:
   ```ts
   /**
    * Whether toggle buttons show icons (with tooltips naming them) or text: one site-wide preference, kept in
    * `localStorage` and switched from the speed dial or with Shift+I.
    */
   import { showSetting, type Show } from 'tk-toggle'

   export type ControlStyle = Show
   export const controlStyle = showSetting('hbt:control-style')
   export const useControlStyle = controlStyle.useShow
   export const toggleControlStyle = controlStyle.toggle
   ```
   - Visitors keep their choice, since the key is the same.
   - `CONTROL_STYLES` and `setControlStyle` go: nothing outside the file uses them, and `controlStyle.set` replaces the latter.
3. **`components/Toggle.tsx`** becomes hbt's settings over tk's. It keeps the default export, the `ToggleOption` type and `ToggleButton` (with the tip from [`tk-tooltip.md`] step 5), so the 13 files importing from it don't change:
   ```tsx
   import type { ReactNode } from 'react'
   import { Toggle as TkToggle, type TipProps, type ToggleProps } from 'tk-toggle'
   import { useControlStyle } from '../lib/control-style'
   import { Tooltip } from './Tooltip'
   import './Toggle.scss'

   export type { ToggleOption } from 'tk-toggle'

   /** A toggle's tips open on a tap too, unlike other tips: they name its icons. */
   function ToggleTip(props: TipProps) {
     return <Tooltip {...props} mouseOnly={false} />
   }

   /** `tk-toggle`'s row of radios, with hbt's tips and the site's icons/text setting (`useControlStyle`). */
   export default function Toggle<V extends string>(props: ToggleProps<V>) {
     return <TkToggle Tip={ToggleTip} show={useControlStyle()} {...props} />
   }

   /** Standalone toggle button with active/inactive state + tip */
   export function ToggleButton({ active, onClick, tip, children }: {
     active: boolean
     onClick: () => void
     tip?: string
     children: ReactNode
   }) {
     return (
       <Tooltip content={tip} mouseOnly={false}>
         <button className={`toggle-standalone${active ? ' active' : ''}`} aria-pressed={active} onClick={onClick}>
           {children}
         </button>
       </Tooltip>
     )
   }
   ```
4. **Group names.**
   - In `PlotToggles.tsx`: `aria-label="Plot mode"` (`:13`), `"Values"` (`:23`), `"Value labels"` (`:34`) and `"Legend clicks"` (`:57`).
   - Give the other 23 an `aria-label` each, or a visible `legend`. Suggested names:
     - "Direction" for the `*_DIR_OPTIONS` rows;
     - "Time of day" for `timeToggleOptions`;
     - "Group by" for `GRAN_OPTIONS`, `GROUP_OPTIONS`, `BREAKDOWN_OPTIONS` and `BY_OPTIONS`;
     - "View" for `UnifiedChart`'s `VIEW_OPTIONS`;
     - "Subway lines" for `SUBWAY_OPTIONS`;
     - "Y axis" for `Y_RANGE_OPTIONS`;
     - "2020" for `SCALE_OPTIONS`.

     Where the names go is the user's call; the scratch check left them out.
5. **Styles**, in `App.scss`'s `:root` block, beside the `--tk-tip-*` variables:
   ```scss
     --tk-tg-bg: var(--toggle-bg);
     --tk-tg-fg: var(--toggle-text);
     --tk-tg-hover-bg: var(--toggle-hover);
     --tk-tg-on-bg: var(--toggle-active-bg);
     --tk-tg-on-fg: var(--toggle-active-text);
     --tk-tg-border: var(--toggle-border);
     --tk-tg-font-size: 0.85rem;
     --tk-tg-padding: 0.3rem 0.5rem;
     --tk-tg-icon-padding: 0.3rem 0.45rem;
     --tk-tg-disabled-opacity: 0.35;
   ```
   And two rules in `App.scss`, which need it to load after tk's CSS:
   ```scss
   .tk-tg { margin-bottom: 0.5rem; }
   .tk-tg-option { box-sizing: border-box; min-width: 2rem; transition: background 0.15s, color 0.15s; }
   ```
   - **`box-sizing` matters.** A `<label>` is content-box, unlike the `<button>`s it replaces. With `min-width: 2rem` alone, each icon option was 46px wide instead of 35px.
   - **Measured with both rules**, a two-icon row is 72×28 before and after, and the bottom margin is the same 8px. The on and off colors match.
   - **The one visible difference:** the option that's on no longer has a border of its own. tk draws one border around the row, with dividers between options.

   Then delete from `Toggle.scss` everything but `.toggle-standalone`: `.toggle`, `.toggle button…` and `.mode-toggle button` (`:1-58`). The `'switch'` variant's `<span className="toggle mode-toggle">` (`PlotToggles.tsx:50`) loses `.toggle`'s margin. Either delete that unused variant, along with `ToggleButton`'s import there, or leave it.
6. **e2e**: the buttons become radios.
   - In `url-state.spec.ts`, rename `button()` (`:70-71`) to `radio()`, which finds `getByRole('radio', { name, exact: true })`. Then:
     - `toHaveAttribute('aria-pressed', 'false')` becomes `not.toBeChecked()`;
     - `toHaveAttribute('aria-pressed', 'true')` becomes `toBeChecked()` (`:79`, `:83`, `:86`, `:94-95`).
   - In `flow-map.spec.ts:32`, `:34`, `:41` and `:42`, `getByRole('button', …)` becomes `getByRole('radio', …)`.
   - `year-player.spec.ts` keeps finding ▶ as a button with `aria-pressed`; it isn't a toggle row.
   - Add `e2e/toggle.spec.ts`. This version passed in the scratch check:
     ```ts
     import { test, expect, type Page } from './fixtures'

     /** Toggles (`tk-toggle`) and their tips (`tk-tooltip`): icons or text site-wide (Shift+I), each icon named by its tip. */

     const hourly = (page: Page) => page.locator('section#hourly')
     /** Each option of the hourly chart's direction toggle: [name, checked, showing its icon]. */
     const options = (page: Page) => hourly(page).getByRole('group').filter({ has: page.getByRole('radio', { name: 'Leaving' }) })
       .locator('.tk-tg-option').evaluateAll(ls => ls.map(l => [
         l.textContent, (l.querySelector('input') as HTMLInputElement).checked, l.hasAttribute('data-icon'),
       ]))

     test.describe('Toggles', () => {
       test('Shift+I switches every toggle between icons and text, and a reload keeps it', async ({ page }) => {
         await page.goto('/nyc')
         await expect.poll(() => options(page)).toEqual([['Entering', true, true], ['Leaving', false, true]])
         await page.keyboard.press('Shift+I')
         await expect.poll(() => options(page)).toEqual([['Entering', true, false], ['Leaving', false, false]])
         await page.reload()
         await expect.poll(() => options(page)).toEqual([['Entering', true, false], ['Leaving', false, false]])
       })

       test('an icon\'s tip names it, on hover and on keyboard focus; arrow keys pick', async ({ page }) => {
         await page.goto('/nyc')
         const leaving = hourly(page).getByRole('radio', { name: 'Leaving', exact: true })
         await leaving.locator('..').hover()
         await expect(page.getByRole('tooltip')).toHaveText('Leaving the CBD')
         await page.mouse.move(0, 0)
         await expect(page.getByRole('tooltip')).toHaveCount(0)
         await hourly(page).getByRole('radio', { name: 'Entering', exact: true }).focus()
         await page.keyboard.press('ArrowRight')
         await expect(leaving).toBeChecked()
         await expect(page.getByRole('tooltip')).toHaveText('Leaving the CBD')
       })

       test('the tips follow the theme', async ({ page }) => {
         const tipColors = async () => {
           await hourly(page).getByRole('radio', { name: 'Leaving', exact: true }).locator('..').hover()
           const tip = page.getByRole('tooltip')
           await expect(tip).toHaveText('Leaving the CBD')
           const colors = await tip.evaluate(t => { const s = getComputedStyle(t); return [s.backgroundColor, s.color, s.borderTopColor] })
           await page.mouse.move(0, 0)
           return colors
         }
         await page.goto('/nyc')
         const dark = await tipColors()
         await page.goto('/nyc?T=l')
         const light = await tipColors()
         expect([dark, light]).toEqual([
           ['rgb(30, 42, 69)', 'rgb(224, 224, 224)', 'rgb(74, 111, 165)'],
           ['rgb(255, 255, 255)', 'rgb(51, 51, 51)', 'rgb(187, 187, 187)'],
         ])
       })
     })
     ```
     A test for a second tab following the setting would add the one thing tk changed about the setting.
7. **Check** with `pnpm build`, `pnpm lint` and e2e. In Chrome, in both themes, at desktop and phone widths:
   - Every row: Tab reaches it once, arrow keys move and pick, and hovering or keyboard-focusing an icon shows its name.
   - The label toggles' disabled options (wherever `LabelToggle` disables one) still show their tips on hover.
   - Shift+I and the `SpeedDial`'s "Aa" switch every row, and a second tab follows.
   - Rows mixing icons and text (`UnifiedChart`'s view row: bubbles, #, %, vs. '19) line up.

## Checked before writing

In a scratch worktree of `5ec6648`, with all three specs applied (this one as above, minus step 4's 23 names):
- `tsc -b` passed with every call site unchanged, `PalettePicker` and `control-options.ts` included.
- `vite build`, `vitest` and `eslint` (no new errors) passed.
- e2e against `vite preview` of the build passed:
  - the radio versions of `url-state.spec.ts` (49 toggles, desktop) and `flow-map.spec.ts` (desktop and phone);
  - `plot-controls`, `theme`, `omnibar`, `pages` and `section-spy`;
  - the `toggle.spec.ts` above.
- The sizes and colors in step 5 were measured against HEAD's build.

Not checked: screen readers, disabled options' tips, a second tab following the setting, and the look in Chrome by eye (only screenshots of three control rows).

## For the tk session

- **A single on/off button**, a `<button aria-pressed>` with a tip. hbt's `ToggleButton` (annotations) and ▶ would use it, as would path's Notes button (path's `tk-toggle.md` step 8) and the `'switch'` variant of the legend-mode toggle. Until then each site keeps its own.
- **Disabled options and the keyboard.** `initial.md` planned `aria-disabled` and an ignored change, so a disabled option stays focusable and its tip ("why it's off") is reachable by keyboard. The package uses native `disabled`, so Tab skips the option and keyboard users never hear why. hbt's `LabelToggle` disables options with such tips. Nothing regresses here: today's options are focusable, but their tips don't open on focus.

## What landed

- **Pin**: tk dist `274915c` (built from tk `33f7b45`), for all three packages. It's `8f94c4e` plus the fix for the gap below; `tk-tooltip` and `tk-multi-select` are unchanged.
- **Steps 1–3** as written. `lib/control-style.ts` is tk's `showSetting('hbt:control-style')`, and `CONTROL_STYLES` and `setControlStyle` go.
- **`ToggleButton`**: tk added one (the question below). `Toggle.tsx` wraps it as it wraps `Toggle`, with `Tip={ToggleTip}` (tips open on a tap too) and `show={useControlStyle()}`. Three buttons use it:
  - **The annotations button**: `label="Annotations"`, 📝 as its icon, and its tip "Show annotations" / "Hide annotations". In text mode it reads "Annotations"; before, it showed 📝 either way.
  - **▶ / ⏸** (`PlayButton`), with `show="icons"` whatever the setting. ▶ and ⏸ need no words, and the text, "Play through the years", would be wide and change width at "Pause". Its name and tip are as before.
  - **`LegendModeToggle`'s `'switch'` variant**, still unused, without its wrapping `<span>`.

  With hbt's own `ToggleButton` gone, nothing used `.toggle-standalone`. So `Toggle.scss` is deleted entirely, as are `App.scss`'s `.play-button` rule and `PlotToggles.tsx`'s `className="mode-toggle"`s.
- **Step 4**: all 27 rows get an `aria-label`, a name for screen readers rather than a visible `legend`:
  - the plot toggles: "Plot mode", "Values", "Value labels" and "Legend clicks";
  - the rest, with the suggested names: "Direction", "Time of day", "Group by", "View", "Subway lines", "Y axis" and "2020".
- **Step 5** as written, less `box-sizing`, which tk sets now: `.tk-tg { margin-bottom: 0.5rem }` and `.tk-tg-option { min-width: 2rem; transition: … }`.
- **Step 6**:
  - `url-state.spec.ts` uses `radio()`, and `flow-map.spec.ts` finds radios.
  - `tooltip.spec.ts` hovers an option's `<label>`, which takes its tip.
  - New `e2e/toggle.spec.ts`, 5 tests. The theme-color test is in `tooltip.spec.ts`.
    - Shift+I switches the rows, and a reload keeps the setting.
    - A second tab follows the setting.
    - Arrow keys move along a row and pick, and the picked icon's tip names it.
    - Arrow keys reach a disabled option, whose tip says why it's off. It can't be picked, by key or by click.
    - The annotations button switches and follows text mode, while ▶ stays an icon.
- **Checks**:
  - `tsc -b`, `eslint` on the changed files (no errors; 2 warnings in `UnifiedChart` that were there before) and `vitest` (36) passed.
  - e2e: 156 passed before the second-tab test was added; `toggle.spec.ts` then passed 5 of 5.
- **In Chrome**, desktop width:
  - `/` in the dark theme with icons: joined rows with dividers, and the annotations button pressed.
  - `/` in the light theme in text mode: every row as text, and "Annotations" as a text button.
  - `/history` with lines: the label options fade, and their tip wraps.
  - The rows are 28px tall, against 27px in production. In `.toggle-bar`, the annotations button and `PalettePicker` stretch to 36px beside the rows. Production has the same, at 35px beside 27px.
- **At a phone's width** (Playwright's Pixel 7), both themes:
  - a tap on an icon option shows its tip;
  - the Sectors list, 197px wide in a 412px viewport, opens upward;
  - `/`'s chart controls wrap to two lines.
- **A gap, found and fixed in tk**: at `8f94c4e`, an option's tip set `aria-describedby` on its `<label>`, not its radio. So the radio had no accessible description (Chrome's accessibility tree: none). That matters where the tip says more than the option's name, such as a disabled option's reason or `GROUP_OPTIONS`' tips. tk `33f7b45` (dist `274915c`) moves the description onto the radio, with no API change.
  - After the repin, Chrome's accessibility tree gives `/history` #reverse's "By sector" radio the description "By the sector they left through", and its label has no `aria-describedby`.
  - `tooltip.spec.ts` now checks the radio's accessible description, and that the label has none.
  - e2e at `274915c`: 146 passed in the full run. The other 10 failed only by timing out on the map pages, with the load average at 62. Rerun on their own, all 10 passed.
- **Not checked**: screen readers themselves.

[`tk-toggle`]: https://github.com/hudcostreets/tk/tree/main/js/packages/tk-toggle
[`tk-tooltip.md`]: tk-tooltip.md
[`pltly-toggle-options.md`]: pltly-toggle-options.md
