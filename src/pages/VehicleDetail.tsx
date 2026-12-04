import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, CalendarPlus, Car, Copy, FilePlus2, Lightbulb, Package, Pencil, User, Wrench } from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useLookups, useOrderStats, clientTitle } from '../store/selectors'
import { Badge, Button, Card, DL, EmptyState, Plate } from '../components/ui/primitives'
import { cn, diffDays, fmtDate, fmtDateLong, fmtKm, fmtMoney, fmtRelDay, nWord, orderTotals, todayISO } from '../lib/utils'
import { APPT_STATUS, WO_STATUS } from '../lib/meta'
import { MakeMark, serviceBadge } from './Vehicles'

export default function VehicleDetail() {
  const { id = '' } = useParams()
  const v = useData((s) => s.vehicles.find((x) => x.id === id))
  const workOrders = useData((s) => s.workOrders)
  const appointments = useData((s) => s.appointments)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const L = useLookups()
  const { byVehicle } = useOrderStats()

  const orders = useMemo(
    () => workOrders.filter((o) => o.vehicleId === id && o.status !== 'cancelled').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [workOrders, id],
  )
  const upcoming = useMemo(
    () =>
      appointments
        .filter((a) => a.vehicleId === id && a.date >= todayISO() && !['cancelled', 'no_show', 'done'].includes(a.status))
        .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)),
    [appointments, id],
  )

  if (!v)
    return <EmptyState icon={<Car className="size-5" />} title="Автомобиль не найден" action={<Button onClick={() => navigate('/vehicles')}>К списку</Button>} />

  const c = L.client.get(v.clientId)
  const s = byVehicle.get(id)
  // Работы, от которых клиент отказался за последний год (без тех, что потом всё-таки сделали)
  const deferred = orders
    .filter((o) => diffDays(todayISO(), o.createdAt.slice(0, 10)) <= 365)
    .flatMap((o) =>
      [...o.works, ...o.parts]
        .filter((l) => l.status === 'declined')
        .filter((l) => !('serviceId' in l) || !orders.some((x) => x.createdAt > o.createdAt && x.works.some((w) => w.serviceId === l.serviceId && w.status !== 'declined')))
        .map((l) => ({ name: l.name, sum: l.qty * l.price, serviceId: 'serviceId' in l ? l.serviceId : undefined, orderId: o.id, number: o.number, date: o.createdAt.slice(0, 10) })),
    )
  const recs = orders.filter((o, i, arr) => o.recommendations && arr.findIndex((x) => x.recommendations === o.recommendations) === i).slice(0, 3)
  const interval = 10000
  const kmLeft = v.nextServiceKm ? v.nextServiceKm - v.mileage : undefined
  const kmPct = kmLeft !== undefined ? Math.max(0, Math.min(100, 100 - (kmLeft / interval) * 100)) : 0
  const daysLeft = v.nextServiceDate ? diffDays(v.nextServiceDate, todayISO()) : undefined

  return (
    <div>
      <Link to="/vehicles" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Автомобили
      </Link>

      {/* Hero */}
      <div className="relative mb-4 animate-rise overflow-hidden rounded-2xl border border-graphite-line bg-graphite p-5 text-white sm:p-6">
        <div className="blueprint pointer-events-none absolute inset-0 opacity-[.06] invert" />
        <div className="pointer-events-none absolute -right-20 -bottom-24 size-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 items-center gap-4">
            <MakeMark make={v.make} className="size-14 border-white/15 bg-white/[.06] text-white" />
            <div className="min-w-0">
              <div className="font-mono text-[11px] tracking-[0.2em] text-white/45 uppercase">
                {v.make} {v.body && `· ${v.body}`} · {v.year}
              </div>
              <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-[28px]">{v.model}</h1>
              <Link to={`/clients/${v.clientId}`} className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-white/60 hover:text-white">
                <User className="size-3.5" /> {clientTitle(c)} · {c?.phone}
              </Link>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 lg:ml-auto">
            <Plate value={v.plate} size="lg" />
          </div>
        </div>
        <div className="relative mt-5 flex flex-wrap gap-2">
          <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => openModal({ type: 'appointment', clientId: v.clientId, vehicleId: id })}>
            Записать на сервис
          </Button>
          <Button className="border-white/15 bg-white/[.06] text-white hover:bg-white/[.12]" icon={<FilePlus2 className="size-4" />} onClick={() => openModal({ type: 'workOrder', clientId: v.clientId, vehicleId: id })}>
            Заказ-наряд
          </Button>
          <Button variant="ghost" className="text-white/70 hover:bg-white/[.08] hover:text-white" icon={<Pencil className="size-4" />} onClick={() => openModal({ type: 'vehicle', id })}>
            Редактировать
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card title="Характеристики" bodyClassName="px-5 pb-3">
            <DL
              items={[
                [
                  'VIN',
                  <button
                    className="inline-flex items-center gap-1.5 font-mono text-[13px] hover:text-accent-ink"
                    onClick={() => {
                      navigator.clipboard?.writeText(v.vin)
                      toast('VIN скопирован', v.vin, 'info')
                    }}
                  >
                    {v.vin} <Copy className="size-3.5 text-muted" />
                  </button>,
                ],
                ['Двигатель', v.engine],
                ['Топливо', v.fuel],
                ['КПП', v.transmission],
                ['Цвет', v.color],
                ['Пробег', <span className="num">{fmtKm(v.mileage)}</span>],
                ['В базе с', fmtDateLong(v.createdAt)],
              ]}
            />
          </Card>

          <Card title="Сервисный интервал" actions={serviceBadge(v)} bodyClassName="px-5 pb-5 space-y-4">
            <div>
              <div className="mb-1.5 flex justify-between text-[13px]">
                <span className="text-muted">По пробегу</span>
                <span className="num font-medium text-ink">{v.nextServiceKm ? `${fmtKm(v.nextServiceKm)}` : '—'}</span>
              </div>
              <div className="hatch h-2 overflow-hidden rounded-full">
                <div className={cn('h-full rounded-full', kmPct > 85 ? 'bg-accent' : 'bg-series-1')} style={{ width: `${kmPct}%` }} />
              </div>
              {kmLeft !== undefined && <div className="mt-1 text-xs text-muted">Осталось ~{fmtKm(Math.max(0, kmLeft))}</div>}
            </div>
            <div className="flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3 text-sm">
              <span className="text-muted">По дате</span>
              <span className="font-medium text-ink">
                {v.nextServiceDate ? fmtDateLong(v.nextServiceDate) : '—'}
                {daysLeft !== undefined && <span className="ml-1.5 text-xs text-muted">({daysLeft < 0 ? `просрочено ${-daysLeft} дн.` : `через ${daysLeft} дн.`})</span>}
              </span>
            </div>
          </Card>

          {deferred.length > 0 && (
            <Card
              title="Отложенные работы"
              description="Клиент отказался — можно предложить снова"
              actions={
                <Button
                  size="sm"
                  variant="primary"
                  icon={<CalendarPlus className="size-3.5" />}
                  onClick={() => openModal({ type: 'appointment', clientId: v.clientId, vehicleId: id, serviceIds: [...new Set(deferred.map((d) => d.serviceId).filter((x): x is string => !!x))] })}
                >
                  Записать
                </Button>
              }
              bodyClassName="px-5 pb-4 space-y-2.5"
            >
              {deferred.map((d, i) => (
                <div key={i} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="text-ink">{d.name}</div>
                    <Link to={`/work-orders/${d.orderId}`} className="text-xs text-muted hover:text-accent-ink">{d.number} · {fmtDate(d.date)}</Link>
                  </div>
                  <span className="num shrink-0 font-medium text-ink">{fmtMoney(d.sum)}</span>
                </div>
              ))}
            </Card>
          )}

          {recs.length > 0 && (
            <Card title="Рекомендации мастеров" bodyClassName="px-5 pb-4 space-y-3">
              {recs.map((o) => (
                <div key={o.id} className="flex gap-3 text-sm">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="text-ink-2">{o.recommendations}</p>
                    <p className="mt-0.5 text-xs text-muted">{o.number} · {fmtDate(o.createdAt.slice(0, 10))}</p>
                  </div>
                </div>
              ))}
            </Card>
          )}

          {upcoming.length > 0 && (
            <Card title="Предстоящие записи" bodyClassName="px-2 pb-2">
              {upcoming.map((a) => (
                <button key={a.id} onClick={() => openModal({ type: 'appointmentView', id: a.id })} className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-surface-2">
                  <span className="text-sm text-ink">
                    {fmtRelDay(a.date)}, <span className="font-mono">{a.start}</span>
                  </span>
                  <Badge tone={APPT_STATUS[a.status].tone}>{APPT_STATUS[a.status].label}</Badge>
                </button>
              ))}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {[
              ['Визитов', String(s?.visits ?? 0)],
              ['Потрачено', fmtMoney(s?.ltv ?? 0)],
              ['Последний визит', s?.lastVisit ? fmtDate(s.lastVisit) : '—'],
            ].map(([k, val]) => (
              <div key={k} className="rounded-2xl border border-line bg-surface p-4">
                <div className="text-[13px] text-muted">{k}</div>
                <div className="num mt-1.5 truncate text-lg font-semibold text-ink">{val}</div>
              </div>
            ))}
          </div>

          <Card title="История обслуживания" description={nWord(orders.length, 'заказ-наряд', 'заказ-наряда', 'заказ-нарядов')} bodyClassName="px-5 pb-5">
            {orders.length === 0 ? (
              <EmptyState icon={<Wrench className="size-5" />} title="История пуста" description="Здесь появятся выполненные работы" />
            ) : (
              <ol className="relative ml-2 border-l border-line">
                {orders.map((o) => {
                  const t = orderTotals(o)
                  const st = WO_STATUS[o.status]
                  const mech = o.mechanicId ? L.employee.get(o.mechanicId) : undefined
                  return (
                    <li key={o.id} className="relative pb-5 pl-6 last:pb-0">
                      <span className={cn('absolute top-1.5 -left-[5px] size-[9px] rounded-full ring-4 ring-surface', o.status === 'closed' ? 'bg-ink-2' : 'bg-accent')} />
                      <Link to={`/work-orders/${o.id}`} className="block rounded-xl border border-line p-4 transition-colors hover:border-line-strong hover:bg-surface-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium text-ink">{fmtDateLong(o.createdAt.slice(0, 10))}</span>
                          <span className="font-mono text-xs text-muted">{o.number}</span>
                          <span className="num text-xs text-muted">{fmtKm(o.mileage)}</span>
                          <Badge tone={st.tone} dot className="ml-auto">{st.label}</Badge>
                        </div>
                        <ul className="mt-2.5 space-y-1">
                          {o.works.map((w) => (
                            <li key={w.id} className="flex items-center gap-2 text-[13px] text-ink-2">
                              <Wrench className="size-3.5 shrink-0 text-muted" />
                              <span className="truncate">{w.name}</span>
                            </li>
                          ))}
                          {o.parts.length > 0 && (
                            <li className="flex items-center gap-2 text-[13px] text-muted">
                              <Package className="size-3.5 shrink-0" />
                              {nWord(o.parts.length, 'позиция', 'позиции', 'позиций')} запчастей · {fmtMoney(t.parts)}
                            </li>
                          )}
                        </ul>
                        <div className="mt-3 flex items-center justify-between border-t border-dashed border-line pt-2.5 text-[13px]">
                          <span className="text-muted">{mech ? `Мастер: ${mech.name}` : o.complaint}</span>
                          <span className="num font-semibold text-ink">{fmtMoney(t.total)}</span>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
