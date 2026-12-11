import { useEffect, useRef, type TextareaHTMLAttributes } from 'react'
import { isReadonlyDemo } from '../lib/demoSession'

/* A textarea that grows with its content instead of scrolling it out of sight.
 * `minRows` sets the collapsed height; there is no max — the page scrolls. */

interface Props extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  minRows?: number
}

export default function AutoTextarea({ minRows = 2, className = '', value, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    /* box-sizing is border-box, so the borders have to be added back or the
     * last line gets clipped. */
    const borders = el.offsetHeight - el.clientHeight
    el.style.height = `${el.scrollHeight + borders}px`
  }, [value])

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      className={[className, 'resize-none overflow-hidden'].join(' ')}
      {...rest}
      readOnly={isReadonlyDemo() || rest.readOnly}
    />
  )
}
