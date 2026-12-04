import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import { cn, matches } from '../../lib/utils'

export interface ComboOption {
  value: string
  label: string
  sub?: string
  keywords?: string[]
  right?: ReactNode
}

/** Выпадающий список с поиском (клиенты, автомобили) */
export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Выберите…',
  emptyText = 'Ничего не найдено',
  footer,
  disabled,
}: {
  options: ComboOption[]
  value?: string
  onChange: (v: string) => void
  placeholder?: string
  emptyText?: string
  footer?: (close: () => void) => ReactNode
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(
    () => options.filter((o) => matches(q, o.label, o.sub, ...(o.keywords ?? []))).slice(0, 60),
    [options, q],
  )

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [q])

  const choose = (v: string) => {
    onChange(v)
    setOpen(false)
    setQ('')
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((o) => !o)
          setTimeout(() => inputRef.current?.focus(), 0)
        }}
        className={cn(
          'flex h-9.5 w-full items-center gap-2 rounded-lg border bg-surface px-3 text-left text-sm transition-[border,box-shadow] outline-none disabled:opacity-60',
          open ? 'border-accent ring-3 ring-accent/15' : 'border-line hover:border-line-strong',
        )}
      >
        {selected ? (
          <span className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="truncate text-ink">{selected.label}</span>
            {selected.sub && <span className="truncate text-xs text-muted">{selected.sub}</span>}
          </span>
        ) : (
          <span className="flex-1 truncate text-muted/80">{placeholder}</span>
        )}
        <ChevronDown className="size-4 shrink-0 text-muted" />
      </button>
      {open && (
        <div className="absolute top-full right-0 left-0 z-50 mt-1 animate-pop overflow-hidden rounded-xl border border-line bg-surface shadow-[0_12px_32px_-8px_rgba(0,0,0,.25)]">
          <div className="border-b border-line p-1.5">
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => Math.min(a + 1, filtered.length - 1)))
                if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => Math.max(a - 1, 0)))
                if (e.key === 'Enter') (e.preventDefault(), filtered[active] && choose(filtered[active].value))
                if (e.key === 'Escape') setOpen(false)
              }}
              placeholder="Поиск…"
              className="h-8 w-full rounded-md bg-surface-2 px-2.5 text-sm text-ink outline-none placeholder:text-muted"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1">
            {filtered.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">{emptyText}</p>}
            {filtered.map((o, i) => (
              <button
                type="button"
                key={o.value}
                onMouseMove={() => setActive(i)}
                onClick={() => choose(o.value)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left',
                  i === active && 'bg-surface-3',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{o.label}</span>
                  {o.sub && <span className="block truncate text-xs text-muted">{o.sub}</span>}
                </span>
                {o.right}
                {o.value === value && <Check className="size-4 shrink-0 text-accent" />}
              </button>
            ))}
          </div>
          {footer && <div className="border-t border-line p-1">{footer(() => setOpen(false))}</div>}
        </div>
      )}
    </div>
  )
}
