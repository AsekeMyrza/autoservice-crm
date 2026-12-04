import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CalendarPlus, Car, Gauge, LayoutGrid, List, Plus } from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useLookups, useOrderStats, clientTitle } from '../store/selectors'
import { Badge, Button, Card, EmptyState, PageHeader, Plate, SearchInput, Segmented, Select, Th } from '../components/ui/primitives'
import { cn, diffDays, fmtDate, fmtKm, fmtRelDay, matches, nWord, todayISO } from '../lib/utils'
import type { Vehicle } from '../types'

type ServiceFilter = 'all' | 'soon' | 'overdue'

export const serviceBadge = (v: Vehicle) => {
  if (!v.nextServiceDate) return null
  const d = diffDays(v.nextServiceDate, todayISO())
  if (d < 0) return <Badge tone="red" dot>ТО просрочено</Badge>
  if (d <= 14) return <Badge tone="amber" dot>ТО {fmtRelDay(v.nextServiceDate).toLowerCase()}</Badge>
  return <Badge tone="gray">ТО {fmtDate(v.nextServiceDate)}</Badge>
}

export const MakeMark = ({ make, className }: { make: string; className?: string }) => {
  const short = make === 'Mercedes-Benz' ? 'MB' : make === 'Land Rover' ? 'LR' : make === 'Volkswagen' ? 'VW' : make.slice(0, 3).toUpperCase()
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 font-mono text-[11px] font-semibold tracking-wider text-ink-2',
        make === 'BMW' && 'border-sky-500/30 bg-sky-500/[.07] text-sky-700 dark:text-sky-300',
        className ?? 'size-11',
      )}
    >
      {short}
    </span>
  )
}

