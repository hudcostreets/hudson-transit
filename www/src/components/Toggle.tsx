import type { ReactNode } from 'react'
import { useControlStyle } from '../lib/control-style'
import { Tooltip } from './Tooltip'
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
  const icon = useControlStyle() === 'icons' ? opt.icon : undefined
  const text = typeof opt.label === 'string' ? opt.label : undefined
  const tip = opt.tip ?? (icon ? text : undefined)

  return (
    <Tooltip content={tip} mouseOnly={false}>
      <button
        className={[active && 'active', opt.disabled && 'disabled', (icon || text === undefined) && 'icon'].filter(Boolean).join(' ')}
        onClick={opt.disabled ? undefined : onClick}
        aria-label={icon || text === undefined ? text ?? opt.tip : undefined}
        aria-pressed={active}
        aria-disabled={opt.disabled || undefined}
      >
        {icon ?? opt.label}
      </button>
    </Tooltip>
  )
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
