import { useRef, useState } from 'react'

const { max, min, round } = Math

type HandleProps = {
  height: number
  onResize: (h: number | null) => void
  minHeight?: number
  maxHeight?: number
}

/**
 * A bar under a map that drags its bottom edge, by mouse or touch (CSS `resize` takes neither touch nor a covered
 * corner), or with ↑/↓ when focused; a double click (or tap) goes back to the default height.
 */
export function MapResizeHandle({ height, onResize, minHeight = 200, maxHeight = 1400 }: HandleProps) {
  const drag = useRef<{ y: number, h: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const clamp = (h: number) => round(max(minHeight, min(maxHeight, h)))
  const end = () => { drag.current = null; setDragging(false) }
  return (
    <div
      className={`map-resize-handle${dragging ? ' dragging' : ''}`}
      role="separator"
      aria-orientation="horizontal"
      aria-label="Map height: drag, or ↑/↓; double-click to reset"
      aria-valuenow={height}
      aria-valuemin={minHeight}
      aria-valuemax={maxHeight}
      tabIndex={0}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { y: e.clientY, h: height }
        setDragging(true)
      }}
      onPointerMove={e => {
        const d = drag.current
        if (d) onResize(clamp(d.h + e.clientY - d.y))
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => onResize(null)}
      onKeyDown={e => {
        const step = e.shiftKey ? 100 : 20
        if (e.key === 'ArrowDown') onResize(clamp(height + step))
        else if (e.key === 'ArrowUp') onResize(clamp(height - step))
        else return
        e.preventDefault()
      }}
    >
      <span className="map-resize-grip" />
    </div>
  )
}
