/**
 * Сотрудники: смены, табель, выработка и расчёт зарплаты.
 * Налоги и взносы (ИПН, ОПВ, СО, ВОСМС) здесь не считаются — это зона 1С.
 */
import type { Employee, PayAdjustment, Schedule, Service, Settings, ShiftType, WorkOrder } from '../types'
import { addDaysISO, isoWeekday, localDay, minToTime, orderTotals, parseDate, toISODate, todayISO } from './utils'
import { workWindow } from './schedule'

export const TECH_ROLES = ['mechanic', 'diagnostician', 'electrician', 'bodyman']

export const SHIFT: Record<ShiftType, { label: string; short: string; work: boolean; cls: string; dot: string }> = {
  day: { label: 'Дневная', short: 'Д', work: true, cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', dot: 'bg-sky-500' },
  morning: { label: 'Утренняя', short: 'У', work: true, cls: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300', dot: 'bg-cyan-500' },
  evening: { label: 'Вечерняя', short: 'В', work: true, cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', dot: 'bg-violet-500' },
  off: { label: 'Выходной', short: '', work: false, cls: 'text-muted', dot: 'bg-line-strong' },
  vacation: { label: 'Отпуск', short: 'О', work: false, cls: 'bg-amber-500/20 text-amber-700 dark:text-amber-300', dot: 'bg-amber-500' },
  sick: { label: 'Больничный', short: 'Б', work: false, cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300', dot: 'bg-rose-500' },
}

export const shiftOf = (schedule: Schedule, employeeId: string, date: string): ShiftType => schedule[employeeId]?.[date] ?? 'off'

/** Время смены с учётом графика работы сервиса в этот день */
export function shiftWindow(type: ShiftType, settings: Settings, date: string) {
  const win = workWindow(settings, date)
  if (!win || !SHIFT[type].work) return null
  if (type === 'morning') return { start: win.open, end: Math.min(win.close, win.open + 6 * 60) }
  if (type === 'evening') return { start: Math.max(win.open, win.close - 6 * 60), end: win.close }
  return { start: win.open, end: win.close }
}
export const shiftHours = (type: ShiftType, settings: Settings, date: string) => {
  const w = shiftWindow(type, settings, date)
  return w ? (w.end - w.start) / 60 : 0
}
export const shiftTime = (type: ShiftType, settings: Settings, date: string) => {
  const w = shiftWindow(type, settings, date)
  return w ? `${minToTime(w.start)}–${minToTime(w.end)}` : SHIFT[type].label
}

// ─────────── Месяцы ───────────
export const monthKey = (iso: string) => iso.slice(0, 7)
export function monthDates(key: string) {
  const [y, m] = key.split('-').map(Number)
  const out: string[] = []
  for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) out.push(toISODate(d))
  return out
}
export const shiftMonth = (key: string, delta: number) => {
  const [y, m] = key.split('-').map(Number)
  return toISODate(new Date(y, m - 1 + delta, 1)).slice(0, 7)
}
const dfMonth = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
export const fmtMonthKey = (key: string) => {
  const s = dfMonth.format(parseDate(`${key}-01`)).replace(' г.', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Шаблоны графика: 5/2 (пн–пт), 2/2 (от даты-якоря), очистить */
export function fillPattern(pattern: '5/2' | '2/2' | 'clear', dates: string[], settings: Settings, anchor = dates[0]) {
  const out: Record<string, ShiftType> = {}
  for (const d of dates) {
    const open = !!workWindow(settings, d)
    if (pattern === 'clear' || !open) out[d] = 'off'
    else if (pattern === '5/2') out[d] = isoWeekday(d) <= 5 ? 'day' : 'off'
    else {
      const idx = Math.round((parseDate(d).getTime() - parseDate(anchor).getTime()) / 86_400_000)
      out[d] = ((idx % 4) + 4) % 4 < 2 ? 'day' : 'off'
    }
  }
  return out
}

// ─────────── Выработка и зарплата ───────────
export interface PayrollRow {
  emp: Employee
  month: string
  plannedShifts: number // по графику на весь месяц (смены + отпуск + больничный)
  shifts: number // отработано на дату расчёта
  hours: number
  vacationDays: number
  sickDays: number
  fixedPart: number
  base: number // ₸, от чего считается процент
  percent: number
  percentPart: number
  bonuses: number
  penalties: number
  advances: number
  gross: number
  toPay: number
  paidAt?: string
  lines: number
  orders: number
  normHours: number
  utilization: number // нормо-часы / часы в смене
}

export function computePayroll(input: {
  employees: Employee[]
  workOrders: WorkOrder[]
  services: Service[]
  schedule: Schedule
  adjustments: PayAdjustment[]
  paid: Record<string, Record<string, string>>
  settings: Settings
  month: string
  asOf?: string // для текущего месяца — начисление на сегодня
}): PayrollRow[] {
  const { employees, workOrders, services, schedule, adjustments, paid, settings, month, asOf = todayISO() } = input
  const dates = monthDates(month)
  const elapsed = dates.filter((d) => d <= asOf).length / dates.length
  const normBy = new Map(services.map((s) => [s.id, s.normHours]))
  const closed = workOrders.filter((o) => o.status === 'closed' && o.closedAt && localDay(o.closedAt).startsWith(month))

  return employees
    .filter((e) => e.status !== 'dismissed')
    .map((emp) => {
      let shifts = 0
      let hours = 0
      let vacationDays = 0
      let sickDays = 0
      let plannedShifts = 0
      for (const d of dates) {
        const t = shiftOf(schedule, emp.id, d)
        if (t !== 'off') plannedShifts++
        if (d > asOf) continue
        if (SHIFT[t].work) {
          shifts++
          hours += shiftHours(t, settings, d)
        } else if (t === 'vacation') vacationDays++
        else if (t === 'sick') sickDays++
      }
      // Оклад: пропорционально сменам от плана месяца; отпуск оплачивается, больничный — нет (оплачивается из соцстраха).
      // В текущем месяце — нарастающим итогом на дату расчёта.
      const fixed = emp.salaryType === 'percent' ? 0 : emp.salaryFixed ?? 0
      const fixedPart = plannedShifts ? Math.round((fixed * (shifts + vacationDays)) / plannedShifts) : Math.round(fixed * elapsed)

      let base = 0
      let lines = 0
      let normHours = 0
      const ordersSet = new Set<string>()
      for (const o of closed) {
        const k = 1 - (o.discount || 0) / 100
        for (const w of o.works) {
          if (w.employeeId !== emp.id || w.status === 'declined') continue
          lines++
          normHours += (w.serviceId ? normBy.get(w.serviceId) ?? 0 : 0) * w.qty
          ordersSet.add(o.id)
          if ((emp.percentBase ?? 'works') === 'works') base += w.qty * w.price * k
        }
        if (emp.percentBase === 'orders' && o.receiverId === emp.id) {
          const t = orderTotals(o)
          base += t.works - t.discount
          ordersSet.add(o.id)
        }
      }
      const percent = emp.salaryType === 'fixed' ? 0 : emp.percent ?? 0
      const percentPart = Math.round((base * percent) / 100)
      const adj = adjustments.filter((a) => a.employeeId === emp.id && a.month === month)
      const sum = (kind: PayAdjustment['kind']) => adj.filter((a) => a.kind === kind).reduce((s, a) => s + a.amount, 0)
      const bonuses = sum('bonus')
      const penalties = sum('penalty')
      const advances = sum('advance')
      const gross = fixedPart + percentPart + bonuses - penalties
      return {
        emp,
        month,
        plannedShifts,
        shifts,
        hours,
        vacationDays,
        sickDays,
        fixedPart,
        base: Math.round(base),
        percent,
        percentPart,
        bonuses,
        penalties,
        advances,
        gross,
        toPay: Math.max(0, gross - advances),
        paidAt: paid[month]?.[emp.id],
        lines,
        orders: ordersSet.size,
        normHours: Math.round(normHours * 10) / 10,
        utilization: hours ? Math.round((normHours / hours) * 100) : 0,
      }
    })
}

/** Ближайшие даты (для мини-календаря в карточке) */
export const datesFrom = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDaysISO(start, i))
