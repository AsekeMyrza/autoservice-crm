import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, Banknote, CalendarRange, Check, FileText, Mail, Pencil, Phone, Plus, Star, Trash2, Users } from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useLookups, usePayroll, vehicleTitle } from '../store/selectors'
import { Avatar, Badge, Button, Card, DL, EmptyState } from '../components/ui/primitives'
import { cn, diffDays, fmtDate, fmtDateLong, fmtMoney, fmtNum, isoWeekday, localDay, nWord, orderTotals, parseDate, todayISO } from '../lib/utils'
import { EMP_STATUS, ROLES } from '../lib/meta'
import { SHIFT, TECH_ROLES, fmtMonthKey, monthDates, monthKey, shiftMonth, shiftOf, shiftTime } from '../lib/staff'

const KIND = { bonus: { label: 'Премия', tone: 'green' as const, sign: '+' }, penalty: { label: 'Штраф', tone: 'red' as const, sign: '−' }, advance: { label: 'Аванс', tone: 'gray' as const, sign: '−' } }

export default function EmployeeDetail() {
  const { id = '' } = useParams()
  const emp = useData((s) => s.employees.find((e) => e.id === id))
  const schedule = useData((s) => s.schedule)
  const settings = useData((s) => s.settings)
  const workOrders = useData((s) => s.workOrders)
  const adjustments = useData((s) => s.payAdjustments)
  const removeAdj = useData((s) => s.removePayAdjustment)
  const markPaid = useData((s) => s.markPayrollPaid)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const L = useLookups()
  const [month, setMonth] = useState(monthKey(todayISO()))
  const payroll = usePayroll(month)

  const lines = useMemo(() => {
    const out: { date: string; orderId: string; number: string; name: string; norm: number; sum: number; vehicle: string }[] = []
    for (const o of workOrders) {
      if (o.status !== 'closed' || !o.closedAt || !localDay(o.closedAt).startsWith(month)) continue
      const k = 1 - (o.discount || 0) / 100
      if (emp?.percentBase === 'orders') {
        if (o.receiverId === id) {
          const t = orderTotals(o)
          out.push({ date: localDay(o.closedAt), orderId: o.id, number: o.number, name: `Заказ-наряд принят · ${o.works.length} работ`, norm: 0, sum: t.works - t.discount, vehicle: vehicleTitle(L.vehicle.get(o.vehicleId)) })
        }
        continue
      }
      for (const w of o.works)
        if (w.employeeId === id && w.status !== 'declined')
          out.push({
            date: localDay(o.closedAt),
            orderId: o.id,
            number: o.number,
            name: w.name,
            norm: (w.serviceId ? L.service.get(w.serviceId)?.normHours ?? 0 : 0) * w.qty,
            sum: Math.round(w.qty * w.price * k),
            vehicle: vehicleTitle(L.vehicle.get(o.vehicleId)),
          })
    }
    return out.sort((a, b) => b.date.localeCompare(a.date))
  }, [workOrders, month, id, emp?.percentBase, L])

  if (!emp) return <EmptyState icon={<Users className="size-5" />} title="Сотрудник не найден" action={<Button onClick={() => navigate('/employees')}>К списку</Button>} />

  const r = payroll.find((x) => x.emp.id === id)!
  const today = todayISO()
  const shiftToday = shiftOf(schedule, id, today)
  const tech = TECH_ROLES.includes(emp.role)
  const dates = monthDates(month)
  const lead = (isoWeekday(dates[0]) + 6) % 7
  const adj = adjustments.filter((a) => a.employeeId === id && a.month === month).sort((a, b) => b.at.localeCompare(a.at))
  const years = Math.floor(diffDays(today, emp.hiredAt) / 365)
  const nextShift = dates.concat(monthDates(shiftMonth(month, 1))).find((d) => d > today && SHIFT[shiftOf(schedule, id, d)].work)

  return (
    <div>
      <Link to="/employees" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Сотрудники
      </Link>

      <div className="mb-5 flex animate-rise flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={emp.name} size={60} className="text-lg ring-4 ring-surface" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[22px] font-semibold tracking-tight text-ink sm:text-2xl">{emp.name}</h1>
              <Badge tone={ROLES[emp.role].tone}>{ROLES[emp.role].label}</Badge>
              {emp.status !== 'active' && <Badge tone={EMP_STATUS[emp.status].tone}>{EMP_STATUS[emp.status].label}</Badge>}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
              <span className={cn('rounded-md px-1.5 py-0.5 text-xs font-medium', SHIFT[shiftToday].work ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-surface-3')}>
                {SHIFT[shiftToday].work ? `Сегодня на смене · ${shiftTime(shiftToday, settings, today)}` : `Сегодня: ${SHIFT[shiftToday].label.toLowerCase()}`}
              </span>
              {!SHIFT[shiftToday].work && nextShift && <span>следующая смена {fmtDate(nextShift)}</span>}
              <span className="num inline-flex items-center gap-1"><Phone className="size-3.5" /> {emp.phone}</span>
              <span className="inline-flex items-center gap-1"><Mail className="size-3.5" /> {emp.email}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <Button icon={<Pencil className="size-4" />} onClick={() => openModal({ type: 'employee', id })}>Редактировать</Button>
          <Button icon={<Plus className="size-4" />} onClick={() => openModal({ type: 'payAdjust', employeeId: id, month })}>Премия / штраф</Button>
          <Button variant="primary" icon={<FileText className="size-4" />} onClick={() => window.open(`/print/payslip/${id}?month=${month}`, '_blank')}>
            Расчётный лист
          </Button>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <button onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-lg border border-line px-2.5 py-1 text-sm text-ink-2 hover:bg-surface-3">←</button>
        <span className="min-w-36 text-center font-display text-[15px] font-semibold text-ink">{fmtMonthKey(month)}</span>
        <button onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-lg border border-line px-2.5 py-1 text-sm text-ink-2 hover:bg-surface-3">→</button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {[
          [emp.percentBase === 'orders' ? 'Выручка по принятым ЗН' : 'Выработка', fmtMoney(r.base)],
          ['Нормо-часы', tech ? fmtNum(r.normHours) : '—'],
          ['Загрузка', tech ? `${r.utilization}% от ${r.hours} ч в смене` : `${r.hours} ч в смене`],
          ['Заказ-нарядов', String(r.orders)],
          ['Начислено', fmtMoney(r.gross)],
        ].map(([k, v], i) => (
          <div key={k} className="animate-rise rounded-2xl border border-line bg-surface p-4" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1.5 truncate text-[17px] font-semibold text-ink">{v}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card title="Профиль" bodyClassName="px-5 pb-3">
            <DL
              items={[
                ['Принят', `${fmtDateLong(emp.hiredAt)}${years ? ` · ${years} ${years === 1 ? 'год' : years < 5 ? 'года' : 'лет'}` : ''}`],
                [
                  'Оплата',
                  emp.salaryType === 'fixed'
                    ? emp.salaryFixed
                      ? `Оклад ${fmtMoney(emp.salaryFixed)}`
                      : 'Собственник'
                    : `${emp.salaryType === 'mixed' ? `${fmtMoney(emp.salaryFixed ?? 0)} + ` : ''}${emp.percent}% ${emp.percentBase === 'orders' ? 'от выручки ЗН' : 'от работ'}`,
                ],
                ['Рейтинг', <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-amber-400 text-amber-400" /> {emp.rating.toFixed(1)}</span>],
              ]}
            />
            <div className="flex flex-wrap gap-1.5 border-t border-line pt-3 pb-1">
              {emp.skills.map((s) => <span key={s} className="rounded-md bg-surface-3 px-2 py-1 text-xs text-ink-2">{s}</span>)}
            </div>
          </Card>

          <Card
            title={<span className="flex items-center gap-2"><CalendarRange className="size-4 text-muted" /> Смены · {r.shifts} из {r.plannedShifts}</span>}
            actions={<Link to="/employees?tab=schedule" className="text-[13px] font-medium text-accent-ink hover:underline">График</Link>}
            bodyClassName="px-5 pb-4"
          >
            <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] text-muted">
              {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => <div key={d}>{d}</div>)}
              {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
              {dates.map((d) => {
                const t = shiftOf(schedule, id, d)
                return (
                  <div
                    key={d}
                    title={`${fmtDate(d)} · ${SHIFT[t].work ? shiftTime(t, settings, d) : SHIFT[t].label}`}
                    className={cn('num flex h-8 flex-col items-center justify-center rounded-md text-[12px] font-medium', t === 'off' ? 'text-muted' : SHIFT[t].cls, d === today && 'ring-2 ring-accent')}
                  >
                    {parseDate(d).getDate()}
                    {SHIFT[t].short && <span className="-mt-0.5 text-[9px] leading-none opacity-80">{SHIFT[t].short}</span>}
                  </div>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              <span>{r.hours} ч в смене</span>
              {r.vacationDays > 0 && <span>отпуск {r.vacationDays} дн.</span>}
              {r.sickDays > 0 && <span>больничный {r.sickDays} дн.</span>}
            </div>
          </Card>

          <Card
            title="Премии, штрафы, авансы"
            actions={<Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openModal({ type: 'payAdjust', employeeId: id, month })}>Добавить</Button>}
            bodyClassName="px-3 pb-3"
          >
            {adj.length === 0 && <p className="px-2 py-3 text-[13px] text-muted">В этом месяце нет</p>}
            {adj.map((a) => (
              <div key={a.id} className="group flex items-start gap-2.5 rounded-lg px-2 py-2 hover:bg-surface-2">
                <Badge tone={KIND[a.kind].tone}>{KIND[a.kind].label}</Badge>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] text-ink">{a.note || '—'}</div>
                  <div className="text-xs text-muted">{fmtDate(a.at.slice(0, 10))}</div>
                </div>
                <span className="num shrink-0 text-[13px] font-semibold text-ink">{KIND[a.kind].sign}{fmtNum(a.amount)}</span>
                {!r.paidAt && (
                  <button onClick={() => (removeAdj(a.id), toast('Удалено', a.note, 'info'))} className="rounded p-0.5 text-muted opacity-0 group-hover:opacity-100 hover:text-rose-600" aria-label="Удалить">
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            ))}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="overflow-hidden rounded-2xl border border-graphite-line bg-graphite text-white">
            <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_220px]">
              <div className="space-y-2 text-sm">
                <div className="text-xs tracking-wide text-white/50 uppercase">Расчёт за {fmtMonthKey(month).toLowerCase()}</div>
                <PRow k={`Оклад · ${r.shifts}${r.vacationDays ? ` + ${r.vacationDays} отп.` : ''} из ${r.plannedShifts} смен`} v={fmtMoney(r.fixedPart)} />
                <PRow k={`Сдельно · ${r.percent}% от ${fmtMoney(r.base)}`} v={fmtMoney(r.percentPart)} />
                <PRow k="Премии" v={r.bonuses ? `+${fmtMoney(r.bonuses)}` : '—'} />
                <PRow k="Штрафы" v={r.penalties ? `−${fmtMoney(r.penalties)}` : '—'} />
                <div className="flex justify-between border-t border-white/10 pt-2 font-semibold">
                  <span>Начислено</span>
                  <span className="num">{fmtMoney(r.gross)}</span>
                </div>
                <PRow k="Аванс выплачен" v={r.advances ? `−${fmtMoney(r.advances)}` : '—'} />
              </div>
              <div className="flex flex-col justify-between rounded-xl bg-white/[.05] p-4">
                <div>
                  <div className="text-xs text-white/50">К выплате</div>
                  <div className="num mt-1 font-display text-[28px] leading-none font-semibold">{fmtMoney(r.toPay)}</div>
                  <div className="mt-2 text-xs text-white/50">{r.paidAt ? `Выплачено ${fmtDateLong(r.paidAt.slice(0, 10))}` : `Выплата 5-го числа следующего месяца`}</div>
                </div>
                {!r.paidAt && r.toPay > 0 && (
                  <Button variant="primary" className="mt-4" icon={<Banknote className="size-4" />} onClick={() => (markPaid(month, [id]), toast('Выплачено (демо)', `${emp.name} · ${fmtMoney(r.toPay)}`))}>
                    Отметить выплату
                  </Button>
                )}
                {r.paidAt && <div className="mt-4 flex items-center gap-2 text-sm text-emerald-300"><Check className="size-4" /> Выплачено</div>}
              </div>
            </div>
          </div>

          <Card
            title={emp.percentBase === 'orders' ? 'Принятые заказ-наряды' : 'Выполненные работы'}
            description={`${fmtMonthKey(month)} · ${nWord(lines.length, 'строка', 'строки', 'строк')}${tech ? ` · ${fmtNum(r.normHours)} н/ч` : ''}`}
            className="overflow-hidden"
          >
            {lines.length === 0 ? (
              <EmptyState icon={<FileText className="size-5" />} title="Нет закрытых работ за месяц" />
            ) : (
              <div className="max-h-[520px] overflow-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="sticky top-0 border-y border-line bg-surface-2 text-[11.5px] tracking-wide whitespace-nowrap text-muted uppercase">
                    <tr>
                      <th className="h-9 pl-5 text-left font-medium">Дата</th>
                      <th className="px-3 text-left font-medium">Работа</th>
                      {tech && <th className="px-3 text-right font-medium">Н/ч</th>}
                      <th className="px-3 text-right font-medium">Сумма</th>
                      <th className="pr-5 text-right font-medium">{r.percent ? `${r.percent}%` : 'Начислено'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {lines.map((l, i) => (
                      <tr key={i} className="hover:bg-surface-2">
                        <td className="py-2 pl-5 whitespace-nowrap text-ink-2">{fmtDate(l.date)}</td>
                        <td className="px-3 py-2">
                          <div className="text-ink">{l.name}</div>
                          <Link to={`/work-orders/${l.orderId}`} className="text-xs text-muted hover:text-accent-ink">{l.number} · {l.vehicle}</Link>
                        </td>
                        {tech && <td className="num px-3 py-2 text-right text-ink-2">{l.norm || '—'}</td>}
                        <td className="num px-3 py-2 text-right whitespace-nowrap text-ink">{fmtMoney(l.sum)}</td>
                        <td className="num py-2 pr-5 text-right whitespace-nowrap text-ink-2">{fmtMoney(Math.round((l.sum * r.percent) / 100))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

const PRow = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3 text-white/70">
    <span>{k}</span>
    <span className="num text-white/90">{v}</span>
  </div>
)
