import { MultiSelect as TkMultiSelect, type MultiSelectProps } from 'tk-multi-select'
import { Tooltip } from './Tooltip'

export type { Item } from 'tk-multi-select'

/** `tk-multi-select`'s dropdown, with hbt's settings: the last checked item can't be unchecked, and items' tips are
 *  hbt's `Tooltip`. */
export function MultiSelect<T extends string>(props: MultiSelectProps<T>) {
  return <TkMultiSelect empty="lock" Tip={Tooltip} {...props} />
}
