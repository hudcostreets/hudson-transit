# `tk-tooltip` in place of `components/Tooltip.tsx`

**Update from the tk session, 2026-12-27:** the pin below is now `f61e2c3`, the newest `dist`. Pin every tk package at that one commit. `--tk-tip-z` now defaults to 10000 (it was 1100), above use-kbd's modals and still above `tk-multi-select`'s list.

From the tk session (`~/c/hccs/tk`), 2026-12-27. This is the first of three adoption specs. The other two, [`tk-multi-select.md`] and [`tk-toggle.md`], pass this spec's `Tooltip` into their packages as `Tip`, so do this one first.

## What hbt gains

[`tk-tooltip`] is one tooltip, built from six sites' copies, hbt's among them. It's published on tk's `dist` branch.

- **Keyboard focus opens a tip.** Tab onto a toggle or ▶ and its tip shows (a click's focus doesn't open it). Escape closes it, and it's announced (`role="tooltip"`, `aria-describedby`). hbt's tips open on hover only (tk's `specs/initial.md`).
- **Long tips wrap**, at 24em and at the room left in the viewport. hbt's are `white-space: nowrap`, so the longer ones run out as one line, past a phone's edge. Examples: `GROUP_OPTIONS`' "Color by sector. A sector's modes merge into its overall average when all of them are shown.", and the label toggles' tips saying why an option is off.
- **One tooltip in every slot**: toggles, `Abbr`, the logo legend, ▶, use-kbd's `SpeedDial`, and its `ShortcutsModal`, which shows native `title`s today.
- **An 80 ms hover delay.** A `TooltipGroup` around the app opens a neighbor's tip at once after the first, so moving along a row of toggles doesn't wait at each button.
- Options for later: `pinnable` (e.g. for `Abbr` on phones, which have no hover), `interactive`, `cell` and `arrow`.

## Inventory (hbt `5ec6648`)

| Where | Uses | Now | Becomes |
|---|---|---|---|
| `Abbr` (`Tooltip.tsx:6`) | 7, in the `<h2>`s of `ModeShareChart`, `PeakChart`, `ReverseChart`, `JobsChart`, `HourlyChart`, `HistoryChart` and `SectorChart` | `Tooltip` with `placement="top"`, around an `<abbr>` | The same, with `content` in place of `title` |
| `Tooltip`, the default export (`Tooltip.tsx:16`) | 2: `LogoLegend.tsx:339` (`placement="left"`) and `PlayButton.tsx:9`. ▶ renders in `GeoSankey`, and in `YearSlider` for `HourlyChart` and `NycFlowMap` | Floating UI, hover only, and off on touch screens (`70ba840`) | hbt's wrapper of tk's `Tooltip` |
| `SDTooltipRenderer` (`Tooltip.tsx:52`) | 1: `App.tsx:155`, the `SpeedDial` | | tk's `AnchorTooltip` |
| `TooltipButton` (`Toggle.tsx:26`) and `ToggleButton` (`:74`) | Every toggle option with a tip (23 `Toggle`s in 11 files, plus 22 plot toggles in 8 files through `PlotToggles.tsx`), and `UnifiedChart`'s annotations button | Their own Floating UI code | hbt's `Tooltip` around the button. [`tk-toggle.md`] then replaces `TooltipButton` |
| `ShortcutsModal` (`App.tsx:153`) | 1 | Native `title`s | `TitleTooltip` |

Left as they are:
- `UnifiedChart`'s `HoverTooltip`, `NycBubbleChart`'s `BubbleHoverTooltip` and `NycFlowMap`'s inline hover box. These are readouts placed at the data, not tips on an element.
- `PalettePicker`, a popover opened by a click.
- Native `title`s. These are on `MapControls.tsx:92`, `:102` and `:113` (the Width, Geo and Hit pad sliders, on both maps), on `GeoSankey.tsx:1245-1255` (the panel's sort, legend and fullscreen buttons), and on the ferry editor's six buttons at `:1206-1211`. Wrapping them in `Tooltip` is optional, here or later.

## Steps

1. **Pin** in `www/`:
   ```bash
   pnpm add "https://github.com/hudcostreets/tk#f61e2c36805da86604c382e7e1805ce69ff23e44&path:/js/packages/tk-tooltip"
   pnpm up @floating-ui/react
   ```
   `567bcac` is the newest `dist` commit (2026-12-27). Its `Tooltip` declares `ReactElement` as its return type. Pin the other two packages at the same SHA.

   The second command moves hbt's own `@floating-ui/react` from 0.27.19 to 0.27.20, the version tk's packages resolve. Without it the lockfile keeps both, and so does the bundle.
2. **Import tk's CSS from the entry chunk.** In `www/src/main.tsx:4`, add `import 'tk-tooltip/style.css'` before `import './index.css'`.

   `App.tsx` loads as a lazy chunk, and its components' CSS is split across two files that can load in either order. A tk stylesheet imported from a component can then load after `App.scss` and win its ties. The scratch check below hit this with the multi-select's overrides.
3. **`www/src/components/Tooltip.tsx`**: hbt's settings over tk's.
   ```tsx
   import type { ReactNode } from 'react'
   import { Tooltip as TkTooltip, type TooltipProps } from 'tk-tooltip'

   export { AnchorTooltip, TitleTooltip, TooltipGroup } from 'tk-tooltip'
   export type { TooltipProps } from 'tk-tooltip'

   /** hbt's tips: below their target, and for a mouse only, so a tap on a legend entry isn't taken by its tip. */
   export function Tooltip(props: TooltipProps) {
     return <TkTooltip placement="bottom" mouseOnly {...props} />
   }

   /** Inline abbreviation with tooltip on hover */
   export function Abbr({ title, children }: { title: string, children: ReactNode }) {
     return (
       <Tooltip content={title} placement="top">
         <abbr tabIndex={0} style={{ textDecoration: 'underline dotted', textUnderlineOffset: '0.15em', cursor: 'help' }}>{children}</abbr>
       </Tooltip>
     )
   }
   ```
   - **The two defaults** keep today's behavior. `placement="bottom"` is hbt's default placement, and `mouseOnly` is `70ba840`'s choice. A call can override either.
   - **The API changes**: a named `Tooltip` replaces the default export, and `content` replaces `title`. That's because the toggles' and pickers' `Tip` slots pass `{ content, children }`. So `LogoLegend.tsx:5,339` and `PlayButton.tsx:2,9` change their import and prop.
   - **`tabIndex={0}` on `<abbr>`** lets keyboard users open it. It's optional, and adds 7 tab stops in the headings.
   - **The child takes the tip's ref itself**, instead of being wrapped in an `inline-flex` `<span>`. `<abbr>`, `LogoLegend`'s `.logo-legend-content` `<div>` and ▶'s `<button>` are all DOM elements, so this works. Check the legend's layout.
4. **`App.tsx`**:
   - `:39`: `import { AnchorTooltip, TitleTooltip, TooltipGroup } from './components/Tooltip'`.
   - `:155`: `TooltipRenderer={AnchorTooltip}`. It's placed `'left'` by default, as `SDTooltipRenderer` was.
   - `:153`: `<ShortcutsModal editable TooltipComponent={TitleTooltip} />`.
   - Put a `<TooltipGroup>` around `<div className="app">` (`:128-150`).
5. **`Toggle.tsx`**: `TooltipButton` and `ToggleButton` drop their Floating UI code and wrap their `<button>` in `<Tooltip content={tip} mouseOnly={false}>`.
   - `mouseOnly={false}` keeps today's behavior: a toggle's tip opens on a tap too, since only `Tooltip.tsx`'s tips were made mouse-only.
   - `ToggleButton`'s `<button>` also gets the `aria-pressed={active}` it lacks.
   - Drop `useState` and the `@floating-ui/react` import.
6. **Styles.** tk's tips default to `Canvas` / `CanvasText`. To keep hbt's look, point tk's variables at the theme's own, in `App.scss`'s `:root` block after `--tooltip-border` (`:23`):
   ```scss
     --tk-tip-bg: var(--tooltip-bg);
     --tk-tip-fg: var(--text);
     --tk-tip-border: var(--tooltip-border);
     --tk-tip-font-size: 0.75rem;
     --tk-tip-padding: 0.25rem 0.5rem;
     --tk-tip-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
   ```
   - **Setting them once on `:root` covers both themes.** `data-theme` is on `<html>`, the element `:root` matches. So on `<html>`, `var(--tooltip-bg)` takes `[data-theme="light"]`'s value, or the `system` media block's, and the tips inherit it in their portal under `<body>`.
   - **Then delete `.toggle-tooltip`** (`Toggle.scss:80-91`). Nothing else uses it.
   - **Left at tk's defaults:** `--tk-tip-max-width` (24em; hbt's tips had no cap) and `--tk-tip-z` (1100, where hbt's was 1000; it sits above `tk-multi-select`'s list).
7. **e2e**: no test finds a tip today. Add tests for these:
   - Hovering an icon option shows a `getByRole('tooltip')` that names it.
   - Focusing the option with the keyboard shows the tip too.
   - The tip's background, text and border colors are `rgb(30, 42, 69)`, `rgb(224, 224, 224)` and `rgb(74, 111, 165)` in the dark theme, and `rgb(255, 255, 255)`, `rgb(51, 51, 51)` and `rgb(187, 187, 187)` in the light one.

   [`tk-toggle.md`]'s `toggle.spec.ts` covers all three. Until it lands, hover `TooltipButton`'s `<button>` instead of a `.tk-tg-option`.

## Checks

- `pnpm build`, `pnpm lint` (no new errors) and the e2e suite.
- In Chrome, in both themes, at desktop and phone widths:
  - an icon toggle's tip;
  - `Abbr` ("CBD", "Hub") in the headings;
  - the logo legend on `/` (`placement="left"`; on a phone, a tap on an entry should still pin it);
  - ▶, by hover and by Tab;
  - the `SpeedDial`, moving between its buttons;
  - `ShortcutsModal` (`?`).

## Checked before writing

In a scratch worktree of `5ec6648`:
- **This spec alone:** with steps 1-6 applied, `tsc -b`, `eslint` on the changed files, and `vite build` passed.
- **All three specs together:**
  - `tsc -b`, `vite build` and `vitest` (36 tests) passed.
  - `eslint` reports 34 errors, all in six files these specs don't touch. HEAD has 36.
  - e2e ran against `vite preview` of the build, so the tests that need the Worker skipped. These passed: `url-state`, `flow-map`, `year-player`, `plot-controls`, `theme`, `omnibar`, `pages`, `section-errors`, `section-spy` and the new `toggle.spec.ts`. That's 102 desktop tests, plus 10 phone tests with 3 skipped. The new test confirmed the tip's text on hover and on keyboard focus, and its colors in both themes.

Not checked: the look in Chrome by eye, `Abbr`, the legend's tips, the `SpeedDial`, and `ShortcutsModal`.

## What landed

- **Pin**: tk dist `7792415` (built from tk `14e97e6`), which the tk session asked for after `f61e2c3` and `a8db40e`. It's the version whose dropped-ref warning fires in Vite's development build. Rather than `pnpm add`, `package.json` was edited and `pnpm install` run: `pnpm add` also re-resolved about 20 unrelated transitive packages (puppeteer's `tar-fs`, `socks`, `yargs`, …). The lockfile diff is then only `tk-tooltip` and `@floating-ui/react` 0.27.19 → 0.27.20, with `react-dom` and `utils` following.
- **Steps 2–6** as written: `tk-tooltip/style.css` in `main.tsx`; `Tooltip.tsx` as above (named `Tooltip`, `content`, `tabIndex={0}` on `<abbr>`); `App.tsx`'s `AnchorTooltip`, `TitleTooltip` and `TooltipGroup`; `Toggle.tsx`'s two buttons wrapped in `<Tooltip mouseOnly={false}>`, with `aria-pressed` on `ToggleButton`; the `--tk-tip-*` variables; `.toggle-tooltip` deleted.
- **e2e**: `e2e/tooltip.spec.ts`, 5 tests. On `/history`, which draws no maps: an icon's tip on hover, with `aria-describedby`; on keyboard focus, closed by Escape; `Abbr` by hover and by focus; the colors in both themes. On `/nyc`: ▶'s tip, "Play through the years (y)", on focus.
- **Checks**:
  - `tsc -b`, `eslint` on the changed files, `vite build` and `vitest` (36) passed.
  - e2e: 148 passed, 3 failed. The failures were two `flow-map` tests and `section-spy`'s `p 1`…`p 6`, cold-start timeouts on the first map pages. Rerun on `main` at the same time, they failed the same way, with the machine's load average around 20.
- **In Chrome**, dark and light themes, at desktop width:
  - a toggle's tip;
  - `Abbr`, which wraps at the 24em cap, above;
  - the logo legend's tips, to the left;
  - the `SpeedDial`'s tip, following the pointer between buttons;
  - `ShortcutsModal`'s footer tips, above the modal.

  No dropped-ref warning in the console.
- **Not checked**: phone widths. They're checked with [`tk-toggle.md`], which replaces the toggles' buttons.

[`tk-tooltip`]: https://github.com/hudcostreets/tk/tree/main/js/packages/tk-tooltip
[`tk-multi-select.md`]: ../tk-multi-select.md
[`tk-toggle.md`]: ../tk-toggle.md
