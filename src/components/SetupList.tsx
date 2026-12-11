import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useT } from '../hooks/useT'

/* One setup per row. Typing filters the setups already used in the journal, so
 * the same pattern keeps the same name everywhere instead of drifting into
 * "Breakout", "breakout + retest", "BO retest". */

interface Props {
  value: string[]
  onChange: (v: string[]) => void
  suggestions: string[]
  max?: number
}

export default function SetupList({ value, onChange, suggestions, max = 12 }: Props) {
  const { t } = useT()
  const [openRow, setOpenRow] = useState<number | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const focusRef = useRef<number | null>(null)

  useEffect(() => {
    if (openRow == null) return
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpenRow(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenRow(null)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [openRow])

  /* autoFocus only fires on mount; clear the request once the new row has it. */
  useEffect(() => { focusRef.current = null })

  const setAt = (i: number, v: string) => onChange(value.map((s, j) => (j === i ? v : s)))
  const removeAt = (i: number) => {
    setOpenRow(null)
    onChange(value.filter((_, j) => j !== i))
  }
  const addRow = () => {
    focusRef.current = value.length
    onChange([...value, ''])
  }

  const matchesFor = (i: number): string[] => {
    const q = value[i].trim().toLowerCase()
    const taken = new Set(value.filter((_, j) => j !== i).map((s) => s.trim().toLowerCase()))
    return suggestions
      .filter((s) => !taken.has(s.trim().toLowerCase()))
      .filter((s) => (q ? s.toLowerCase().includes(q) && s.toLowerCase() !== q : true))
      .slice(0, 8)
  }

  return (
    <div ref={wrapRef}>
      {value.length === 0 && (
        <p className="mb-2.5 text-[12.5px] leading-relaxed text-ink-100">{t('plans.detail.setupsEmpty')}</p>
      )}

      {value.length > 0 && (
        <div className="mb-2 space-y-1.5">
          {value.map((s, i) => {
            const matches = openRow === i ? matchesFor(i) : []
            return (
              <div key={i} className="group relative flex items-center gap-2">
                <input
                  autoFocus={focusRef.current === i}
                  value={s}
                  onChange={(e) => { setAt(i, e.target.value); setOpenRow(i) }}
                  onFocus={() => setOpenRow(i)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      setOpenRow(null)
                      if (s.trim() && i === value.length - 1 && value.length < max) addRow()
                    }
                  }}
                  placeholder={t('plans.detail.setupsPh')}
                  className="w-full rounded-lg border border-[rgb(var(--overlay)/0.08)] bg-[rgb(var(--overlay)/0.03)] px-3 py-1.5 text-[12.5px] text-ink-50 outline-none transition-colors placeholder:text-ink-500 focus:border-[rgb(var(--overlay)/0.18)]"
                />
                <button
                  type="button"
                  onClick={() => removeAt(i)}
                  aria-label={t('plans.detail.setupRemove')}
                  title={t('plans.detail.setupRemove')}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-100 opacity-0 transition-all hover:bg-down/15 hover:text-down focus-visible:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 size={12.5} />
                </button>

                {matches.length > 0 && (
                  <div className="absolute left-0 right-8 top-[calc(100%+4px)] z-20 max-h-[190px] overflow-y-auto rounded-lg border border-[rgb(var(--overlay)/0.1)] bg-ink-800 p-1 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.7)]">
                    {matches.map((m) => (
                      <button
                        key={m}
                        type="button"
                        /* Fires before the input's blur closes the list. */
                        onMouseDown={(e) => { e.preventDefault(); setAt(i, m); setOpenRow(null) }}
                        className="block w-full truncate rounded px-2.5 py-1.5 text-left text-[12.5px] text-ink-100 transition-colors hover:bg-[rgb(var(--overlay)/0.06)]"
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {value.length < max && (
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[rgb(var(--overlay)/0.12)] px-2.5 py-1.5 text-[11.5px] font-medium text-ink-100 transition-colors hover:border-accent-dim/50 hover:bg-[rgb(var(--overlay)/0.02)] hover:text-ink-100"
        >
          <Plus size={12.5} /> {t('plans.detail.setupAdd')}
        </button>
      )}
    </div>
  )
}
