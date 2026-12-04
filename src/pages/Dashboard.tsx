import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Gauge,
  Receipt,
  Wrench,
} from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useLookups, vehicleTitle, clientTitle } from '../store/selectors'
import { Avatar, Badge, Button, Card, DOT, PageHeader, Plate, Segmented } from '../components/ui/primitives'
import {
  addDaysISO,
  cn,
  diffDays,
  fmtDate,
  fmtMoney,
  fmtMoneyShort,
  fmtNum,
  fmtRelDay,
  isoWeekday,
  nWord,
  orderTotals,
  parseDate,
  timeToMin,
  todayISO,
} from '../lib/utils'
import { APPT_STATUS, WO_ACTIVE, WO_STATUS } from '../lib/meta'

type Period = '7' | '30'

export default function Dashboard() {
  const workOrders = useData((s) => s.workOrders)
  const appointments = useData((s) => s.appointments)
  const vehicles = useData((s) => s.vehicles)
  const settings = useData((s) => s.settings)
  const openModal = useUI((s) => s.openModal)
  const navigate = useNavigate()
  const L = useLookups()
  const [period, setPeriod] = useState<Period>('30')
  const today = todayISO()
  const days = Number(period)

  const m = useMemo(() => {
    const from = addDaysISO(today, -(days - 1))
    const prevFrom = addDaysISO(from, -days)
    const closed = workOrders.filter((o) => o.status === 'closed' && o.closedAt)
    const dayOf = (iso: string) => {
      const d = new Date(iso)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const cur = closed.filter((o) => dayOf(o.closedAt!) >= from)
    const prev = closed.filter((o) => {
      const d = dayOf(o.closedAt!)
      return d >= prevFrom && d < from
    })
    const sum = (arr: typeof closed) => arr.reduce((s, o) => s + orderTotals(o).total, 0)
    const revenue = sum(cur)
    const prevRevenue = sum(prev)
    const avg = cur.length ? revenue / cur.length : 0
    const prevAvg = prev.length ? prevRevenue / prev.length : 0

    // по дням
    const byDay = new Map<string, { works: number; parts: number; count: number }>()
    for (let i = 0; i < days; i++) byDay.set(addDaysISO(from, i), { works: 0, parts: 0, count: 0 })
    for (const o of cur) {
      const d = byDay.get(dayOf(o.closedAt!))
      if (!d) continue
      const t = orderTotals(o)
      d.works += t.works - t.discount
      d.parts += t.parts
      d.count++
    }
    const chart = [...byDay.entries()].map(([date, v]) => ({
      date,
      label: days > 7 ? String(parseDate(date).getDate()) : fmtDate(date),
      ...v,
    }))
    const worksTotal = chart.reduce((s, d) => s + d.works, 0)
    const partsTotal = chart.reduce((s, d) => s + d.parts, 0)

    // топ услуг
    const svc = new Map<string, { count: number; sum: number }>()
    const emp = new Map<string, number>()
    for (const o of cur) {
      for (const w of o.works) {
        const k = w.serviceId ?? w.name
        const s = svc.get(k) ?? { count: 0, sum: 0 }
        s.count += w.qty
        s.sum += w.qty * w.price
        svc.set(k, s)
        if (w.employeeId) emp.set(w.employeeId, (emp.get(w.employeeId) ?? 0) + w.qty * w.price)
      }
    }
    const topServices = [...svc.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 6)
    const topEmployees = [...emp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)

    // сегодня
    const todays = appointments
      .filter((a) => a.date === today && a.status !== 'cancelled')
      .sort((a, b) => a.start.localeCompare(b.start))
    const wh = settings.workHours.find((d) => d.day === isoWeekday(today))
    const workMin = wh?.enabled ? timeToMin(wh.close) - timeToMin(wh.open) : 0
    const bayLoad = settings.bays
      .filter((b) => b.active)
      .map((b) => {
        const booked = todays.filter((a) => a.bayId === b.id && a.status !== 'no_show').reduce((s, a) => s + a.durationMin, 0)
        return { bay: b, booked, pct: workMin ? Math.min(100, Math.round((booked / workMin) * 100)) : 0 }
      })
    const load = bayLoad.length ? Math.round(bayLoad.reduce((s, b) => s + b.pct, 0) / bayLoad.length) : 0

    const active = workOrders.filter((o) => WO_ACTIVE.includes(o.status))
    const pipeline = WO_ACTIVE.map((st) => ({ st, n: active.filter((o) => o.status === st).length }))

    const reminders = vehicles
      .filter((v) => v.nextServiceDate && diffDays(v.nextServiceDate, today) <= 14 && diffDays(v.nextServiceDate, today) >= -30)
      .sort((a, b) => Math.abs(diffDays(a.nextServiceDate!, today)) - Math.abs(diffDays(b.nextServiceDate!, today)))
      .slice(0, 6)

    return {
      revenue,
      prevRevenue,
      count: cur.length,
      prevCount: prev.length,
      avg,
      prevAvg,
      chart,
      worksTotal,
      partsTotal,
      topServices,
      topEmployees,
      todays,
      bayLoad,
      load,
      active,
      pipeline,
      reminders,
    }
  }, [workOrders, appointments, vehicles, settings, today, days])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер'
  const maxSvc = Math.max(1, ...m.topServices.map(([, v]) => v.count))
  const maxEmp = Math.max(1, ...m.topEmployees.map(([, v]) => v))
  const maxPipe = Math.max(1, ...m.pipeline.map((p) => p.n))

  return (
    <div>
      <PageHeader
        eyebrow={<span className="capitalize">{new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</span>}
        title={`${greeting}, Динара`}
        subtitle={`${nWord(m.todays.length, 'запись', 'записи', 'записей')} на сегодня · ${nWord(m.active.length, 'заказ-наряд', 'заказ-наряда', 'заказ-нарядов')} в работе · загрузка постов ${m.load}%`}
        actions={
          <>
            <Segmented<Period>
              value={period}
              onChange={setPeriod}
              options={[
                { value: '7', label: '7 дней' },
                { value: '30', label: '30 дней' },
              ]}
            />
            <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => openModal({ type: 'appointment' })}>
              Записать клиента
            </Button>
          </>
        }
      />

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi i={0} icon={<Banknote />} label="Выручка" value={fmtMoneyShort(m.revenue)} cur={m.revenue} prev={m.prevRevenue} hint={`за ${days} дн.`} featured />
        <Kpi i={1} icon={<ClipboardList />} label="Закрыто заказ-нарядов" value={fmtNum(m.count)} cur={m.count} prev={m.prevCount} hint={`за ${days} дн.`} />
        <Kpi i={2} icon={<Receipt />} label="Средний чек" value={fmtMoney(m.avg)} cur={m.avg} prev={m.prevAvg} hint="к прошлому периоду" />
        <Kpi i={3} icon={<Gauge />} label="Загрузка постов" value={`${m.load}%`} hint="сегодня" meter={m.load} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        {/* Revenue chart */}
        <Card
          className="animate-rise xl:col-span-2"
          style={{ animationDelay: '120ms' }}
          title="Выручка по дням"
          description="Закрытые заказ-наряды: работы (с учётом скидок) и запчасти"
          actions={
            <div className="hidden items-center gap-4 text-xs text-ink-2 sm:flex">
              <LegendDot color="var(--color-series-1)" label="Работы" value={fmtMoneyShort(m.worksTotal)} />
              <LegendDot color="var(--color-series-2)" label="Запчасти" value={fmtMoneyShort(m.partsTotal)} />
            </div>
          }
        >
          <div className="flex gap-4 px-5 pb-1 text-xs text-ink-2 sm:hidden">
            <LegendDot color="var(--color-series-1)" label="Работы" value={fmtMoneyShort(m.worksTotal)} />
            <LegendDot color="var(--color-series-2)" label="Запчасти" value={fmtMoneyShort(m.partsTotal)} />
          </div>
          <div className="h-[290px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={m.chart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap={days > 7 ? '22%' : '38%'}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="0" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--color-muted)', fontSize: 11 }} interval={days > 7 ? 1 : 0} dy={4} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
                  tickFormatter={(v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1).replace('.', ',')}м` : `${Math.round(v / 1000)}к`)}
                />
                <Tooltip cursor={{ fill: 'var(--color-surface-3)', opacity: 0.7 }} content={<ChartTooltip />} />
                <Bar dataKey="works" stackId="r" fill="var(--color-series-1)" stroke="var(--color-surface)" strokeWidth={1} maxBarSize={28} />
                <Bar dataKey="parts" stackId="r" fill="var(--color-series-2)" stroke="var(--color-surface)" strokeWidth={1} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Today */}
        <Card
          className="animate-rise"
          style={{ animationDelay: '180ms' }}
          title="Сегодня"
          description={`${nWord(m.todays.length, 'запись', 'записи', 'записей')} · ${m.todays.filter((a) => a.status === 'done').length} выполнено`}
          actions={
            <Link to="/appointments" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent-ink hover:underline">
              Календарь <ArrowRight className="size-3.5" />
            </Link>
          }
          bodyClassName="max-h-[318px] overflow-y-auto px-2 pb-2"
        >
          {m.todays.length === 0 && <p className="px-3 py-10 text-center text-sm text-muted">Записей на сегодня нет</p>}
          {m.todays.map((a) => {
            const st = APPT_STATUS[a.status]
            const v = L.vehicle.get(a.vehicleId)
            return (
              <button
                key={a.id}
                onClick={() => openModal({ type: 'appointmentView', id: a.id })}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-surface-2',
                  a.status === 'done' && 'opacity-55',
                )}
              >
                <span className="num w-10 shrink-0 font-mono text-[13px] font-medium text-ink">{a.start}</span>
                <span className={cn('h-8 w-[3px] shrink-0 rounded-full', DOT[st.tone])} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">{clientTitle(L.client.get(a.clientId))}</span>
                  <span className="block truncate text-xs text-muted">{vehicleTitle(v)}</span>
                </span>
                <Badge tone={st.tone}>{st.label}</Badge>
              </button>
            )
          })}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Pipeline */}
        <Card
          className="animate-rise"
          style={{ animationDelay: '220ms' }}
          title="Заказ-наряды в работе"
          description={`${m.active.length} открытых · ${fmtMoneyShort(m.active.reduce((s, o) => s + orderTotals(o).total, 0))} в работе`}
          actions={
            <Link to="/work-orders" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent-ink hover:underline">
              Канбан <ArrowRight className="size-3.5" />
            </Link>
          }
          bodyClassName="px-5 pb-5 space-y-2.5"
        >
          {m.pipeline.map(({ st, n }) => (
            <Link key={st} to={`/work-orders?status=${st}`} className="group grid grid-cols-[120px_minmax(0,1fr)_28px] items-center gap-3">
              <span className="flex items-center gap-2 text-[13px] text-ink-2 group-hover:text-ink">
                <span className={cn('size-2 rounded-full', DOT[WO_STATUS[st].tone])} />
                {WO_STATUS[st].label}
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-surface-3">
                <span className="block h-full rounded-full bg-series-1 transition-all" style={{ width: `${(n / maxPipe) * 100}%` }} />
              </span>
              <span className="num text-right text-[13px] font-semibold text-ink">{n}</span>
            </Link>
          ))}
        </Card>

        {/* Bay load */}
        <Card className="animate-rise" style={{ animationDelay: '260ms' }} title="Загрузка постов" description="Забронированное время на сегодня" bodyClassName="px-5 pb-5 space-y-3.5">
          {m.bayLoad.map(({ bay, booked, pct }) => (
            <div key={bay.id}>
              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px]">
                <span className="min-w-0 truncate">
                  <span className="font-medium text-ink">{bay.name}</span> <span className="text-muted">· {bay.type}</span>
                </span>
                <span className="num shrink-0 text-ink-2">
                  {Math.floor(booked / 60)} ч {booked % 60 ? `${booked % 60} м` : ''} · <b className="font-semibold text-ink">{pct}%</b>
                </span>
              </div>
              <div className="hatch h-2 overflow-hidden rounded-full">
                <div
                  className={cn('h-full rounded-full', pct >= 85 ? 'bg-accent' : 'bg-series-1')}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          ))}
        </Card>

        {/* Top services */}
        <Card className="animate-rise md:col-span-2 xl:col-span-1" style={{ animationDelay: '300ms' }} title="Популярные услуги" description={`За ${days} дней, по количеству`} bodyClassName="px-5 pb-5 space-y-3">
          {m.topServices.map(([sid, v]) => (
            <div key={sid}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate text-ink">{L.service.get(sid)?.name ?? sid}</span>
                <span className="num shrink-0 text-muted">
                  <b className="font-semibold text-ink">{v.count}</b> · {fmtMoneyShort(v.sum)}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full bg-series-1" style={{ width: `${(v.count / maxSvc) * 100}%` }} />
              </div>
            </div>
          ))}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        {/* Recent active orders */}
        <Card
          className="animate-rise overflow-hidden xl:col-span-2"
          style={{ animationDelay: '340ms' }}
          title="Активные заказ-наряды"
          description="Последние открытые заказы"
          actions={
            <Button size="sm" variant="secondary" icon={<ClipboardList className="size-3.5" />} onClick={() => openModal({ type: 'workOrder' })}>
              Новый
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <tbody className="divide-y divide-line border-t border-line">
                {[...m.active]
                  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                  .slice(0, 6)
                  .map((o) => {
                    const v = L.vehicle.get(o.vehicleId)
                    const st = WO_STATUS[o.status]
                    return (
                      <tr key={o.id} onClick={() => navigate(`/work-orders/${o.id}`)} className="cursor-pointer transition-colors hover:bg-surface-2">
                        <td className="py-3 pr-2 pl-5 font-mono text-[13px] font-medium text-ink">{o.number}</td>
                        <td className="px-3 py-3">
                          <div className="font-medium text-ink">{vehicleTitle(v)}</div>
                          <div className="text-xs text-muted">{clientTitle(L.client.get(o.clientId))}</div>
                        </td>
                        <td className="px-3 py-3">{v && <Plate value={v.plate} size="sm" />}</td>
                        <td className="px-3 py-3">
                          <Badge tone={st.tone} dot>
                            {st.label}
                          </Badge>
                        </td>
                        <td className="num py-3 pr-5 pl-3 text-right font-medium text-ink">{fmtMoney(orderTotals(o).total)}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid gap-4">
          {/* TO reminders */}
          <Card
            className="animate-rise"
            style={{ animationDelay: '380ms' }}
            title="Напоминания о ТО"
            description="Просрочено или в ближайшие 2 недели"
            bodyClassName="px-2 pb-2"
          >
            {m.reminders.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">Нет напоминаний</p>}
            {m.reminders.map((v) => {
              const d = diffDays(v.nextServiceDate!, today)
              return (
                <div key={v.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-surface-2">
                  <Link to={`/vehicles/${v.id}`} className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">{vehicleTitle(v)}</span>
                    <span className="block truncate text-xs text-muted">{clientTitle(L.client.get(v.clientId))}</span>
                  </Link>
                  <Badge tone={d < 0 ? 'red' : d <= 3 ? 'amber' : 'gray'}>{d < 0 ? `просрочено ${-d} дн.` : fmtRelDay(v.nextServiceDate!)}</Badge>
                  <button
                    title="Записать на ТО"
                    onClick={() => openModal({ type: 'appointment', clientId: v.clientId, vehicleId: v.id })}
                    className="rounded-md p-1.5 text-muted hover:bg-surface-3 hover:text-accent-ink"
                  >
                    <CalendarDays className="size-4" />
                  </button>
                </div>
              )
            })}
          </Card>

          {/* Mechanics */}
          <Card className="animate-rise" style={{ animationDelay: '420ms' }} title="Выработка мастеров" description={`Работы за ${days} дней`} bodyClassName="px-5 pb-5 space-y-3">
            {m.topEmployees.map(([eid, sum]) => {
              const e = L.employee.get(eid)
              return (
                <div key={eid} className="flex items-center gap-3">
                  <Avatar name={e?.name ?? '?'} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="truncate text-ink">{e?.name}</span>
                      <span className="num shrink-0 font-semibold text-ink">{fmtMoneyShort(sum)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div className="h-full rounded-full bg-series-1" style={{ width: `${(sum / maxEmp) * 100}%` }} />
                    </div>
                  </div>
                </div>
              )
            })}
          </Card>
        </div>
      </div>

      <p className="mt-8 flex items-center justify-center gap-2 text-xs text-muted">
        <Wrench className="size-3.5" /> Прототип на демонстрационных данных · данные хранятся в браузере
      </p>
    </div>
  )
}

function Kpi({
  icon,
  label,
  value,
  cur,
  prev,
  hint,
  featured,
  meter,
  i,
}: {
  icon: ReactNode
  label: string
  value: string
  cur?: number
  prev?: number
  hint?: string
  featured?: boolean
  meter?: number
  i: number
}) {
  const delta = cur !== undefined && prev ? ((cur - prev) / prev) * 100 : undefined
  const up = (delta ?? 0) >= 0
  return (
    <div
      style={{ animationDelay: `${i * 60}ms` }}
      className={cn(
        'relative animate-rise overflow-hidden rounded-2xl border p-4 sm:p-5',
        featured ? 'border-graphite-line bg-graphite text-white' : 'border-line bg-surface',
      )}
    >
      {featured && <div className="blueprint pointer-events-none absolute inset-0 opacity-[.07] invert" />}
      {featured && <div className="pointer-events-none absolute -top-16 -right-10 size-44 rounded-full bg-accent/25 blur-3xl" />}
      <div className="relative flex items-center justify-between">
        <span className={cn('text-[13px]', featured ? 'text-white/60' : 'text-muted')}>{label}</span>
        <span
          className={cn(
            'flex size-8 items-center justify-center rounded-lg [&>svg]:size-4',
            featured ? 'bg-accent text-white' : 'bg-surface-3 text-ink-2',
          )}
        >
          {icon}
        </span>
      </div>
      <div className={cn('num relative mt-3 font-display text-[22px] leading-none font-semibold tracking-tight sm:text-[26px]', featured ? 'text-white' : 'text-ink')}>
        {value}
      </div>
      <div className="relative mt-3 flex items-center gap-2 text-xs">
        {delta !== undefined && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium',
              up ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
              featured && (up ? 'text-emerald-300 dark:text-emerald-300' : 'text-rose-300'),
            )}
          >
            {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(delta).toFixed(1).replace('.', ',')}%
          </span>
        )}
        {meter !== undefined && (
          <span className="hatch h-1.5 flex-1 overflow-hidden rounded-full">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${meter}%` }} />
          </span>
        )}
        {hint && <span className={cn(featured ? 'text-white/45' : 'text-muted', meter !== undefined && 'shrink-0')}>{hint}</span>}
      </div>
    </div>
  )
}

