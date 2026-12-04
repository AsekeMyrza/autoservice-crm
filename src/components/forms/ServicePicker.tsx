import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { useData } from '../../store/data'
import { SERVICE_CATEGORIES } from '../../lib/meta'
import { cn, fmtDuration, fmtMoney, matches } from '../../lib/utils'
import { SearchInput } from '../ui/primitives'
import type { ServiceCategory } from '../../types'

/** Выбор услуг из каталога (мультивыбор) */
export function ServicePicker({
  value,
  onChange,
  maxHeight = 'max-h-64',
}: {
  value: string[]
  onChange: (ids: string[]) => void
  maxHeight?: string
}) {
  const services = useData((s) => s.services)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<ServiceCategory | 'all'>('all')

  const list = useMemo(
    () =>
      services.filter(
        (s) => s.active && (cat === 'all' || s.category === cat) && matches(q, s.name, s.code, s.category),
      ),
    [services, q, cat],
  )
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])

  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="space-y-2 border-b border-line bg-surface-2 p-2">
        <SearchInput value={q} onChange={setQ} placeholder="Найти услугу или код…" />
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {(['all', ...SERVICE_CATEGORIES] as const).map((c) => (
            <button
              type="button"
              key={c}
              onClick={() => setCat(c)}
              className={cn(
                'h-6.5 shrink-0 rounded-md px-2 text-xs font-medium transition-colors',
                cat === c ? 'bg-ink text-canvas' : 'text-muted hover:bg-surface-3 hover:text-ink',
              )}
            >
              {c === 'all' ? 'Все' : c}
            </button>
          ))}
        </div>
      </div>
      <div className={cn('divide-y divide-line overflow-y-auto', maxHeight)}>
        {list.map((s) => {
          const on = value.includes(s.id)
          return (
            <button
              type="button"
              key={s.id}
              onClick={() => toggle(s.id)}
              className={cn(
                'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
                on ? 'bg-accent/[.06]' : 'hover:bg-surface-2',
              )}
            >
              <span
                className={cn(
                  'flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                  on ? 'border-accent bg-accent text-white' : 'border-line-strong',
                )}
              >
                {on && <Check className="size-3" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-ink">{s.name}</span>
                <span className="text-xs text-muted">
                  <span className="font-mono">{s.code}</span> · {s.category} · {fmtDuration(s.durationMin)}
                </span>
              </span>
              <span className="num shrink-0 text-sm font-medium text-ink">{fmtMoney(s.price)}</span>
            </button>
          )
        })}
        {list.length === 0 && <p className="py-8 text-center text-sm text-muted">Услуги не найдены</p>}
      </div>
    </div>
  )
}
