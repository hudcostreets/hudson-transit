import { useState, type ReactNode } from 'react'
import { useFloating, useHover, useInteractions, offset, flip, shift, FloatingPortal } from '@floating-ui/react'
import './Toggle.scss'

export interface ToggleOption<V extends string = string> {
  value: V
  label: ReactNode
  tooltip?: string
  /** Shown, but can't be picked (its tooltip says why). */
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

  return (
    <>
      <button
        ref={setReference}
        className={[active && 'active', opt.disabled && 'disabled'].filter(Boolean).join(' ')}
        onClick={opt.disabled ? undefined : onClick}
        aria-label={typeof opt.label === 'string' ? undefined : opt.tooltip}
        aria-pressed={active}
        aria-disabled={opt.disabled || undefined}
        {...getReferenceProps()}
      >
        {opt.label}
      </button>
      {opt.tooltip && open && (
        <FloatingPortal>
          <div
            ref={setFloating}
            className="toggle-tooltip"
            style={floatingStyles}
            {...getFloatingProps()}
          >
            {opt.tooltip}
          </div>
        </FloatingPortal>
      )}
    </>
  )
}

/** Standalone toggle button with active/inactive state + tooltip */
export function ToggleButton({ active, onClick, tooltip, children }: {
  active: boolean
  onClick: () => void
  tooltip?: string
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
      {tooltip && open && (
        <FloatingPortal>
          <div
            ref={setFloating}
            className="toggle-tooltip"
            style={floatingStyles}
            {...getFloatingProps()}
          >
            {tooltip}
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