const LegendDot = ({ color, label, value }: { color: string; label: string; value: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="size-2.5 rounded-[3px]" style={{ background: color }} />
    {label} <b className="num font-semibold text-ink">{value}</b>
  </span>
)

interface TooltipProps {
  active?: boolean
  payload?: { payload: { date: string; works: number; parts: number; count: number } }[]
}
function ChartTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="min-w-[200px] rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px] shadow-[0_12px_32px_-8px_rgba(0,0,0,.25)]">
      <div className="mb-2 font-medium text-ink capitalize">
        {new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' }).format(parseDate(d.date))}
      </div>
      <div className="space-y-1">
        <Line color="var(--color-series-1)" label="Работы" value={fmtMoney(d.works)} />
        <Line color="var(--color-series-2)" label="Запчасти" value={fmtMoney(d.parts)} />
      </div>
      <div className="mt-2 flex justify-between border-t border-line pt-2 font-semibold text-ink">
        <span>Итого · {d.count} ЗН</span>
        <span className="num">{fmtMoney(d.works + d.parts)}</span>
      </div>
    </div>
  )
}
const Line = ({ color, label, value }: { color: string; label: string; value: string }) => (
  <div className="flex items-center justify-between gap-4">
    <span className="flex items-center gap-1.5 text-ink-2">
      <span className="size-2 rounded-[2px]" style={{ background: color }} />
      {label}
    </span>
    <span className="num text-ink">{value}</span>
  </div>
)
