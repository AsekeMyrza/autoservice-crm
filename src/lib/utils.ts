import clsx, { type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { WorkOrder } from '../types'

/** Склейка классов с разрешением конфликтов Tailwind (последний выигрывает) */
export const cn = (...v: ClassValue[]) => twMerge(clsx(v))

export const uid = (prefix = '') =>
  prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)

// ─────────── Числа и деньги ───────────
const nf = new Intl.NumberFormat('ru-RU')
export const fmtNum = (n: number) => nf.format(Math.round(n))
export const fmtMoney = (n: number) => `${nf.format(Math.round(n))} ₸`
export const fmtMoneyShort = (n: number) => {
  const a = Math.abs(n)
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(a >= 10_000_000 ? 1 : 2).replace('.', ',')} млн ₸`
  if (a >= 1_000) return `${Math.round(n / 1_000)} тыс ₸`
  return fmtMoney(n)
}
export const fmtKm = (n: number) => `${nf.format(n)} км`

export const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}

/** «5 автомобилей», «1 автомобиль», «3 автомобиля» */
export const nWord = (n: number, one: string, few: string, many: string) => `${fmtNum(n)} ${plural(n, one, few, many)}`

// ─────────── Даты ───────────
const pad = (n: number) => String(n).padStart(2, '0')

/** Локальная дата в формате YYYY-MM-DD */
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseDate = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const todayISO = () => toISODate(new Date())
/** ISO-момент → локальная дата YYYY-MM-DD */
export const localDay = (iso: string) => toISODate(new Date(iso))
export const addDays = (d: Date, n: number) => {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}
export const addDaysISO = (s: string, n: number) => toISODate(addDays(parseDate(s), n))
export const startOfWeek = (d: Date) => {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const wd = (r.getDay() + 6) % 7 // Пн = 0
  return addDays(r, -wd)
}
export const diffDays = (a: string, b: string) =>
  Math.round((parseDate(a).getTime() - parseDate(b).getTime()) / 86_400_000)
export const isoWeekday = (s: string) => ((parseDate(s).getDay() + 6) % 7) + 1 // 1..7

export const timeToMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export const minToTime = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`

const dfShort = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
const dfLong = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
const dfWeekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' })
const dfWeekdayLong = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
const dfMonth = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })

export const fmtDate = (s?: string) => (s ? dfShort.format(parseDate(s)).replace('.', '') : '—')
export const fmtDateLong = (s?: string) => (s ? dfLong.format(parseDate(s)) : '—')
export const fmtWeekday = (s: string) => dfWeekday.format(parseDate(s))
export const fmtWeekdayLong = (s: string) => dfWeekdayLong.format(parseDate(s))
export const fmtMonth = (d: Date) => dfMonth.format(d)
/** С заглавной буквы (для заголовков: «Четверг, 3 декабря») */
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const fmtDateTime = (iso: string) => {
  const d = new Date(iso)
  return `${dfShort.format(d).replace('.', '')}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fmtRelDay = (s: string) => {
  const d = diffDays(s, todayISO())
  if (d === 0) return 'Сегодня'
  if (d === 1) return 'Завтра'
  if (d === -1) return 'Вчера'
  return fmtDate(s)
}
export const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} мин`
  return m ? `${h} ч ${m} мин` : `${h} ч`
}

// ─────────── Заказ-наряд: суммы ───────────
export const orderTotals = (o: Pick<WorkOrder, 'works' | 'parts' | 'discount'>) => {
  // отклонённые клиентом строки не входят в стоимость
  const works = o.works.filter((l) => l.status !== 'declined').reduce((s, l) => s + l.qty * l.price, 0)
  const parts = o.parts.filter((l) => l.status !== 'declined').reduce((s, l) => s + l.qty * l.price, 0)
  const subtotal = works + parts
  const discount = Math.round((works * (o.discount || 0)) / 100) // скидка — только на работы
  return { works, parts, subtotal, discount, total: subtotal - discount }
}

// ─────────── Прочее ───────────
export const initials = (name: string) =>
  name
    .replace(/[«»"]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('')

export const normalize = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[\s\-()+]/g, '')
export const matches = (q: string, ...fields: (string | undefined | number)[]) => {
  const nq = normalize(q)
  if (!nq) return true
  return fields.some((f) => f !== undefined && normalize(String(f)).includes(nq))
}

export const formatPhone = (raw: string) => {
  const d = raw.replace(/\D/g, '').replace(/^8/, '7')
  if (d.length !== 11) return raw
  return `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}`
}
