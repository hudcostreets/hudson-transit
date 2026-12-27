# `tk-multi-select` in place of `FilterDropdown`

**Update from the tk session, 2026-12-27:** the pin below is now `f61e2c3`, the newest `dist`. Pin every tk package at that one commit. tk now has `--tk-ms-button-fg` (falling back to `--tk-ms-fg`) and `--tk-ms-button-padding`, both in its README, so use them in place of the class rule. The list's labels reset `margin`.

From the tk session (`~/c/hccs/tk`), 2026-12-27. Do [`tk-tooltip.md`] first: this spec passes its `Tooltip` in as `Tip`.

## What hbt gains

[`tk-multi-select`] is path's picker, now shared by path, ctbk, hbt and disky. It took two of its features from hbt's `FilterDropdown`: flipping upward near the foot of the page, and locking the last checked item.

- **Keyboard use.** Escape closes the list, and focus moves into it and back. "only" is a button keyboard users can reach; hbt's is a `<span>` with an `onClick`.
- **The list is in a portal**, so no ancestor's `overflow` clips it. It's sized to the viewport: its width is capped at 24em and long labels wrap.
- **`defaults`**: the button looks filtered only when the selection differs from the app's default. Sectors default to the four big ones, so `?cs=` is left out of the URL there. Yet today the button reads "4 sectors" with the filtered border in the default view.
- Fixes and features from the other sites, such as nested groups, links and a tip per item.

## Inventory (hbt `5ec6648`)

`FilterDropdown` (`components/FilterDropdown.tsx`, 148 lines, plus 117 lines of `FilterDropdown.scss`) is hbt's only multi-select. It has 2 uses, both in `/history`'s #crowding section: Sectors (`CrowdingChart.tsx:375`) and Modes (`:376`).

Out of scope, being single choices: `PalettePicker` (a popover of color schemes) and `GeoSankey`'s year `<select>` (`:1328`).

| `FilterDropdown` | `MultiSelect` |
|---|---|
| `items: { value, label, color? }[]` | The same (`Item`, which also takes `href` and `tip`) |
| `selected`, `onChange` | The same. `onChange` gets `items`' order, as hbt's does |
| `label` | The same. It's shown as given: "4 Sectors", not "4 sectors" |
| `groups` | `groupSections={[{ groups }]}`. Neither picker uses it |
| `disabled` | The same. Neither picker uses it |
| The last checked row is locked | `empty="lock"` |
| An empty `selected` means all | The same under `'lock'` |
| | New: `defaults`, `summary`, `Tip`, `panelProps`, `nestedGroups`, `renderLink` |

