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
