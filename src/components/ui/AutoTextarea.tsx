import { useEffect, useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react'
import { isReadonlyDemo } from '../../lib/demoSession'

// Textarea that grows with its content instead of clipping / scrolling.
// Works for both controlled (value) and uncontrolled (defaultValue) usage.
export default function AutoTextarea({
  className = '',
  onInput,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const fit = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }

  // Re-fit when the controlled value changes; the empty-dep effect covers mount
  // (and the initial defaultValue for uncontrolled use).
  useLayoutEffect(fit, [props.value])
  useEffect(fit, [])

  return (
    <textarea
      ref={ref}
      className={`resize-none overflow-hidden ${className}`}
      onInput={(e) => {
        fit()
        onInput?.(e)
      }}
      {...props}
      readOnly={isReadonlyDemo() || props.readOnly}
    />
  )
}
