import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  Eraser,
  FileText,
  Mail,
  Minus,
  Phone,
  Plus,
  Star,
  UserPlus,
  Users,
  Wand2,
} from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { usePayroll } from '../store/selectors'
import { Avatar, Badge, Button, Card, EmptyState, PageHeader, SearchInput, Segmented, Select } from '../components/ui/primitives'
import { Menu, MenuItem } from '../components/ui/overlays'
import { cn, fmtDate, fmtMoney, fmtMoneyShort, fmtNum, isoWeekday, matches, nWord, parseDate, todayISO } from '../lib/utils'
import { PERMISSIONS, ROLES } from '../lib/meta'
import { SHIFT, TECH_ROLES, fillPattern, fmtMonthKey, monthDates, monthKey, shiftHours, shiftMonth, shiftOf, shiftTime, type PayrollRow } from '../lib/staff'
import { isActiveAppt, workWindow } from '../lib/schedule'
import type { EmployeeStatus, Role, ShiftType } from '../types'

type Tab = 'team' | 'schedule' | 'payroll' | 'roles'

export default function Employees() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'team'
  const employees = useData((s) => s.employees)
  const schedule = useData((s) => s.schedule)
  const openModal = useUI((s) => s.openModal)
  const today = todayISO()
  const onShift = employees.filter((e) => SHIFT[shiftOf(schedule, e.id, today)].work).length

  return (
    <div>
      <PageHeader
        title="Сотрудники"
        subtitle={`${nWord(employees.length, 'сотрудник', 'сотрудника', 'сотрудников')} · сегодня на смене ${onShift} · ${employees.filter((e) => e.status === 'vacation').length} в отпуске`}
        actions={
          <>
            <Segmented<Tab>
              value={tab}
              onChange={(t) => setParams(t === 'team' ? {} : { tab: t })}
              options={[
                { value: 'team', label: 'Команда' },
                { value: 'schedule', label: 'График' },
                { value: 'payroll', label: 'Зарплата' },
                { value: 'roles', label: 'Роли и доступы' },
              ]}
            />
            <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => openModal({ type: 'employee' })}>
              Добавить сотрудника
            </Button>
          </>
        }
      />
      {tab === 'team' && <TeamTab />}
      {tab === 'schedule' && <ScheduleTab />}
      {tab === 'payroll' && <PayrollTab />}
      {tab === 'roles' && <RolesTab />}
    </div>
  )
}

