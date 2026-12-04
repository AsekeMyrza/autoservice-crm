/**
 * Клиентская аналитика: сегменты, уровни лояльности, бонусы, шаблоны сообщений.
 * Чистые функции — их можно перенести на backend без изменений.
 */
import type { Appointment, Campaign, Client, LoyaltyTier, Message, MessageChannel, Settings, Vehicle, WorkOrder } from '../types'
import { WO_ACTIVE, type Tone } from './meta'
import { addDaysISO, diffDays, fmtDate, fmtNum, localDay, orderTotals, todayISO } from './utils'
import { isActiveAppt } from './schedule'

// ─────────── Лояльность ───────────
export const DEFAULT_TIERS: LoyaltyTier[] = [
  { id: 'base', name: 'Базовый', minSpend: 0, accrual: 3 },
  { id: 'silver', name: 'Silver', minSpend: 300_000, accrual: 5 },
  { id: 'gold', name: 'Gold', minSpend: 900_000, accrual: 7 },
  { id: 'platinum', name: 'Platinum', minSpend: 2_000_000, accrual: 10 },
]
export const TIER_TONE: Record<string, Tone> = { base: 'gray', silver: 'blue', gold: 'amber', platinum: 'violet' }

export function tierFor(spend: number, tiers: LoyaltyTier[]) {
  const sorted = [...tiers].sort((a, b) => a.minSpend - b.minSpend)
  let tier = sorted[0]
  for (const t of sorted) if (spend >= t.minSpend) tier = t
  const next = sorted.find((t) => t.minSpend > spend)
  return { tier, next, toNext: next ? next.minSpend - spend : 0 }
}

/** День визита по заказ-наряду (локальная дата закрытия) */
export const orderDay = (o: WorkOrder) => localDay(o.closedAt ?? o.createdAt)

export function spend12m(workOrders: WorkOrder[], clientId: string, asOf = todayISO()) {
  const from = addDaysISO(asOf, -365)
  return workOrders
    .filter((o) => o.clientId === clientId && o.status === 'closed' && orderDay(o) > from && orderDay(o) <= asOf)
    .reduce((s, o) => s + orderTotals(o).total, 0)
}

/** Бонусы за заказ-наряд: процент уровня от суммы работ после скидки (округление до 10) */
export function accrualFor(order: Pick<WorkOrder, 'works' | 'parts' | 'discount'>, percent: number) {
  const t = orderTotals(order)
  return Math.round(((t.works - t.discount) * percent) / 100 / 10) * 10
}

export const fmtBonus = (n: number) => `${fmtNum(n)} Б`

// ─────────── Сегменты ───────────
export type SegmentId = 'all' | 'new' | 'regular' | 'vip' | 'service_due' | 'at_risk' | 'lost' | 'birthday' | 'debtors'

export const SEGMENTS: { id: SegmentId; label: string; hint: string; tone: Tone }[] = [
  { id: 'all', label: 'Все клиенты', hint: 'Вся база', tone: 'gray' },
  { id: 'new', label: 'Новые', hint: 'В базе меньше 30 дней', tone: 'cyan' },
  { id: 'regular', label: 'Постоянные', hint: '3+ визита за 12 месяцев', tone: 'green' },
  { id: 'vip', label: 'VIP', hint: 'Статус VIP или уровень Gold / Platinum', tone: 'orange' },
  { id: 'service_due', label: 'Пора на ТО', hint: 'ТО в ближайшие 14 дней или просрочено, записи нет', tone: 'blue' },
  { id: 'at_risk', label: 'Под угрозой ухода', hint: 'Не были 90–180 дней', tone: 'amber' },
  { id: 'lost', label: 'Ушедшие', hint: 'Не были больше 180 дней', tone: 'red' },
  { id: 'birthday', label: 'ДР в этом месяце', hint: 'Поздравить и подарить бонусы', tone: 'violet' },
  { id: 'debtors', label: 'С долгом', hint: 'Есть неоплаченные заказ-наряды', tone: 'red' },
]
export const segmentLabel = (id: string) => SEGMENTS.find((s) => s.id === id)?.label ?? id