export default function Vehicles() {
  const vehicles = useData((s) => s.vehicles)
  const openModal = useUI((s) => s.openModal)
  const navigate = useNavigate()
  const L = useLookups()
  const { byVehicle } = useOrderStats()
  const [params] = useSearchParams()

  const [q, setQ] = useState('')
  const [make, setMake] = useState('all')
  const [fuel, setFuel] = useState('all')
  const [svc, setSvc] = useState<ServiceFilter>((params.get('filter') as ServiceFilter) || 'all')
  const [view, setView] = useState<'grid' | 'table'>('grid')

  const makes = useMemo(() => {
    const m = new Map<string, number>()
    vehicles.forEach((v) => m.set(v.make, (m.get(v.make) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [vehicles])

  const today = todayISO()
  const svcCounts = useMemo(
    () => ({
      soon: vehicles.filter((v) => v.nextServiceDate && diffDays(v.nextServiceDate, today) >= 0 && diffDays(v.nextServiceDate, today) <= 14).length,
      overdue: vehicles.filter((v) => v.nextServiceDate && diffDays(v.nextServiceDate, today) < 0).length,
    }),
    [vehicles, today],
  )

  const rows = useMemo(
    () =>
      vehicles
        .filter((v) => {
          if (make !== 'all' && v.make !== make) return false
          if (fuel !== 'all' && v.fuel !== fuel) return false
          if (svc !== 'all') {
            if (!v.nextServiceDate) return false
            const d = diffDays(v.nextServiceDate, today)
            if (svc === 'overdue' && d >= 0) return false
            if (svc === 'soon' && (d < 0 || d > 14)) return false
          }
          const c = L.client.get(v.clientId)
          return matches(q, v.make, v.model, `${v.make} ${v.model}`, v.plate, v.vin, v.body, c?.name, c?.company, c?.phone)
        })
        .sort((a, b) => (byVehicle.get(b.id)?.lastVisit ?? '').localeCompare(byVehicle.get(a.id)?.lastVisit ?? '')),
    [vehicles, make, fuel, svc, q, L, byVehicle, today],
  )

  return (
    <div>
      <PageHeader
        title="Автомобили"
        subtitle={`${nWord(vehicles.length, 'автомобиль', 'автомобиля', 'автомобилей')} · ${nWord(makes.length, 'марка', 'марки', 'марок')} · ${svcCounts.overdue} с просроченным ТО`}
        actions={
          <>
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'grid', label: <LayoutGrid className="size-4" /> },
                { value: 'table', label: <List className="size-4" /> },
              ]}
            />
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openModal({ type: 'vehicle' })}>
              Добавить автомобиль
            </Button>
          </>
        }
      />

      <div className="mb-4 flex animate-rise flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <SearchInput value={q} onChange={setQ} placeholder="Госномер, VIN, модель или владелец…" className="lg:w-96" />
          <Segmented<ServiceFilter>
            value={svc}
            onChange={setSvc}
            options={[
              { value: 'all', label: 'Все' },
              { value: 'soon', label: 'ТО в ближайшие 14 дн.', count: svcCounts.soon },
              { value: 'overdue', label: 'ТО просрочено', count: svcCounts.overdue },
            ]}
          />
          <Select value={fuel} onChange={(e) => setFuel(e.target.value)} className="h-9 lg:ml-auto lg:w-44">
            <option value="all">Любое топливо</option>
            {['Бензин', 'Дизель', 'Гибрид', 'Электро'].map((f) => <option key={f}>{f}</option>)}
          </Select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[['all', vehicles.length] as [string, number], ...makes].map(([m, n]) => (
            <button
              key={m}
              onClick={() => setMake(m)}
              className={cn(
                'inline-flex h-7.5 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors',
                make === m ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface text-ink-2 hover:border-line-strong',
              )}
            >
              {m === 'all' ? 'Все марки' : m}
              <span className={cn('num text-[11px]', make === m ? 'text-canvas/60' : 'text-muted')}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<Car className="size-5" />} title="Автомобили не найдены" description="Попробуйте изменить фильтры" />
        </Card>
      ) : view === 'grid' ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rows.map((v, i) => {
            const c = L.client.get(v.clientId)
            const s = byVehicle.get(v.id)
            return (
              <div
                key={v.id}
                style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                className="group flex animate-rise flex-col rounded-2xl border border-line bg-surface transition-[border,box-shadow] hover:border-line-strong hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,.18)]"
              >
                <Link to={`/vehicles/${v.id}`} className="flex-1 p-4">
                  <div className="flex items-start gap-3">
                    <MakeMark make={v.make} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-ink">{v.make} {v.model}</div>
                      <div className="mt-0.5 truncate text-xs text-muted">
                        {v.body && <span className="font-mono">{v.body}</span>} · {v.year} · {v.color}
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <Plate value={v.plate} />
                    {serviceBadge(v)}
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-dashed border-line pt-3 text-xs">
                    <div>
                      <div className="text-muted">Пробег</div>
                      <div className="num mt-0.5 font-medium text-ink">{fmtKm(v.mileage)}</div>
                    </div>
                    <div>
                      <div className="text-muted">Визитов</div>
                      <div className="num mt-0.5 font-medium text-ink">{s?.visits ?? 0}</div>
                    </div>
                    <div>
                      <div className="text-muted">Был</div>
                      <div className="mt-0.5 font-medium text-ink">{s?.lastVisit ? fmtDate(s.lastVisit) : '—'}</div>
                    </div>
                  </div>
                </Link>
                <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
                  <Link to={`/clients/${v.clientId}`} className="min-w-0 truncate text-[13px] text-ink-2 hover:text-accent-ink">
                    {clientTitle(c)}
                  </Link>
                  <button
                    onClick={() => openModal({ type: 'appointment', clientId: v.clientId, vehicleId: v.id })}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted hover:bg-surface-3 hover:text-accent-ink"
                  >
                    <CalendarPlus className="size-3.5" /> Записать
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Card className="animate-rise overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-surface-2">
                <tr>
                  <Th className="pl-5">Автомобиль</Th>
                  <Th>Госномер</Th>
                  <Th>VIN</Th>
                  <Th>Владелец</Th>
                  <Th className="text-right">Пробег</Th>
                  <Th>Двигатель</Th>
                  <Th>Следующее ТО</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((v) => (
                  <tr key={v.id} onClick={() => navigate(`/vehicles/${v.id}`)} className="cursor-pointer hover:bg-surface-2">
                    <td className="py-3 pr-3 pl-5">
                      <div className="flex items-center gap-3">
                        <MakeMark make={v.make} className="size-9" />
                        <div>
                          <div className="font-medium text-ink">{v.make} {v.model}</div>
                          <div className="text-xs text-muted">{v.body} · {v.year}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Plate value={v.plate} size="sm" /></td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-2">{v.vin}</td>
                    <td className="px-4 py-3 text-ink">{clientTitle(L.client.get(v.clientId))}</td>
                    <td className="num px-4 py-3 text-right whitespace-nowrap text-ink">{fmtKm(v.mileage)}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-ink-2">
                      <span className="inline-flex items-center gap-1"><Gauge className="size-3.5 text-muted" />{v.engine}</span>
                    </td>
                    <td className="px-4 py-3">{serviceBadge(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
