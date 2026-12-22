# Animated map: cycle the time dimension on the existing bubble + flow maps

## Motivation

The two `hbt` maps today collapse the time dimension by *picking a year* (current default: '24). Letting the user **animate** the year/period dimension (or step through via a scrubber) tells a richer story: how did mode-share at each crossing/station shift year-over-year? Where did COVID's recovery happen first? Which crossings have been steadily growing vs. flat?

Closely parallel to a planned animation feature for `~/c/hccs/crashes` (crash map cycling year-over-year) — see `~/c/hccs/crashes/specs/plot-architecture.md` Plot 3. Both should share the same primitive (a `<TimeWindowAnimator>` from `pltly`, or local-but-borrowable).

## Scope (initial)

Animate the two existing maps in `hbt`:

1. **Bubble chart "NJ→NY passengers by mode/crossing"** (currently labeled `'24`) — animate the year picker so bubbles morph year-over-year. Color/position stays the same; size changes.
2. **"Passenger Flows by Mode" map** (currently labeled `'24`) — animate the year picker so arrow widths morph year-over-year.

Both already have a year selector in their bottom-controls row; animation is the upgrade.

## UX

Bottom-controls row gains:

- A **timeline scrubber**: thin horizontal bar with tick marks for each year in the data range. Click anywhere = jump to that year. Hover = preview-year label.
- A **play button** (▶ / ⏸). When playing: advances year every N ms (default 400ms, slider configurable).
- A **loop toggle**: when at last year, restart from first (default on).
- The existing discrete year picker stays; it reflects the current animation position.

Reference: `path`'s "Hour 2a" clock in the avg-hourly-entries map screenshot — small status indicator showing the current cycle position, clickable to jump.

## Implementation sketch

### Animation state

```ts
type AnimState = {
  values: number[]            // e.g. [2014, 2015, ..., 2024]
  current: number             // current value index
  playing: boolean
  loopMode: 'loop' | 'once' | 'pingpong'
  intervalMs: number
}
```

Single React context (`<AnimatorProvider>`) hosts state; components subscribe via `useAnimator()`. Each map's existing year-selector state becomes a derived `current` from the animator context.

### Tick loop

`requestAnimationFrame` or `setInterval(intervalMs)` while `playing`. On each tick: `current = (current + 1) % values.length` (or with loop/pingpong logic). State change triggers map re-render via the existing year-change hooks.

### Map-render adaptation

The two maps already accept a `year` prop. No structural changes — just feed `values[current]` instead of a hardcoded value. Transitions are stepwise (re-render per tick); a future polish step could interpolate bubble sizes / arrow widths between adjacent years for smoother animation.

### URL state

Year is currently in `useUrlState`/`use-prms`. Animation state probably *isn't* worth URL-persisting (it'd shred the URL on every tick). But the *current* year stays in the URL — pausing leaves a shareable URL pinned to the year you stopped at.

### Controls layout

Today's bottom row:

```
NJ→NY | NY→NJ   1hr 3hr day   '24 ▼   crossing | mode   🖍 🎨
```

Add (between year picker and crossing/mode):

```
[─────●─── '17–'24 ───]  [▶]  [400ms ▼]
```

## Cross-project primitive

Pull the animator out as a reusable primitive once both `hbt` and `crashes` need it (Plot 3 in the crashes plot-architecture spec). Candidate name `<TimeWindowAnimator>`; ideally lands in `pltly` so any project using pltly traces can wrap them.

Shape:
```tsx
<TimeWindowAnimator
  values={years}
  defaultValue={2024}
  onChange={year => setYear(year)}
  intervalMs={400}
/>
```

## Out of scope

- Sub-year animation (year-month / month-day) — postpone; year-only is the high-leverage cut.
- Bubble/arrow size interpolation between years — stepwise is fine for v1.
- Programmatic export of animated GIFs — separate later concern.
- Touch-friendly mobile controls — basic layout first, mobile polish later.

## Open questions

- Single shared scrubber covering both maps (synced), or one per map? Synced feels nicer if both are on screen, but they're on separate routes/sections today.
- Pingpong loop a useful mode here, or just `loop`/`once`? `path`'s avg-hourly map seems to just loop; probably enough.
- Does the year selector's `'24` short-form survive animation, or do we want full 2024 once a scrubber is visible? Cosmetic; punt.

## As done

- **One player per page, not per map.** The year is page-wide (`?y=`), so every year control plays the same timeline: `/nyc`'s two sliders (flow map, hourly chart) and `/`'s map dropdown each get a ▶ / ⏸ button (`PlayButton`). `lib/year-player.ts` keeps which control's timer is running in a small store, so the buttons all show ⏸ while any plays, pausing any stops it, and two timers never run at once.
- **Timing:** 900 ms a year (`YEAR_STEP_MS`), looping. Pressing ▶ on the last year starts over from the first. Dragging the slider while playing carries on from there.
- **Hotkeys** (`useYearPlayer(…, { keys: true })`, bound by the page's map only, so they're registered once): `y` play / pause, `[` / `]` previous / next year.
- **URL:** `?y=` updates on every step, by `replaceState` (use-prms' default), so playing doesn't fill the back button; pausing leaves a link to the year on screen.
- **Not done (yet):** speed control, a loop / once toggle, a ticked scrubber with hover preview (the existing slider serves), and interpolating sizes between years. `lib/year-player.ts` is React + use-kbd only, so `crashes` can borrow it, or it can move to pltly once both use it.
- **Open questions, answered:** synced (one page-wide timeline); loop only; the `'24` dropdown label on `/` stays.