export interface ClientInsight {
  visits: number
  visits12: number
  ltv: number
  spend12m: number
  avgCheck: number
  lastVisit?: string
  firstVisit?: string
  daysSince?: number
  frequencyDays?: number
  debt: number
  activeOrders: number
  tier: LoyaltyTier
  nextTier?: LoyaltyTier
  toNext: number
  segments: SegmentId[]
  favServices: { id: string; name: string; count: number }[]
  favMasterId?: string
  serviceDue: boolean
  nextVisitExpected?: string
}

export function computeInsights(input: {
  clients: Client[]
  vehicles: Vehicle[]
  workOrders: WorkOrder[]
  appointments: Appointment[]
  settings: Settings
}) {
  const { clients, vehicles, workOrders, appointments, settings } = input
  const today = todayISO()
  const from12 = addDaysISO(today, -365)
  const month = new Date().getMonth() + 1

  const ordersBy = new Map<string, WorkOrder[]>()
  for (const o of workOrders) {
    const arr = ordersBy.get(o.clientId) ?? []
    arr.push(o)
    ordersBy.set(o.clientId, arr)
  }
  const vehiclesBy = new Map<string, Vehicle[]>()
  for (const v of vehicles) {
    const arr = vehiclesBy.get(v.clientId) ?? []
    arr.push(v)
    vehiclesBy.set(v.clientId, arr)
  }
  const upcoming = new Set(appointments.filter((a) => a.date >= today && isActiveAppt(a) && a.status !== 'done').map((a) => a.clientId))

  const out = new Map<string, ClientInsight>()
  for (const c of clients) {
    const orders = ordersBy.get(c.id) ?? []
    const closed = orders.filter((o) => o.status === 'closed').sort((a, b) => orderDay(a).localeCompare(orderDay(b)))
    const totals = closed.map((o) => orderTotals(o).total)
    const ltv = totals.reduce((s, x) => s + x, 0)
    const recent = closed.filter((o) => orderDay(o) > from12)
    const spend = recent.reduce((s, o) => s + orderTotals(o).total, 0)
    const lastVisit = closed.length ? orderDay(closed[closed.length - 1]) : undefined
    const firstVisit = closed.length ? orderDay(closed[0]) : undefined
    const debt = orders
      .filter((o) => o.status === 'closed' || o.status === 'ready')
      .reduce((s, o) => s + Math.max(0, orderTotals(o).total - o.paid), 0)
    const daysSince = lastVisit ? diffDays(today, lastVisit) : undefined
    const frequencyDays = closed.length >= 2 ? Math.max(1, Math.round(diffDays(lastVisit!, firstVisit!) / (closed.length - 1))) : undefined

    const svc = new Map<string, { id: string; name: string; count: number }>()
    const masters = new Map<string, number>()
    for (const o of closed)
      for (const w of o.works) {
        const k = w.serviceId ?? w.name
        const cur = svc.get(k) ?? { id: k, name: w.name, count: 0 }
        cur.count += w.qty
        svc.set(k, cur)
        if (w.employeeId) masters.set(w.employeeId, (masters.get(w.employeeId) ?? 0) + 1)
      }

    const vs = vehiclesBy.get(c.id) ?? []
    const serviceDue = vs.some((v) => v.nextServiceDate && diffDays(v.nextServiceDate, today) <= 14) && !upcoming.has(c.id)
    const { tier, next, toNext } = tierFor(spend, settings.loyalty.tiers)

    const segments: SegmentId[] = ['all']
    const isNew = diffDays(today, c.createdAt) <= 30
    const since = daysSince ?? (isNew ? 0 : diffDays(today, c.createdAt))
    if (isNew) segments.push('new')
    if (recent.length >= 3) segments.push('regular')
    if (c.status === 'vip' || tier.id === 'gold' || tier.id === 'platinum') segments.push('vip')
    if (serviceDue) segments.push('service_due')
    if (!isNew && since >= 90 && since < 180) segments.push('at_risk')
    if (!isNew && since >= 180) segments.push('lost')
    if (c.birthday && Number(c.birthday.slice(5, 7)) === month) segments.push('birthday')
    if (debt > 0) segments.push('debtors')

    out.set(c.id, {
      visits: closed.length,
      visits12: recent.length,
      ltv,
      spend12m: spend,
      avgCheck: closed.length ? ltv / closed.length : 0,
      lastVisit,
      firstVisit,
      daysSince,
      frequencyDays,
      debt,
      activeOrders: orders.filter((o) => WO_ACTIVE.includes(o.status)).length,
      tier,
      nextTier: next,
      toNext,
      segments,
      favServices: [...svc.values()].sort((a, b) => b.count - a.count).slice(0, 3),
      favMasterId: [...masters.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
      serviceDue,
      nextVisitExpected: lastVisit && frequencyDays ? addDaysISO(lastVisit, frequencyDays) : undefined,
    })
  }
  return out
}

// ─────────── Сообщения и рассылки ───────────
export const CHANNEL_LABEL: Record<MessageChannel, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' }
export const SMS_PRICE = 12 // ₸ за SMS-сегмент (демо-тариф)
export const smsParts = (text: string) => Math.max(1, Math.ceil(text.length / 70))

export const TEMPLATES: { id: string; name: string; text: string }[] = [
  {
    id: 'service',
    name: 'Напоминание о ТО',
    text: 'Здравствуйте, {имя}! Подходит срок планового ТО для {авто} ({госномер}). Запишитесь онлайн: {ссылка} — или ответьте на это сообщение, подберём удобное время.',
  },
  {
    id: 'winter',
    name: 'Сезонная акция',
    text: '{имя}, готовим авто к зиме! До конца месяца шиномонтаж и проверка аккумулятора со скидкой 10%. Запись: {ссылка}',
  },
  {
    id: 'winback',
    name: 'Вернуть клиента',
    text: '{имя}, давно не виделись! Дарим бесплатную компьютерную диагностику для {авто}. Предложение действует 14 дней: {ссылка}',
  },
  {
    id: 'birthday',
    name: 'Поздравление с ДР',
    text: '{имя}, с днём рождения! Дарим вам бонусы на любые работы. Сейчас на счёте: {бонусы}. Ждём в гости!',
  },
  {
    id: 'bonus',
    name: 'Остаток бонусов',
    text: '{имя}, на вашем счёте {бонусы}. Бонусами можно оплатить до 30% стоимости ремонта. Запись: {ссылка}',
  },
  { id: 'custom', name: 'Свой текст', text: '' },
]
export const TEMPLATE_VARS = ['{имя}', '{авто}', '{госномер}', '{бонусы}', '{дата_ТО}', '{ссылка}']

export function renderTemplate(text: string, ctx: { client?: Client; vehicle?: Vehicle; settings: Settings }) {
  const { client, vehicle, settings } = ctx
  return text
    .replaceAll('{имя}', client?.name.split(' ')[0] ?? 'клиент')
    .replaceAll('{авто}', vehicle ? `${vehicle.make} ${vehicle.model}` : 'ваш автомобиль')
    .replaceAll('{госномер}', vehicle?.plate || 'без номера')
    .replaceAll('{бонусы}', `${fmtNum(client?.bonus ?? 0)} бонусов`)
    .replaceAll('{дата_ТО}', vehicle?.nextServiceDate ? fmtDate(vehicle.nextServiceDate) : 'скоро')
    .replaceAll('{ссылка}', `${settings.company.website}/booking`)
}

/** Статистика рассылки: доставка, прочтение и отклик — онлайн-запись или запись через WhatsApp в течение 14 дней */
export function campaignStats(c: Campaign, messages: Message[], appointments: Appointment[]) {
  const msgs = messages.filter((m) => m.campaignId === c.id)
  const delivered = msgs.filter((m) => m.status === 'delivered' || m.status === 'read').length
  const read = msgs.filter((m) => m.status === 'read').length
  const failed = msgs.filter((m) => m.status === 'failed').length
  const recipients = new Set(msgs.map((m) => m.clientId))
  const until = new Date(new Date(c.sentAt).getTime() + 14 * 86_400_000).toISOString()
  const booked = new Set(
    appointments
      .filter((a) => recipients.has(a.clientId) && (a.source === 'online' || a.source === 'whatsapp') && a.createdAt > c.sentAt && a.createdAt <= until)
      .map((a) => a.clientId),
  )
  return { total: msgs.length, delivered, read, failed, booked: booked.size, bookedIds: booked }
}
