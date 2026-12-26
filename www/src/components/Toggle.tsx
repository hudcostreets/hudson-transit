import { useState, type ReactNode } from 'react'
import { useFloating, useHover, useInteractions, offset, flip, shift, FloatingPortal } from '@floating-ui/react'
import { useControlStyle } from '../lib/control-style'
import './Toggle.scss'

export interface ToggleOption<V extends string = string> {
  value: V
  /** Shown when buttons are set to text, or when there's no `icon`. */
  label: ReactNode
  /** Shown when buttons are set to icons (the default); the tip, or else the label, names it. */
  icon?: ReactNode
  /** Shown on hover. Default: the label, while the icon shows. */
  tip?: string
  /** Shown, but can't be picked (its tip says why). */
  disabled?: boolean
}

interface ToggleProps<V extends string = string> {
  options: ToggleOption<V>[]
  value: V
  onChange: (value: V) => void
  prefix?: ReactNode
  className?: string
}

function TooltipButton<V extends string>({ opt, active, onClick }: {
  opt: ToggleOption<V>
  active: boolean
  onClick: () => void
}) {
  const [open, setOpen] = useState(false)
  const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom',
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  })
  const hover = useHover(context)
  const { getReferenceProps, getFloatingProps } = useInteractions([hover])
  const icon = useControlStyle() === 'icons' ? opt.icon : undefined
  const text = typeof opt.label === 'string' ? opt.label : undefined
  const tip = opt.tip ?? (icon ? text : undefined)

  return (
    <>
      <button
        ref={setReference}
        className={[active && 'active', opt.disabled && 'disabled', (icon || text === undefined) && 'icon'].filter(Boolean).join(' ')}
        onClick={opt.disabled ? undefined : onClick}
        aria-label={icon || text === undefined ? text ?? opt.tip : undefined}
        aria-pressed={active}
        aria-disabled={opt.disabled || undefined}
        {...getReferenceProps()}
      >
        {icon ?? opt.label}
      </button>
      {tip && open && (
        <FloatingPortal>
          <div
            ref={setFloating}
            className="toggle-tooltip"
            style={floatingStyles}
            {...getFloatingProps()}
          >
            {tip}
          </div>
        </FloatingPortal>
      )}
    </>
  )
}

/** Standalone toggle button with active/inactive state + tip */
export function ToggleButton({ active, onClick, tip, children }: {
  active: boolean
  onClick: () => void
  tip?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const { refs: { setReference, setFloating }, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom',
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  })
  const hover = useHover(context)
  const { getReferenceProps, getFloatingProps } = useInteractions([hover])

  return (
    <>
      <button
        ref={setReference}
        className={`toggle-standalone${active ? ' active' : ''}`}
        onClick={onClick}
        {...getReferenceProps()}
      >
        {children}
      </button>
      {tip && open && (
        <FloatingPortal>
          <div
            ref={setFloating}
            className="toggle-tooltip"
            style={floatingStyles}
            {...getFloatingProps()}
          >
            {tip}
          </div>
        </FloatingPortal>
      )}
    </>
  )
}

export default function Toggle<V extends string>({ options, value, onChange, prefix, className }: ToggleProps<V>) {
  return (
    <div className={className ? `toggle ${className}` : 'toggle'}>
      {prefix && <span className="toggle-prefix">{prefix}</span>}
      {options.map(opt => (
        <TooltipButton
          key={opt.value}
          opt={opt}
          active={opt.value === value}
          onClick={() => onChange(opt.value)}
        />
      ))}
    </div>
  )
}
