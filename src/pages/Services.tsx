import { useMemo, useState } from 'react'
import { ChevronDown, Pencil, Percent, Plus, Wrench } from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput, Th } from '../components/ui/primitives'
import { Menu, MenuItem } from '../components/ui/overlays'
import { cn, diffDays, fmtDuration, fmtMoney, matches, nWord, todayISO } from '../lib/utils'
import { SERVICE_CATEGORIES } from '../lib/meta'
import type { ServiceCategory } from '../types'

type SortKey = 'name' | 'price' | 'popular'

export default function Services() {
  const services = useData((s) => s.services)
  const workOrders = useData((s) => s.workOrders)
  const normHourPrice = useData((s) => s.settings.normHourPrice)
  const updateService = useData((s) => s.updateService)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<ServiceCategory | 'all'>('all')
  const [showInactive, setShowInactive] = useState(true)
  const [sort, setSort] = useState<SortKey>('popular')

  const popularity = useMemo(() => {
    const m = new Map<string, number>()
    const today = todayISO()
    workOrders
      .filter((o) => o.status === 'closed' && diffDays(today, o.createdAt.slice(0, 10)) < 30)
      .forEach((o) => o.works.forEach((w) => w.serviceId && m.set(w.serviceId, (m.get(w.serviceId) ?? 0) + w.qty)))
    return m
  }, [workOrders])
  const maxPop = Math.max(1, ...popularity.values())

  const catCounts = useMemo(() => {
    const m = new Map<string, number>()
    services.forEach((s) => m.set(s.category, (m.get(s.category) ?? 0) + 1))
    return m
  }, [services])

  const rows = useMemo(
    () =>
      services
        .filter((s) => (cat === 'all' || s.category === cat) && (showInactive || s.active) && matches(q, s.name, s.code, s.description))
        .sort((a, b) =>
          sort === 'name' ? a.name.localeCompare(b.name, 'ru') : sort === 'price' ? b.price - a.price : (popularity.get(b.id) ?? 0) - (popularity.get(a.id) ?? 0),
        ),
    [services, cat, showInactive, q, sort, popularity],
  )

  const reprice = (pct: number) => {
    rows.forEach((s) => updateService(s.id, { price: Math.round((s.price * (1 + pct / 100)) / 500) * 500 }))
    toast('Цены обновлены', `${pct > 0 ? '+' : ''}${pct}% для ${rows.length} услуг${cat !== 'all' ? ` · ${cat}` : ''}`)
  }

  const avg = services.length ? services.reduce((s, x) => s + x.price, 0) / services.length : 0

  return (
    <div>
      <PageHeader
        title="Услуги"
        subtitle={`${nWord(services.length, 'услуга', 'услуги', 'услуг')} в ${catCounts.size} категориях · ставка нормо-часа ${fmtMoney(normHourPrice)} · средняя цена ${fmtMoney(avg)}`}
        actions={
          <>
            <Menu
              trigger={({ toggle }) => (
                <Button icon={<Percent className="size-4" />} onClick={toggle}>
                  Индексация цен <ChevronDown className="size-3.5 opacity-60" />
                </Button>
              )}
            >
              {(close) => (
                <>
                  <div className="px-2.5 pt-1.5 pb-1 text-xs text-muted">Для {nWord(rows.length, 'услуги', 'услуг', 'услуг')} в текущем фильтре</div>
                  {[5, 10, -5].map((p) => (
                    <MenuItem key={p} onClick={() => (close(), reprice(p))}>
                      {p > 0 ? `Повысить на ${p}%` : `Снизить на ${-p}%`}
                    </MenuItem>
                  ))}
                </>
              )}
            </Menu>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openModal({ type: 'service' })}>
              Добавить услугу
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex animate-rise gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {(['all', ...SERVICE_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={cn(
                'flex h-9 shrink-0 items-center justify-between gap-3 rounded-lg px-3 text-[13.5px] font-medium transition-colors',
                cat === c ? 'bg-ink text-canvas' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
              )}
            >
              {c === 'all' ? 'Все категории' : c}
              <span className={cn('num text-[11.5px]', cat === c ? 'text-canvas/60' : 'text-muted')}>
                {c === 'all' ? services.length : catCounts.get(c) ?? 0}
              </span>
            </button>
          ))}
        </nav>

        <Card className="animate-rise overflow-hidden" style={{ animationDelay: '60ms' }}>
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
            <SearchInput value={q} onChange={setQ} placeholder="Название, код…" className="sm:w-72" />
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-2 select-none sm:ml-auto">
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="accent-[var(--color-accent)]" />
              Показывать неактивные
            </label>
          </div>
          {rows.length === 0 ? (
            <EmptyState icon={<Wrench className="size-5" />} title="Услуги не найдены" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="bg-surface-2">
                  <tr>
                    <Th className="w-24 pl-5">Код</Th>
                    <Th onClick={() => setSort('name')} active={sort === 'name'} dir="asc">Услуга</Th>
                    <Th>Время</Th>
                    <Th className="text-right">Н/ч</Th>
                    <Th onClick={() => setSort('price')} active={sort === 'price'} dir="desc" className="text-right">Цена</Th>
                    <Th onClick={() => setSort('popular')} active={sort === 'popular'} dir="desc">За 30 дней</Th>
                    <Th className="text-center">Активна</Th>
                    <Th className="w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((s) => {
                    const pop = popularity.get(s.id) ?? 0
                    return (
                      <tr key={s.id} className={cn('group hover:bg-surface-2', !s.active && 'opacity-55')}>
                        <td className="py-3 pl-5 font-mono text-xs text-muted">{s.code}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-ink">{s.name}</div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                            {cat === 'all' && <Badge tone="gray">{s.category}</Badge>}
                            <span className="truncate">{s.description}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-ink-2">{fmtDuration(s.durationMin)}</td>
                        <td className="num px-4 py-3 text-right text-ink-2">{s.normHours.toFixed(1)}</td>
                        <td className="num px-4 py-3 text-right font-semibold whitespace-nowrap text-ink">{fmtMoney(s.price)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-3">
                              <div className="h-full rounded-full bg-series-1" style={{ width: `${(pop / maxPop) * 100}%` }} />
                            </div>
                            <span className="num text-xs text-ink-2">{pop}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <button
                            role="switch"
                            aria-checked={s.active}
                            onClick={() => (updateService(s.id, { active: !s.active }), toast(s.active ? 'Услуга скрыта' : 'Услуга активирована', s.name, 'info'))}
                            className={cn('relative inline-flex h-5 w-8.5 items-center rounded-full transition-colors', s.active ? 'bg-accent' : 'bg-line-strong')}
                          >
                            <span className={cn('inline-block size-4 rounded-full bg-white shadow transition-transform', s.active ? 'translate-x-4' : 'translate-x-0.5')} />
                          </button>
                        </td>
                        <td className="pr-4">
                          <button onClick={() => openModal({ type: 'service', id: s.id })} className="rounded-md p-1.5 text-muted opacity-60 group-hover:opacity-100 hover:bg-surface-3 hover:text-ink" aria-label="Редактировать">
                            <Pencil className="size-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