Other differences, which need no workaround:
- **The "SECTORS" / "MODES" heading over the items goes.** tk shows the items' heading only under headed group sections, and neither picker has groups.
- **Placement** is `'bottom-start'`; hbt's was a centered `'bottom'`. The list still flips upward at the foot of `/history`.
- **pltly's `data-pltly-keep-pin` (path's gotcha) doesn't apply.** hbt's plots are on pltly's SVG backend. Its only outside handler dismisses a custom hover box when a tap lands anywhere outside the plot, the controls included, so a tap in the list does what a tap on the controls does now. No `panelProps` is needed.
- **No themed `button` rule in hbt outranks `.tk-ms-only`** (path's other gotcha). hbt's `button` rules are scoped, to `.section-error` and the ferry editor.

## Steps

1. **Pin**, at the SHA [`tk-tooltip.md`] uses:
   ```bash
   pnpm add "https://github.com/hudcostreets/tk#f61e2c36805da86604c382e7e1805ce69ff23e44&path:/js/packages/tk-multi-select"
   ```
   In `main.tsx`, add `import 'tk-multi-select/style.css'` beside `tk-tooltip`'s import. It belongs in the entry chunk, so that `App.scss` loads after it ([`tk-tooltip.md`] step 2).
2. **`www/src/components/MultiSelect.tsx`** (new), with hbt's settings:
   ```tsx
   import { MultiSelect as TkMultiSelect, type MultiSelectProps } from 'tk-multi-select'
   import { Tooltip } from './Tooltip'

   export type { Item } from 'tk-multi-select'

   /** `tk-multi-select`'s dropdown, with hbt's settings: the last checked item can't be unchecked, and items' tips are
    *  hbt's `Tooltip`. */
   export function MultiSelect<T extends string>(props: MultiSelectProps<T>) {
     return <TkMultiSelect empty="lock" Tip={Tooltip} {...props} />
   }
   ```
   `Tip` renders items' `tip`s. Neither picker has any yet; it's there for the next picker that does.
3. **`CrowdingChart.tsx`**:
   - `:13`: `import { MultiSelect, type Item } from './MultiSelect'`.
   - `:85-86`: replace `FilterItem<…>` with `Item<…>`.
   - `:375-376`:
     ```tsx
     <MultiSelect label="Sectors" items={SECTOR_ITEMS} selected={sectors} onChange={setSectors} defaults={MAIN_SECTORS} />
     <MultiSelect label="Modes" items={MODE_ITEMS} selected={modes} onChange={setModes} />
     ```
   - Delete `FilterDropdown.tsx` and `FilterDropdown.scss`. Nothing else imports them.
4. **`empty` and `defaults`, per picker.** Both pickers keep `'lock'`, hbt's behavior, through the wrapper. Alternatives, for the user to choose:
   - Sectors could take `'default'`: unchecking the last sector would go back to the four.
   - Modes could take `'all'`.

   `defaults={MAIN_SECTORS}` does change behavior. In the default view the Sectors button loses its filtered border and its brighter text. It gets them back whenever the selection differs from the four, "All Sectors" included. To keep today's look (filtered whenever any sector is hidden), leave `defaults` out. Modes default to all of them, so they need no `defaults`.
5. **Styles**, in `App.scss`'s `:root` block. The list is in a portal; `:root` covers both themes ([`tk-tooltip.md`] step 6):
   ```scss
     --tk-ms-bg: var(--bg-surface);
     --tk-ms-fg: var(--text);
     --tk-ms-button-bg: var(--toggle-bg);
     --tk-ms-border: var(--toggle-border);
     --tk-ms-divider: var(--toggle-border);
     --tk-ms-hover: var(--toggle-hover);
     --tk-ms-muted: var(--text-muted);
     --tk-ms-filtered: var(--toggle-active-bg);
     --tk-ms-font-size: 0.85rem;
     --tk-ms-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
   ```
   One variable can't style both the list and the button: `--tk-ms-fg` colors the list's text and the button's. So the button gets its own rule, also in `App.scss`:
   ```scss
   .tk-ms-button {
     margin-bottom: 0.5rem;
     padding: 0.3rem 0.6rem;
     color: var(--toggle-text);
     &[data-filtered] { color: var(--text); }
   }
   ```
   - **These match today's look**: the `<summary>`'s padding and text colors, and the `<details>`' bottom margin.
   - **The rule depends on CSS order.** It wins only because `App.scss` loads after tk's CSS, hence step 1's import in `main.tsx`. Before that move, the scratch check showed tk's `color` winning.
   - **`--tk-ms-button-bg`** is missing from the README's table, but `style.css` reads it.
   - **Left at tk's defaults:**
     - `--tk-ms-only-bg`, a translucent pill. hbt's was `--toggle-bg`, with `--toggle-active-bg` on hover.
     - `--tk-ms-max-width` and `--tk-ms-max-height`.
     - `--tk-ms-z`, 1000 as hbt's is.
6. **e2e**: `url-state.spec.ts`'s crowding test (`:108-127`) finds `details.filter-dropdown`'s `<summary>` and expects "4 sectors". Now:
   ```ts
   const sectors = page.locator('section#crowding').getByRole('button', { name: /^Sectors: / })
   // The list is in a portal under `<body>`, not inside the section
   const box = (name: string) => page.getByRole('dialog', { name: 'Sectors' }).getByRole('checkbox', { name, exact: true })
   await expect(sectors).toHaveAccessibleName('Sectors: 4 Sectors')
   ```
   - Then `sectors.click()` where the test clicked `summary`.
   - Expect `toHaveAccessibleName('Sectors: 5 Sectors')` where it expected `toHaveText('5 sectors')`.
   - The button's name starts with `label`. Its text also holds that prefix, visually hidden, and the caret, so check the accessible name rather than `toHaveText`.
7. **Check** with `pnpm build` and e2e. In Chrome, in both themes, on `/history`'s #crowding:
   - Both lists open, upward near the page foot.
   - "only" works, by mouse and keyboard.
   - The last checked item can't be unchecked.
   - Escape closes the list and refocuses the button.
   - `?cs=` and `?cm=` update as before.
   - At a 390px width, the list fits the screen.

## Checked before writing

In a scratch worktree of `5ec6648`, with all three specs applied (this one as above):
- `tsc -b`, `vite build` and `eslint` (no new errors) passed.
- The crowding test above passed against `vite preview` of the build, as did the rest of `url-state.spec.ts` and the phone suite's "fits the viewport's width".
- Measured against HEAD's build, the two buttons match: 32px tall with the same padding and colors, and the same 8px bottom margin.
- A screenshot showed the Sectors list flipping upward, as hbt's did.

Not checked: "only" and Escape by hand, the list in the light theme by eye, and a phone-width list.

## For the tk session

- **A `--tk-ms-button-fg` variable** (and perhaps `--tk-ms-button-padding`) would let a site color the button apart from the list without a class rule. A class rule only works when the site's CSS loads after tk's, which a lazy chunk can reverse.
- **The README's Styling table** doesn't list `--tk-ms-button-bg`.

## What landed

- **Pin**: tk dist `8f94c4e` (built from tk `2b80597`), per the tk session, for this package and `tk-tooltip` alike. It adds multi-select features hbt doesn't use (`inline`, `detail`, `searchable`, …). `tk-tooltip` and `tk-toggle` are unchanged between `7792415` and `8f94c4e`, so moving `tk-tooltip` keeps one tk pin.
- **Steps 1–4** as written. The wrapper sets `empty="lock"` for both pickers, and Sectors gets `defaults={MAIN_SECTORS}`. So in the default view its button doesn't look filtered.
- **Styles**: per the tk session's update, `--tk-ms-button-fg` (`--toggle-text`) and `--tk-ms-button-padding` (`0.3rem 0.6rem`) are on `:root` with the rest. `App.scss`'s rule is left with two things:
  - `.tk-ms-button { margin-bottom: 0.5rem }`, which tk's CSS doesn't set;
  - `&[data-filtered] { --tk-ms-button-fg: var(--text) }`, which sets a variable.

  Neither depends on which stylesheet loads last.
- **e2e**:
  - `url-state.spec.ts`'s crowding test, as in step 6, also checks `data-filtered`: absent at the four default sectors, present at five.
  - New `e2e/multi-select.spec.ts` checks Modes:
    - "Only Bus" writes `?cm=b`;
    - Bus's box is then checked and disabled (locked);
    - Escape closes the list and refocuses the button.
- **Checks**: `tsc -b`, `eslint` on the changed files, `vitest` (36) and e2e (152) passed.
- **In Chrome**:
  - **Dark theme.** Both buttons are 32px tall, in `--toggle-text`, with an 8px bottom margin. Sectors isn't filtered at its default. Its list opens upward at the foot of the page.
  - **Light theme, by keyboard:**
    - Focus starts on the first box that isn't locked.
    - Tab reaches "Only Bus", and Enter picks it.
    - Escape closes the list and refocuses the button, whose filtered text is `--text`.
- **Not checked**: a 390px width. It's checked with `tk-toggle.md`.

[`tk-multi-select`]: https://github.com/hudcostreets/tk/tree/main/js/packages/tk-multi-select
[`tk-tooltip.md`]: tk-tooltip.md
