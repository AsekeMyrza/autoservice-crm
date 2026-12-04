/**
 * Логика расписания: рабочие окна, конфликты, подбор поста и свободных слотов.
 * Чистые функции — их же можно будет перенести на backend (проверка при записи из BMW Town).
 */
import type { Appointment, Bay, Client, ServiceCategory, Settings, Vehicle } from '../types'
import { addDaysISO, fmtWeekdayLong, isoWeekday, minToTime, timeToMin, todayISO } from './utils'

export const isActiveAppt = (a: Appointment) => a.status !== 'cancelled' && a.status !== 'no_show'

/** Новая онлайн-запись: пришла за последние 3 дня и ещё не обработана администратором */
export const isNewOnline = (a: Appointment) =>
  a.source === 'online' &&
  a.status === 'scheduled' &&
  !a.confirmedAt &&
  a.date >= todayISO() &&
  Date.now() - new Date(a.createdAt).getTime() < 3 * 86_400_000

export const overlaps = (s1: number, d1: number, s2: number, d2: number) => s1 < s2 + d2 && s2 < s1 + d1

/** Рабочее окно дня в минутах или null, если выходной */
export function workWindow(settings: Settings, date: string) {
  const wh = settings.workHours.find((d) => d.day === isoWeekday(date))
  if (!wh?.enabled) return null
  return { open: timeToMin(wh.open), close: timeToMin(wh.close) }
}

export const nowMinutes = () => {
  const n = new Date()
  return n.getHours() * 60 + n.getMinutes()
}

export interface SlotQuery {
  date: string
  start: string
  durationMin: number
  bayId: string
  employeeId?: string
  excludeId?: string
}

/** Пересечения по посту и по мастеру (мастер не может быть на двух постах одновременно) */
export function findConflicts(appointments: Appointment[], q: SlotQuery) {
  const s = timeToMin(q.start)
  const same = appointments.filter(
    (a) => a.id !== q.excludeId && a.date === q.date && isActiveAppt(a) && overlaps(s, q.durationMin, timeToMin(a.start), a.durationMin),
  )
  return {
    bay: same.filter((a) => a.bayId === q.bayId),
    master: q.employeeId ? same.filter((a) => a.employeeId === q.employeeId && a.bayId !== q.bayId) : [],
  }
}

/** Насколько пост подходит под категории услуг: доля совпадающих категорий */
export const bayScore = (bay: Bay, cats: ServiceCategory[]) =>
  !cats.length || !bay.categories?.length ? 0 : cats.filter((c) => bay.categories!.includes(c)).length / cats.length

export function rankBays(bays: Bay[], cats: ServiceCategory[]) {
  const ranked = bays
    .filter((b) => b.active)
    .map((bay) => ({ bay, score: bayScore(bay, cats) }))
    .sort((a, b) => b.score - a.score)
  const suitable = ranked.filter((r) => r.score > 0)
  return { ranked, suitable: suitable.length ? suitable.map((r) => r.bay) : ranked.map((r) => r.bay) }
}

export interface Slot {
  date: string
  start: string
  bayId: string
}

function indexByDate(appointments: Appointment[]) {
  const m = new Map<string, Appointment[]>()
  for (const a of appointments) {
    if (!isActiveAppt(a)) continue
    const arr = m.get(a.date) ?? []
    arr.push(a)
    m.set(a.date, arr)
  }
  return m
}

const bayFree = (dayAppts: Appointment[], bayId: string, start: number, dur: number, excludeId?: string) =>
  !dayAppts.some((a) => a.id !== excludeId && a.bayId === bayId && overlaps(start, dur, timeToMin(a.start), a.durationMin))

/** Все свободные старты на дату (для онлайн-записи): шаг 30 минут, любой из подходящих постов */
export function daySlots(opts: {
  appointments: Appointment[]
  settings: Settings
  date: string
  durationMin: number
  bayIds: string[]
  minStartMin?: number
  step?: number
}) {
  const { settings, date, durationMin, bayIds, step = 30 } = opts
  const win = workWindow(settings, date)
  if (!win) return []
  const dayAppts = indexByDate(opts.appointments).get(date) ?? []
  const from = Math.max(win.open, Math.ceil((opts.minStartMin ?? 0) / step) * step)
  const out: { start: string; bayId: string }[] = []
  for (let t = from; t + durationMin <= win.close; t += step) {
    const bayId = bayIds.find((b) => bayFree(dayAppts, b, t, durationMin))
    if (bayId) out.push({ start: minToTime(t), bayId })
  }
  return out
}

/** Ближайшие свободные окна начиная с «сейчас» — для подсказок в форме записи */
export function findFreeSlots(opts: {
  appointments: Appointment[]
  settings: Settings
  durationMin: number
  bayIds: string[]
  fromDate?: string
  days?: number
  limit?: number
  perDay?: number
  excludeId?: string
}): Slot[] {
  const { settings, durationMin, bayIds, days = 14, limit = 6, perDay = 2, excludeId } = opts
  const fromDate = opts.fromDate && opts.fromDate > todayISO() ? opts.fromDate : todayISO()
  const byDate = indexByDate(opts.appointments)
  const out: Slot[] = []
  for (let i = 0; i < days && out.length < limit; i++) {
    const date = addDaysISO(fromDate, i)
    const win = workWindow(settings, date)
    if (!win) continue
    const dayAppts = byDate.get(date) ?? []
    let t = date === todayISO() ? Math.max(win.open, Math.ceil((nowMinutes() + 30) / 30) * 30) : win.open
    let n = 0
    while (t + durationMin <= win.close && out.length < limit && n < perDay) {
      const bayId = bayIds.find((b) => bayFree(dayAppts, b, t, durationMin, excludeId))
      if (bayId) {
        out.push({ date, start: minToTime(t), bayId })
        n++
        t += Math.max(durationMin, 120) // разносим подсказки по времени дня
      } else t += 30
    }
  }
  return out
}

/** Текст напоминания клиенту (WhatsApp / SMS) */
export function reminderText(opts: { client?: Client; vehicle?: Vehicle; date: string; start: string; settings: Settings }) {
  const { client, vehicle, date, start, settings } = opts
  const name = client?.name.split(' ')[0] ?? 'клиент'
  const car = vehicle ? `${vehicle.make} ${vehicle.model} (${vehicle.plate})` : 'ваш автомобиль'
  return (
    `Здравствуйте, ${name}! Напоминаем о записи в ${settings.company.name} ` +
    `${fmtWeekdayLong(date)} в ${start}. Автомобиль: ${car}. ` +
    `Адрес: ${settings.company.city}, ${settings.company.address}. ` +
    `Подтвердите, пожалуйста, ответом «Да» или позвоните: ${settings.company.phone}.`
  )
}

export const CANCEL_REASONS = [
  'Клиент передумал',
  'Перенёс на другую дату',
  'Не дозвонились для подтверждения',
  'Решил вопрос в другом сервисе',
  'Нет нужных запчастей',
]
