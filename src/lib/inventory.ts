/** Склад: резервы под заказ-наряды, доступный остаток, статусы и закупки */
import type { PartCategory, PurchaseOrder, PurchaseStatus, StockItem, WorkOrder } from '../types'
import { WO_ACTIVE, type Tone } from './meta'

export const PART_CATEGORIES: PartCategory[] = [
  'Масла и жидкости',
  'Фильтры',
  'Тормоза',
  'Подвеска',
  'Двигатель',
  'Трансмиссия',
  'Электрика',
  'Расходники',
]

/** Резерв: запчасти в открытых заказ-нарядах, ещё не списанные со склада */
export function reservedMap(workOrders: WorkOrder[]) {
  const m = new Map<string, number>()
  for (const o of workOrders) {
    if (!WO_ACTIVE.includes(o.status) || o.writtenOff) continue
    for (const p of o.parts) {
      if (!p.stockItemId || p.status === 'declined') continue
      m.set(p.stockItemId, (m.get(p.stockItemId) ?? 0) + p.qty)
    }
  }
  return m
}

export type StockState = 'ok' | 'low' | 'out'
export const STOCK_STATE: Record<StockState, { label: string; tone: Tone }> = {
  ok: { label: 'В наличии', tone: 'green' },
  low: { label: 'Заканчивается', tone: 'amber' },
  out: { label: 'Нет на складе', tone: 'red' },
}
export const stockState = (item: StockItem, reserved = 0): StockState => {
  const free = item.qty - reserved
  if (free <= 0) return 'out'
  if (item.qty <= item.minQty) return 'low'
  return 'ok'
}

export const markup = (item: Pick<StockItem, 'cost' | 'price'>) => (item.cost ? Math.round(((item.price - item.cost) / item.cost) * 100) : 0)

export const PURCHASE_STATUS: Record<PurchaseStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Черновик', tone: 'gray' },
  ordered: { label: 'Заказан', tone: 'blue' },
  received: { label: 'Оприходован', tone: 'green' },
  cancelled: { label: 'Отменён', tone: 'red' },
}
export const poTotal = (po: Pick<PurchaseOrder, 'lines'>) => po.lines.reduce((s, l) => s + l.qty * l.cost, 0)

/** Сколько заказать, чтобы вернуться к двойному минимальному остатку */
export const suggestedQty = (item: StockItem, reserved = 0) => Math.max(1, item.minQty * 2 - (item.qty - reserved))

/** Себестоимость и маржа заказ-наряда (по согласованным строкам) */
export function orderMargin(o: Pick<WorkOrder, 'works' | 'parts' | 'discount'>) {
  const parts = o.parts.filter((p) => p.status !== 'declined')
  const partsRevenue = parts.reduce((s, p) => s + p.qty * p.price, 0)
  const partsCost = parts.reduce((s, p) => s + p.qty * (p.cost ?? p.price * 0.65), 0)
  const works = o.works.filter((w) => w.status !== 'declined').reduce((s, w) => s + w.qty * w.price, 0)
  const worksNet = works - Math.round((works * (o.discount || 0)) / 100)
  const partsMargin = partsRevenue - partsCost
  return { partsRevenue, partsCost, partsMargin, worksNet, gross: worksNet + partsMargin }
}
