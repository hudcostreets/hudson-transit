import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react'
import './FilterDropdown.scss'

export interface FilterItem<V extends string> {
  value: V
  label: string
  color?: string
}

/** A named subset, toggled (or solo'd) as one row above the individual items. */
export interface FilterGroup<V extends string> {
  label: string
  values: V[]
  color?: string
}

function Row({ label, color, checked, indeterminate = false, locked = false, onToggle, onSolo }: {
  label: string
  color?: string
  checked: boolean
  indeterminate?: boolean
  /** The last checked row can't be unchecked (an empty selection would mean "all" again) */
  locked?: boolean
  onToggle: () => void
  onSolo: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  const solo = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onSolo()
  }
  return (
    <div className="dropdown-row">
      <label>
        <input ref={ref} type="checkbox" checked={checked} disabled={locked} onChange={onToggle} />
        {color && <span className="color-swatch solo-target" style={{ backgroundColor: color }} onClick={solo} />}
        {label}
      </label>
      <span className="solo-link" onClick={solo}>only</span>
    </div>
  )
}

/** Multi-select dropdown: checkboxes, an "only" link per row, optional groups. Ported from PATH's
 *  `StationDropdown`. An empty `selected` means "all"; the UI never produces one (the last checked row
 *  is locked). */
export default function FilterDropdown<V extends string>({ items, selected, onChange, label, groups, disabled }: {
  items: FilterItem<V>[]
  selected: V[]
  onChange: (values: V[]) => void
  /** Plural noun, e.g. "Sectors" */
  label: string
  groups?: FilterGroup<V>[]
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDetailsElement>(null)
  // Opens below, or above when there's no room (e.g. controls at the foot of the page)
  const [reference, setReference] = useState<HTMLElement | null>(null)
  const [floating, setFloating] = useState<HTMLElement | null>(null)
  const { floatingStyles } = useFloating({
    open,
    elements: { reference, floating },
    placement: 'bottom',
    middleware: [offset(2), flip(), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  })
  const all = items.map(i => i.value)
  const active = selected.length ? selected : all
  const allSelected = active.length === all.length
  const summary = allSelected
    ? `All ${label.toLowerCase()}`
    : active.length === 1
      ? items.find(i => i.value === active[0])?.label ?? active[0]
      : `${active.length} ${label.toLowerCase()}`

  const toggle = (v: V) => onChange(active.includes(v) ? active.filter(s => s !== v) : all.filter(a => a === v || active.includes(a)))
  const lockedGroup = (values: V[]) => active.every(v => values.includes(v))

  useEffect(() => {
    if (!open) return
    const close = (e: globalThis.MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        ref.current.open = false
        setOpen(false)
      }
    }
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [open])

  return (
    <details
      ref={ref}
      className={`filter-dropdown${disabled ? ' disabled' : ''}${allSelected ? '' : ' filtered'}`}
      open={open && !disabled}
      onToggle={e => setOpen((e.target as HTMLDetailsElement).open)}
    >
      <summary ref={setReference}>{summary}</summary>
      <div className="filter-list" ref={setFloating} style={floatingStyles}>
        <label className="select-all">
          <input type="checkbox" checked={allSelected} disabled={allSelected} onChange={() => onChange(all)} />
          All {label.toLowerCase()}
        </label>
        {groups && groups.length > 0 && (
          <div className="group-section">
            {groups.map(g => {
              const n = g.values.filter(v => active.includes(v)).length
              return (
                <Row
                  key={g.label}
                  label={g.label}
                  color={g.color}
                  checked={n === g.values.length}
                  indeterminate={n > 0 && n < g.values.length}
                  locked={n === g.values.length && lockedGroup(g.values)}
                  onToggle={() => onChange(n === g.values.length
                    ? active.filter(v => !g.values.includes(v))
                    : all.filter(v => g.values.includes(v) || active.includes(v)))}
                  onSolo={() => onChange(all.filter(v => g.values.includes(v)))}
                />
              )
            })}
          </div>
        )}
        <div className="group-section">
          <div className="group-heading">{label}</div>
          {items.map(i => (
            <Row
              key={i.value}
              label={i.label}
              color={i.color}
              checked={active.includes(i.value)}
              locked={active.length === 1 && active[0] === i.value}
              onToggle={() => toggle(i.value)}
              onSolo={() => onChange([i.value])}
            />
          ))}
        </div>
      </div>
    </details>
  )
}