// ─────────── Команда ───────────
function TeamTab() {
  const employees = useData((s) => s.employees)
  const schedule = useData((s) => s.schedule)
  const settings = useData((s) => s.settings)
  const openModal = useUI((s) => s.openModal)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [role, setRole] = useState<Role | 'all'>('all')
  const [status, setStatus] = useState<EmployeeStatus | 'all'>('all')
  const today = todayISO()
  const month = monthKey(today)
  const payroll = usePayroll(month)
  const byId = new Map(payroll.map((r) => [r.emp.id, r]))

  const rows = employees.filter((e) => (role === 'all' || e.role === role) && (status === 'all' || e.status === status) && matches(q, e.name, e.phone, e.email, ...e.skills))

  return (
    <>
      <div className="mb-4 flex animate-rise flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Имя, телефон, навык…" className="sm:w-72" />
        <Select value={role} onChange={(e) => setRole(e.target.value as Role | 'all')} className="h-9 sm:w-52">
          <option value="all">Все роли</option>
          {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        <Segmented<EmployeeStatus | 'all'>
          size="sm"
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'Все' },
            { value: 'active', label: 'Работают' },
            { value: 'vacation', label: 'Отпуск' },
          ]}
        />
        <span className="text-[13px] text-muted sm:ml-auto">Показатели за {fmtMonthKey(month).toLowerCase()}</span>
      </div>
      {rows.length === 0 ? (
        <Card><EmptyState icon={<Users className="size-5" />} title="Сотрудники не найдены" /></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((e, i) => {
            const r = byId.get(e.id)
            const role = ROLES[e.role]
            const tech = TECH_ROLES.includes(e.role)
            const shift = shiftOf(schedule, e.id, today)
            return (
              <div
                key={e.id}
                role="link"
                tabIndex={0}
                onClick={() => navigate(`/employees/${e.id}`)}
                onKeyDown={(ev) => ev.key === 'Enter' && navigate(`/employees/${e.id}`)}
                style={{ animationDelay: `${i * 35}ms` }}
                className="group flex animate-rise cursor-pointer flex-col rounded-2xl border border-line bg-surface transition-[border,box-shadow] hover:border-line-strong hover:shadow-[0_8px_24px_-12px_rgba(0,0,0,.18)]"
              >
                <div className="flex items-start gap-3.5 p-5">
                  <div className="relative">
                    <Avatar name={e.name} size={48} />
                    <span className={cn('absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full ring-[3px] ring-surface', SHIFT[shift].work ? 'bg-emerald-500' : SHIFT[shift].dot)} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-ink">{e.name}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone={role.tone}>{role.label}</Badge>
                      <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-medium', SHIFT[shift].work ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : SHIFT[shift].cls || 'bg-surface-3 text-muted')}>
                        {SHIFT[shift].work ? `На смене · ${shiftTime(shift, settings, today)}` : `Сегодня: ${SHIFT[shift].label.toLowerCase()}`}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={(ev) => (ev.stopPropagation(), openModal({ type: 'employee', id: e.id }))}
                    className="rounded-md p-1.5 text-muted opacity-60 group-hover:opacity-100 hover:bg-surface-3 hover:text-ink"
                    aria-label="Редактировать"
                  >
                    <Ellipsis className="size-4" />
                  </button>
                </div>
                <div className="space-y-1 px-5 text-[13px] text-ink-2">
                  <div className="num flex items-center gap-2"><Phone className="size-3.5 text-muted" /> {e.phone}</div>
                  <div className="flex items-center gap-2 truncate"><Mail className="size-3.5 text-muted" /> {e.email}</div>
                </div>
                <div className="flex flex-wrap gap-1 px-5 pt-3">
                  {e.skills.map((sk) => <span key={sk} className="rounded-md bg-surface-3 px-2 py-0.5 text-[11.5px] text-ink-2">{sk}</span>)}
                </div>
                <div className="mt-auto pt-4" />
                <div className="grid grid-cols-3 gap-px border-y border-line bg-line">
                  <Stat label={tech ? 'Выработка' : e.percentBase === 'orders' ? 'Выручка ЗН' : 'Смен'} value={tech || e.percentBase === 'orders' ? fmtMoneyShort(r?.base ?? 0) : String(r?.shifts ?? 0)} />
                  <Stat label={tech ? 'Загрузка' : 'Часов'} value={tech ? `${r?.utilization ?? 0}%` : String(r?.hours ?? 0)} warn={tech && (r?.utilization ?? 0) > 100} />
                  <Stat label="Начислено" value={fmtMoneyShort(r?.gross ?? 0)} />
                </div>
                <div className="flex items-center justify-between px-5 py-2.5 text-xs text-muted">
                  <span>
                    {e.salaryType === 'fixed' && (e.salaryFixed ? `Оклад ${fmtMoney(e.salaryFixed)}` : 'Собственник')}
                    {e.salaryType === 'percent' && `${e.percent}% от работ`}
                    {e.salaryType === 'mixed' && `${fmtMoneyShort(e.salaryFixed ?? 0)} + ${e.percent}% ${e.percentBase === 'orders' ? 'от выручки ЗН' : 'от работ'}`}
                  </span>
                  <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-amber-400 text-amber-400" /> {e.rating.toFixed(1)}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

const Stat = ({ label, value, warn }: { label: string; value: React.ReactNode; warn?: boolean }) => (
  <div className="bg-surface px-4 py-3">
    <div className="text-[11.5px] text-muted">{label}</div>
    <div className={cn('num mt-0.5 text-sm font-semibold', warn ? 'text-amber-600' : 'text-ink')}>{value}</div>
  </div>
)

const MonthSwitch = ({ month, setMonth }: { month: string; setMonth: (m: string) => void }) => (
  <div className="flex items-center gap-1">
    <button onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-lg border border-line p-1.5 text-ink-2 hover:bg-surface-3" aria-label="Предыдущий месяц">
      <ChevronLeft className="size-4" />
    </button>
    <span className="min-w-36 text-center font-display text-[15px] font-semibold text-ink">{fmtMonthKey(month)}</span>
    <button onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-lg border border-line p-1.5 text-ink-2 hover:bg-surface-3" aria-label="Следующий месяц">
      <ChevronRight className="size-4" />
    </button>
  </div>
)

// ─────────── График смен ───────────
const BRUSHES: ShiftType[] = ['day', 'morning', 'evening', 'vacation', 'sick', 'off']

function ScheduleTab() {
  const employees = useData((s) => s.employees)
  const schedule = useData((s) => s.schedule)
  const settings = useData((s) => s.settings)
  const appointments = useData((s) => s.appointments)
  const setShifts = useData((s) => s.setShifts)
  const toast = useUI((s) => s.toast)
  const [month, setMonth] = useState(monthKey(todayISO()))
  const [brush, setBrush] = useState<ShiftType>('day')
  const [pending, setPending] = useState<Record<string, Record<string, ShiftType>>>({})
  const pendingRef = useRef<Record<string, Record<string, ShiftType>>>({})
  const painting = useRef(false)
  const dates = monthDates(month)
  const today = todayISO()
  const staff = [...employees.filter((e) => e.status !== 'dismissed')].sort(
    (a, b) => Number(!TECH_ROLES.includes(a.role)) - Number(!TECH_ROLES.includes(b.role)),
  )

  const valueOf = (empId: string, d: string) => pending[empId]?.[d] ?? shiftOf(schedule, empId, d)
  const paint = (empId: string, d: string) => {
    pendingRef.current = { ...pendingRef.current, [empId]: { ...(pendingRef.current[empId] ?? {}), [d]: brush } }
    setPending(pendingRef.current)
  }

  // Фиксируем «мазок» одной записью в хранилище, когда кнопку мыши отпустили
  useEffect(() => {
    const up = () => {
      if (!painting.current) return
      painting.current = false
      const p = pendingRef.current
      pendingRef.current = {}
      const n = Object.values(p).reduce((s, m) => s + Object.keys(m).length, 0)
      Object.entries(p).forEach(([emp, patch]) => setShifts(emp, patch))
      if (n) toast('График обновлён', `${nWord(n, 'день', 'дня', 'дней')} · ${SHIFT[brush].label.toLowerCase()}`, 'info')
      setPending({})
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [setShifts, toast, brush])

  const coverage = dates.map((d) => {
    const mech = staff.filter((e) => TECH_ROLES.includes(e.role) && SHIFT[valueOf(e.id, d)].work).length
    const appts = appointments.filter((a) => a.date === d && isActiveAppt(a)).length
    return { d, mech, appts, open: !!workWindow(settings, d) }
  })

  return (
    <div className="space-y-4">
      <Card className="animate-rise overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 xl:flex-row xl:items-center">
          <MonthSwitch month={month} setMonth={setMonth} />
          <div className="flex flex-wrap items-center gap-1.5 xl:ml-6">
            <span className="mr-1 text-[13px] text-muted">Кисть:</span>
            {BRUSHES.map((b) => (
              <button
                key={b}
                onClick={() => setBrush(b)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors',
                  brush === b ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-2 hover:border-line-strong',
                )}
              >
                {b === 'off' ? <Eraser className="size-3.5" /> : <span className={cn('flex size-4 items-center justify-center rounded text-[10px] font-bold', SHIFT[b].cls)}>{SHIFT[b].short}</span>}
                {SHIFT[b].label}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted xl:ml-auto">Выберите кисть и проведите по ячейкам</span>
        </div>

        <div className="overflow-x-auto select-none">
          <table className="border-collapse text-[12px]" style={{ minWidth: 260 + dates.length * 34 + 90 }}>
            <thead>
              <tr className="border-b border-line bg-surface-2">
                <th className="sticky left-0 z-10 w-[260px] bg-surface-2 px-4 py-2 text-left text-[11.5px] font-medium tracking-wide text-muted uppercase">Сотрудник</th>
                {dates.map((d) => {
                  const wd = isoWeekday(d)
                  return (
                    <th key={d} className={cn('w-[34px] px-0 py-1.5 text-center font-medium', d === today ? 'text-accent-ink' : wd >= 6 ? 'text-muted' : 'text-ink-2')}>
                      <div className={cn('num mx-auto flex size-6 items-center justify-center rounded-full', d === today && 'bg-accent text-white')}>{parseDate(d).getDate()}</div>
                      <div className="text-[10px] font-normal">{['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'][wd - 1]}</div>
                    </th>
                  )
                })}
                <th className="w-[90px] px-3 text-right text-[11.5px] font-medium tracking-wide text-muted uppercase">Смен · ч</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((e, i) => {
                const prevTech = i > 0 && TECH_ROLES.includes(staff[i - 1].role)
                const sep = prevTech && !TECH_ROLES.includes(e.role)
                let shifts = 0
                let hours = 0
                dates.forEach((d) => {
                  const t = valueOf(e.id, d)
                  if (SHIFT[t].work) {
                    shifts++
                    hours += shiftHours(t, settings, d)
                  }
                })
                return (
                  <tr key={e.id} className={cn('border-b border-line', sep && 'border-t-4 border-t-surface-2')}>
                    <td className="sticky left-0 z-10 bg-surface px-4 py-1.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={e.name} size={26} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-ink">{e.name}</div>
                          <div className="truncate text-[11px] text-muted">{ROLES[e.role].label}</div>
                        </div>
                        <Menu
                          width="w-56"
                          trigger={({ toggle }) => (
                            <button onClick={toggle} className="rounded p-1 text-muted hover:bg-surface-3 hover:text-ink" aria-label="Шаблоны графика">
                              <Wand2 className="size-3.5" />
                            </button>
                          )}
                        >
                          {(close) => (
                            <>
                              <div className="px-2.5 pt-1.5 pb-1 text-xs text-muted">Заполнить {fmtMonthKey(month).toLowerCase()}</div>
                              {[
                                ['5/2', '5/2 — пн–пт', dates[0]],
                                ['2/2', '2/2 — с 1-го числа', dates[0]],
                                ['2/2', '2/2 — со 2-го числа', dates[1]],
                                ['clear', 'Очистить месяц', dates[0]],
                              ].map(([p, label, anchor]) => (
                                <MenuItem
                                  key={label}
                                  danger={p === 'clear'}
                                  onClick={() => {
                                    close()
                                    setShifts(e.id, fillPattern(p as '5/2' | '2/2' | 'clear', dates, settings, anchor))
                                    toast('График заполнен', `${e.name} · ${label}`)
                                  }}
                                >
                                  {label}
                                </MenuItem>
                              ))}
                            </>
                          )}
                        </Menu>
                      </div>
                    </td>
                    {dates.map((d) => {
                      const t = valueOf(e.id, d)
                      const closed = !workWindow(settings, d)
                      return (
                        <td key={d} className={cn('p-[2px]', closed && 'hatch', d === today && 'bg-accent/[.06]')}>
                          <button
                            title={`${e.name} · ${fmtDate(d)} · ${SHIFT[t].work ? shiftTime(t, settings, d) : SHIFT[t].label}`}
                            onPointerDown={(ev) => {
                              ev.preventDefault()
                              painting.current = true
                              paint(e.id, d)
                            }}
                            onPointerEnter={() => painting.current && paint(e.id, d)}
                            className={cn(
                              'flex h-7 w-[30px] items-center justify-center rounded-md text-[11px] font-bold transition-colors hover:ring-2 hover:ring-accent/40',
                              t === 'off' ? 'text-transparent hover:bg-surface-3' : SHIFT[t].cls,
                              pending[e.id]?.[d] && 'ring-2 ring-accent',
                            )}
                          >
                            {SHIFT[t].short || '·'}
                          </button>
                        </td>
                      )
                    })}
                    <td className="num px-3 text-right text-[12.5px] whitespace-nowrap text-ink-2">
                      <b className="text-ink">{shifts}</b> · {hours}
                    </td>
                  </tr>
                )
              })}
              <tr className="border-t-2 border-line bg-surface-2">
                <td className="sticky left-0 z-10 bg-surface-2 px-4 py-2 text-[12px] font-medium text-ink-2">Механиков в смене</td>
                {coverage.map((c) => (
                  <td key={c.d} className="p-[2px] text-center">
                    {c.open && (
                      <span className={cn('num inline-flex h-6 w-[30px] items-center justify-center rounded-md text-[11.5px] font-semibold', c.mech <= 1 ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : c.mech === 2 ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'text-ink')}>
                        {c.mech}
                      </span>
                    )}
                  </td>
                ))}
                <td />
              </tr>
              <tr className="bg-surface-2">
                <td className="sticky left-0 z-10 bg-surface-2 px-4 py-2 text-[12px] font-medium text-ink-2">Записей клиентов</td>
                {coverage.map((c) => (
                  <td key={c.d} className="p-[2px] text-center">
                    {c.open && c.appts > 0 && (
                      <span className={cn('num inline-flex h-6 w-[30px] items-center justify-center rounded-md text-[11.5px]', c.mech && c.appts / c.mech > 5 ? 'bg-amber-500/15 font-semibold text-amber-700 dark:text-amber-300' : 'text-muted')}>
                        {c.appts}
                      </span>
                    )}
                  </td>
                ))}
                <td />
              </tr>
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-muted">
          <span>Д — {shiftTime('day', settings, dates.find((d) => isoWeekday(d) === 1) ?? dates[0])} (сб — короче)</span>
          <span>У — первые 6 часов</span>
          <span>В — последние 6 часов</span>
          <span><span className="font-semibold text-rose-600">≤1</span> механик в смене — риск не принять записи; жёлтым — больше 5 записей на механика</span>
        </div>
      </Card>
    </div>
  )
}

// ─────────── Зарплата ───────────
function PayrollTab() {
  const markPaid = useData((s) => s.markPayrollPaid)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const [month, setMonth] = useState(shiftMonth(monthKey(todayISO()), -1))
  const rows = usePayroll(month)
  const unpaid = rows.filter((r) => !r.paidAt && r.toPay > 0)
  const sum = (f: (r: PayrollRow) => number) => rows.reduce((s, r) => s + f(r), 0)
  const isCurrent = month === monthKey(todayISO())

  const exportCsv = () => {
    const header = ['Сотрудник', 'Должность', 'Смен', 'Часов', 'Оклад', 'База %', '%', 'Сдельно', 'Премии', 'Штрафы', 'Начислено', 'Аванс', 'К выплате', 'Выплачено']
    const lines = rows.map((r) =>
      [r.emp.name, ROLES[r.emp.role].label, r.shifts, r.hours, r.fixedPart, r.base, r.percent, r.percentPart, r.bonuses, r.penalties, r.gross, r.advances, r.toPay, r.paidAt ? r.paidAt.slice(0, 10) : '']
        .map((x) => `"${String(x).replace(/"/g, '""')}"`)
        .join(';'),
    )
    const blob = new Blob(['﻿' + [header.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `payroll-${month}.csv`
    a.click()
    toast('Ведомость выгружена', `${fmtMonthKey(month)} · ${rows.length} сотрудников`)
  }

  return (
    <div className="space-y-4">
      <div className="flex animate-rise flex-wrap items-center gap-3">
        <MonthSwitch month={month} setMonth={setMonth} />
        {isCurrent && <Badge tone="blue">Месяц не закрыт — суммы растут по мере закрытия заказ-нарядов</Badge>}
        <div className="flex gap-2 sm:ml-auto">
          <Button icon={<Download className="size-4" />} onClick={exportCsv}>Ведомость CSV</Button>
          <Button
            variant="primary"
            icon={<Banknote className="size-4" />}
            disabled={!unpaid.length}
            onClick={() => {
              markPaid(month, unpaid.map((r) => r.emp.id))
              toast('Зарплата выплачена (демо)', `${fmtMonthKey(month)} · ${fmtMoney(unpaid.reduce((s, r) => s + r.toPay, 0))}`)
            }}
          >
            Выплатить всем{unpaid.length ? ` (${unpaid.length})` : ''}
          </Button>
        </div>
      </div>

      <div className="grid animate-rise grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Фонд оплаты труда', fmtMoney(sum((r) => r.gross)), 'начислено за месяц'],
          ['Сдельная часть', fmtMoney(sum((r) => r.percentPart)), `${sum((r) => r.gross) ? Math.round((sum((r) => r.percentPart) / sum((r) => r.gross)) * 100) : 0}% ФОТ — процент от выработки`],
          ['Выдано авансов', fmtMoney(sum((r) => r.advances)), '15-го числа'],
          ['К выплате', fmtMoney(unpaid.reduce((s, r) => s + r.toPay, 0)), unpaid.length ? `выплата 5-го числа · ${nWord(unpaid.length, 'сотрудник', 'сотрудника', 'сотрудников')}` : 'всё выплачено'],
        ].map(([k, v, h]) => (
          <div key={k} className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1.5 font-display text-xl font-semibold text-ink">{v}</div>
            <div className="mt-0.5 text-xs text-muted">{h}</div>
          </div>
        ))}
      </div>

      <Card className="animate-rise overflow-hidden" title="Расчёт за месяц" description="Оклад — пропорционально сменам по графику (отпуск оплачивается, больничный — нет). Сдельная часть — процент от выработки: у механиков от своих работ, у приёмщиков от работ в принятых заказ-нарядах.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-sm">
            <thead className="border-y border-line bg-surface-2 text-[11.5px] tracking-wide whitespace-nowrap text-muted uppercase">
              <tr>
                <th className="h-10 pl-5 text-left font-medium">Сотрудник</th>
                <th className="px-3 text-right font-medium">Смен · ч</th>
                <th className="px-3 text-right font-medium">Оклад</th>
                <th className="px-3 text-right font-medium">Сдельно</th>
                <th className="px-3 text-right font-medium">Премии</th>
                <th className="px-3 text-right font-medium">Штрафы</th>
                <th className="px-3 text-right font-medium">Начислено</th>
                <th className="px-3 text-right font-medium">Аванс</th>
                <th className="px-3 text-right font-medium">К выплате</th>
                <th className="px-2 text-left font-medium">Статус</th>
                <th className="w-12 pr-4" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.emp.id} className="group hover:bg-surface-2">
                  <td className="py-2.5 pl-5">
                    <button onClick={() => navigate(`/employees/${r.emp.id}`)} className="flex items-center gap-2.5 text-left">
                      <Avatar name={r.emp.name} size={28} />
                      <span>
                        <span className="block font-medium text-ink hover:text-accent-ink">{r.emp.name}</span>
                        <span className="block text-xs text-muted">{ROLES[r.emp.role].label}</span>
                      </span>
                    </button>
                  </td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap text-ink-2">
                    {r.shifts}{r.plannedShifts > r.shifts + r.vacationDays + r.sickDays ? <span className="text-muted">/{r.plannedShifts}</span> : null} · {r.hours}
                    {(r.vacationDays > 0 || r.sickDays > 0) && (
                      <div className="text-[11px] text-muted">
                        {r.vacationDays > 0 && `отпуск ${r.vacationDays}`} {r.sickDays > 0 && `б/л ${r.sickDays}`}
                      </div>
                    )}
                  </td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap text-ink-2">{r.fixedPart ? fmtMoney(r.fixedPart) : '—'}</td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap text-ink-2">
                    {r.percentPart ? fmtMoney(r.percentPart) : '—'}
                    {r.percent > 0 && <div className="text-[11px] text-muted">{r.percent}% от {fmtMoneyShort(r.base)}</div>}
                  </td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap text-emerald-600 dark:text-emerald-400">{r.bonuses ? `+${fmtNum(r.bonuses)}` : '—'}</td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap text-rose-600">{r.penalties ? `−${fmtNum(r.penalties)}` : '—'}</td>
                  <td className="num px-3 py-2.5 text-right font-semibold whitespace-nowrap text-ink">{fmtMoney(r.gross)}</td>
                  <td className="num px-3 py-2.5 text-right whitespace-nowrap text-ink-2">{r.advances ? `−${fmtNum(r.advances)}` : '—'}</td>
                  <td className="num px-3 py-2.5 text-right font-semibold whitespace-nowrap text-ink">{fmtMoney(r.toPay)}</td>
                  <td className="px-3 py-2.5">
                    {r.paidAt ? <Badge tone="green" dot>Выплачено {fmtDate(r.paidAt.slice(0, 10))}</Badge> : r.toPay > 0 ? <Badge tone="amber">К выплате</Badge> : <Badge>—</Badge>}
                  </td>
                  <td className="pr-4">
                    <Menu
                      trigger={({ toggle }) => (
                        <button onClick={toggle} className="rounded-md p-1.5 text-muted opacity-60 group-hover:opacity-100 hover:bg-surface-3 hover:text-ink" aria-label="Действия">
                          <Ellipsis className="size-4" />
                        </button>
                      )}
                    >
                      {(close) => (
                        <>
                          <MenuItem icon={<FileText />} onClick={() => (close(), window.open(`/print/payslip/${r.emp.id}?month=${month}`, '_blank'))}>Расчётный лист</MenuItem>
                          <MenuItem icon={<Plus />} onClick={() => (close(), openModal({ type: 'payAdjust', employeeId: r.emp.id, month, kind: 'bonus' }))}>Премия</MenuItem>
                          <MenuItem icon={<Minus />} onClick={() => (close(), openModal({ type: 'payAdjust', employeeId: r.emp.id, month, kind: 'penalty' }))}>Штраф</MenuItem>
                          <MenuItem icon={<Banknote />} onClick={() => (close(), openModal({ type: 'payAdjust', employeeId: r.emp.id, month, kind: 'advance' }))}>Аванс</MenuItem>
                          {!r.paidAt && r.toPay > 0 && (
                            <MenuItem icon={<Check />} onClick={() => (close(), markPaid(month, [r.emp.id]), toast('Выплачено (демо)', `${r.emp.name} · ${fmtMoney(r.toPay)}`))}>Отметить выплату</MenuItem>
                          )}
                        </>
                      )}
                    </Menu>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-line bg-surface-2 font-semibold">
              <tr>
                <td className="py-3 pl-5 text-ink">Итого</td>
                <td className="num px-3 text-right text-ink-2">{sum((r) => r.shifts)}</td>
                <td className="num px-3 text-right text-ink">{fmtMoney(sum((r) => r.fixedPart))}</td>
                <td className="num px-3 text-right text-ink">{fmtMoney(sum((r) => r.percentPart))}</td>
                <td className="num px-3 text-right text-ink">{fmtNum(sum((r) => r.bonuses))}</td>
                <td className="num px-3 text-right text-ink">{fmtNum(sum((r) => r.penalties))}</td>
                <td className="num px-3 text-right text-ink">{fmtMoney(sum((r) => r.gross))}</td>
                <td className="num px-3 text-right text-ink">{fmtNum(sum((r) => r.advances))}</td>
                <td className="num px-3 text-right text-ink">{fmtMoney(sum((r) => r.toPay))}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-xs text-muted">
          Суммы до удержаний. ИПН, ОПВ, СО и ВОСМС рассчитываются и перечисляются в 1С — выгрузите ведомость в CSV. Выплата в прототипе демонстрационная.
        </p>
      </Card>
    </div>
  )
}

// ─────────── Роли и доступы ───────────
function RolesTab() {
  const employees = useData((s) => s.employees)
  const toast = useUI((s) => s.toast)
  const [perms, setPerms] = useState(() => Object.fromEntries(PERMISSIONS.map((p) => [p.key, new Set<Role>(p.roles)])))
  const roleKeys = useMemo(() => Object.keys(ROLES) as Role[], [])
  return (
    <div className="space-y-4">
      <div className="grid animate-rise gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {roleKeys.map((r) => {
          const n = employees.filter((e) => e.role === r).length
          return (
            <div key={r} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center justify-between">
                <Badge tone={ROLES[r].tone}>{ROLES[r].label}</Badge>
                <span className="num text-xs text-muted">{n} чел.</span>
              </div>
              <p className="mt-2 text-[13px] text-ink-2">{ROLES[r].description}</p>
            </div>
          )
        })}
      </div>
      <Card title="Матрица доступа" description="Кликните по ячейке, чтобы выдать или отозвать право. На этапе backend права будут проверяться на сервере." className="animate-rise overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-y border-line bg-surface-2">
              <tr>
                <th className="h-10 pl-5 text-left text-[11.5px] font-medium tracking-wide text-muted uppercase">Право</th>
                {roleKeys.map((r) => <th key={r} className="px-2 text-center text-[11.5px] font-medium text-muted">{ROLES[r].label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PERMISSIONS.map((p) => (
                <tr key={p.key} className="hover:bg-surface-2">
                  <td className="py-2.5 pl-5 text-ink">{p.label}</td>
                  {roleKeys.map((r) => {
                    const on = perms[p.key].has(r)
                    const isOwner = r === 'owner'
                    return (
                      <td key={r} className="px-2 py-2 text-center">
                        <button
                          disabled={isOwner}
                          onClick={() => {
                            setPerms((prev) => {
                              const next = { ...prev, [p.key]: new Set(prev[p.key]) }
                              if (on) next[p.key].delete(r)
                              else next[p.key].add(r)
                              return next
                            })
                            toast(on ? 'Право отозвано' : 'Право выдано', `${ROLES[r].label}: ${p.label}`, 'info')
                          }}
                          className={cn(
                            'inline-flex size-7 items-center justify-center rounded-md transition-colors',
                            on ? 'bg-accent/12 text-accent-ink hover:bg-accent/20' : 'text-line-strong hover:bg-surface-3 hover:text-muted',
                            isOwner && 'cursor-not-allowed opacity-70',
                          )}
                        >
                          {on ? <Check className="size-4" strokeWidth={2.5} /> : <Minus className="size-4" />}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
