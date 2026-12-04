import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Boxes, Ellipsis, PackageCheck, PackageMinus, PackagePlus, Pencil, Plus, Send, Truck, X } from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput, Segmented, Select, Th } from '../components/ui/primitives'
import { Menu, MenuItem } from '../components/ui/overlays'
import { cn, fmtDate, fmtDateTime, fmtMoney, fmtMoneyShort, fmtNum, fmtRelDay, matches, nWord } from '../lib/utils'
import { PART_CATEGORIES, PURCHASE_STATUS, STOCK_STATE, markup, poTotal, reservedMap, stockState } from '../lib/inventory'
import type { PartCategory, StockMoveKind } from '../types'

type Tab = 'stock' | 'purchases' | 'moves'
type Filter = 'all' | 'low' | 'out' | 'reserved'

export default function Inventory() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'stock'
  const stock = useData((s) => s.stock)
  const workOrders = useData((s) => s.workOrders)
  const openModal = useUI((s) => s.openModal)
  const reserved = useMemo(() => reservedMap(workOrders), [workOrders])
  const value = stock.reduce((s, x) => s + x.qty * x.cost, 0)
  const short = stock.filter((x) => stockState(x, reserved.get(x.id)) !== 'ok').length

  return (
    <div>
      <PageHeader
        title="Склад"
        subtitle={`${nWord(stock.length, 'позиция', 'позиции', 'позиций')} · на ${fmtMoneyShort(value)} по закупке · ${short} требуют пополнения`}
        actions={
          <>
            <Segmented<Tab>
              value={tab}
              onChange={(t) => setParams(t === 'stock' ? {} : { tab: t })}
              options={[
                { value: 'stock', label: 'Остатки' },
                { value: 'purchases', label: 'Закупки' },
                { value: 'moves', label: 'Движение' },
              ]}
            />
            <Button icon={<Truck className="size-4" />} onClick={() => openModal({ type: 'purchase' })}>
              Заказ поставщику
            </Button>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openModal({ type: 'stockItem' })}>
              Новая позиция
            </Button>
          </>
        }
      />
      {tab === 'stock' && <StockTab reserved={reserved} />}
      {tab === 'purchases' && <PurchasesTab />}
      {tab === 'moves' && <MovesTab />}
    </div>
  )
}

function StockTab({ reserved }: { reserved: Map<string, number> }) {
  const stock = useData((s) => s.stock)
  const suppliers = useData((s) => s.suppliers)
  const openModal = useUI((s) => s.openModal)
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<PartCategory | 'all'>('all')
  const [filter, setFilter] = useState<Filter>((params.get('filter') as Filter) || 'all')

  const rows = useMemo(
    () =>
      stock
        .filter((x) => {
          const r = reserved.get(x.id) ?? 0
          const s = stockState(x, r)
          if (cat !== 'all' && x.category !== cat) return false
          if (filter === 'low' && s === 'ok') return false
          if (filter === 'out' && s !== 'out') return false
          if (filter === 'reserved' && !r) return false
          return matches(q, x.name, x.sku, x.brand, x.location)
        })
        .sort((a, b) => {
          const order = { out: 0, low: 1, ok: 2 }
          return order[stockState(a, reserved.get(a.id))] - order[stockState(b, reserved.get(b.id))] || a.category.localeCompare(b.category)
        }),
    [stock, reserved, cat, filter, q],
  )
  const counts = {
    low: stock.filter((x) => stockState(x, reserved.get(x.id)) !== 'ok').length,
    out: stock.filter((x) => stockState(x, reserved.get(x.id)) === 'out').length,
    reserved: stock.filter((x) => reserved.get(x.id)).length,
  }
  const reservedValue = stock.reduce((s, x) => s + (reserved.get(x.id) ?? 0) * x.cost, 0)
  const lowIds = stock.filter((x) => stockState(x, reserved.get(x.id)) !== 'ok').map((x) => x.id)

  return (
    <>
      <div className="mb-4 grid animate-rise grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Стоимость склада', fmtMoney(stock.reduce((s, x) => s + x.qty * x.cost, 0)), 'по закупочным ценам'],
          ['В резерве под заказ-наряды', fmtMoney(reservedValue), nWord(counts.reserved, 'позиция', 'позиции', 'позиций')],
          ['Требуют пополнения', String(counts.low), 'ниже минимального остатка'],
          ['Нет в наличии', String(counts.out), 'с учётом резерва'],
        ].map(([k, v, h], i) => (
          <div key={k} className={cn('rounded-2xl border bg-surface p-4', i >= 2 && Number(v) > 0 ? 'border-amber-500/40' : 'border-line')}>
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1.5 font-display text-xl font-semibold text-ink">{v}</div>
            <div className="mt-0.5 text-xs text-muted">{h}</div>
          </div>
        ))}
      </div>

      <Card className="animate-rise overflow-hidden" style={{ animationDelay: '60ms' }}>
        <div className="flex flex-col gap-3 border-b border-line p-4 xl:flex-row xl:items-center">
          <SearchInput value={q} onChange={setQ} placeholder="Название, артикул, бренд, ячейка…" className="xl:w-72" />
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Все', count: stock.length },
              { value: 'low', label: 'Пополнить', count: counts.low },
              { value: 'out', label: 'Нет в наличии', count: counts.out },
              { value: 'reserved', label: 'В резерве', count: counts.reserved },
            ]}
          />
          <div className="flex gap-2 xl:ml-auto">
            <Select value={cat} onChange={(e) => setCat(e.target.value as PartCategory | 'all')} className="h-9 w-auto min-w-44">
              <option value="all">Все категории</option>
              {PART_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
            {lowIds.length > 0 && (
              <Button variant="dark" icon={<Truck className="size-4" />} onClick={() => openModal({ type: 'purchase', itemIds: lowIds })}>
                Заказать дефицит ({lowIds.length})
              </Button>
            )}
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={<Boxes className="size-5" />} title="Позиции не найдены" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1160px] text-sm">
              <thead className="bg-surface-2">
                <tr>
                  <Th className="pl-5">Позиция</Th>
                  <Th>Ячейка</Th>
                  <Th className="text-right">На складе</Th>
                  <Th className="text-right">Резерв</Th>
                  <Th className="text-right">Доступно</Th>
                  <Th className="text-right">Мин.</Th>
                  <Th className="text-right">Закупка</Th>
                  <Th className="text-right">Продажа</Th>
                  <Th className="text-right">Наценка</Th>
                  <Th>Статус</Th>
                  <Th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((x) => {
                  const r = reserved.get(x.id) ?? 0
                  const free = x.qty - r
                  const s = stockState(x, r)
                  return (
                    <tr key={x.id} className="group hover:bg-surface-2">
                      <td className="py-2.5 pl-5">
                        <div className="font-medium text-ink">{x.name}</div>
                        <div className="text-xs text-muted">
                          <span className="font-mono">{x.sku}</span> · {x.brand} · {x.category}
                          {x.supplierId && <> · {suppliers.find((p) => p.id === x.supplierId)?.name}</>}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-ink-2">{x.location}</td>
                      <td className="num px-4 py-2.5 text-right text-ink">{fmtNum(x.qty)} <span className="text-xs text-muted">{x.unit}</span></td>
                      <td className="num px-4 py-2.5 text-right text-ink-2">{r || '—'}</td>
                      <td className={cn('num px-4 py-2.5 text-right font-semibold', free <= 0 ? 'text-rose-600' : free <= x.minQty ? 'text-amber-600' : 'text-ink')}>{free}</td>
                      <td className="num px-4 py-2.5 text-right text-muted">{x.minQty}</td>
                      <td className="num px-4 py-2.5 text-right whitespace-nowrap text-ink-2">{fmtMoney(x.cost)}</td>
                      <td className="num px-4 py-2.5 text-right font-medium whitespace-nowrap text-ink">{fmtMoney(x.price)}</td>
                      <td className="num px-4 py-2.5 text-right text-ink-2">{markup(x)}%</td>
                      <td className="px-4 py-2.5"><Badge tone={STOCK_STATE[s].tone} dot>{STOCK_STATE[s].label}</Badge></td>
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
                              <MenuItem icon={<PackagePlus />} onClick={() => (close(), openModal({ type: 'stockAdjust', id: x.id, mode: 'in' }))}>Приход</MenuItem>
                              <MenuItem icon={<PackageMinus />} onClick={() => (close(), openModal({ type: 'stockAdjust', id: x.id, mode: 'out' }))}>Списание</MenuItem>
                              <MenuItem icon={<Truck />} onClick={() => (close(), openModal({ type: 'purchase', itemIds: [x.id] }))}>Заказать</MenuItem>
                              <MenuItem icon={<Pencil />} onClick={() => (close(), openModal({ type: 'stockItem', id: x.id }))}>Редактировать</MenuItem>
                            </>
                          )}
                        </Menu>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}

function PurchasesTab() {
  const purchaseOrders = useData((s) => s.purchaseOrders)
  const suppliers = useData((s) => s.suppliers)
  const stock = useData((s) => s.stock)
  const workOrders = useData((s) => s.workOrders)
  const setPurchaseStatus = useData((s) => s.setPurchaseStatus)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const rows = [...purchaseOrders].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const open = purchaseOrders.filter((p) => p.status === 'ordered')
  return (
    <div className="space-y-4">
      <div className="grid animate-rise grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Ожидаем поставок', String(open.length)],
          ['На сумму', fmtMoney(open.reduce((s, p) => s + poTotal(p), 0))],
          ['Черновиков', String(purchaseOrders.filter((p) => p.status === 'draft').length)],
          ['Поставщиков', String(suppliers.length)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1.5 font-display text-xl font-semibold text-ink">{v}</div>
          </div>
        ))}
      </div>
      <Card
        className="animate-rise overflow-hidden"
        title="Заказы поставщикам"
        description="Оприходование увеличивает остатки и уведомляет связанный заказ-наряд"
        actions={<Button size="sm" variant="primary" icon={<Truck className="size-3.5" />} onClick={() => openModal({ type: 'purchase' })}>Новый заказ</Button>}
      >
        {rows.length === 0 ? (
          <EmptyState icon={<Truck className="size-5" />} title="Заказов пока нет" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="border-y border-line bg-surface-2">
                <tr>
                  <Th className="pl-5">Заказ</Th>
                  <Th>Поставщик</Th>
                  <Th>Позиции</Th>
                  <Th className="text-right">Сумма</Th>
                  <Th>Поставка</Th>
                  <Th>Статус</Th>
                  <Th className="pr-5 text-right">Действия</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((p) => {
                  const wo = workOrders.find((w) => w.id === p.workOrderId)
                  const names = p.lines.map((l) => stock.find((x) => x.id === l.stockItemId)?.name ?? '—')
                  const overdue = p.status === 'ordered' && p.expectedAt < new Date().toISOString().slice(0, 10)
                  return (
                    <tr key={p.id} className="hover:bg-surface-2">
                      <td className="py-3 pl-5">
                        <div className="font-mono text-[13px] font-medium text-ink">{p.number}</div>
                        <div className="text-xs text-muted">{fmtDateTime(p.createdAt)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-ink">{suppliers.find((x) => x.id === p.supplierId)?.name}</div>
                        {wo && <Link to={`/work-orders/${wo.id}`} className="text-xs text-accent-ink hover:underline">под {wo.number}</Link>}
                      </td>
                      <td className="max-w-[280px] px-4 py-3">
                        <div className="truncate text-ink-2">{names.slice(0, 2).join(', ')}</div>
                        {names.length > 2 && <div className="text-xs text-muted">и ещё {names.length - 2}</div>}
                      </td>
                      <td className="num px-4 py-3 text-right font-medium whitespace-nowrap text-ink">{fmtMoney(poTotal(p))}</td>
                      <td className={cn('px-4 py-3 whitespace-nowrap', overdue ? 'text-rose-600' : 'text-ink-2')}>
                        {p.status === 'received' && p.receivedAt ? `получено ${fmtDate(p.receivedAt.slice(0, 10))}` : `${overdue ? 'просрочено · ' : ''}${fmtRelDay(p.expectedAt)}`}
                      </td>
                      <td className="px-4 py-3"><Badge tone={PURCHASE_STATUS[p.status].tone} dot>{PURCHASE_STATUS[p.status].label}</Badge></td>
                      <td className="py-3 pr-5">
                        <div className="flex justify-end gap-1">
                          {p.status === 'draft' && (
                            <Button size="xs" icon={<Send className="size-3.5" />} onClick={() => (setPurchaseStatus(p.id, 'ordered'), toast('Заказ отправлен поставщику (демо)', p.number))}>
                              Отправить
                            </Button>
                          )}
                          {p.status === 'ordered' && (
                            <Button size="xs" variant="primary" icon={<PackageCheck className="size-3.5" />} onClick={() => (setPurchaseStatus(p.id, 'received'), toast('Оприходовано', `${p.number} · ${nWord(p.lines.length, 'позиция', 'позиции', 'позиций')}`))}>
                              Оприходовать
                            </Button>
                          )}
                          {(p.status === 'draft' || p.status === 'ordered') && (
                            <button onClick={() => (setPurchaseStatus(p.id, 'cancelled'), toast('Заказ отменён', p.number, 'info'))} className="rounded-md p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-600" aria-label="Отменить">
                              <X className="size-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

function MovesTab() {
  const moves = useData((s) => s.stockMoves)
  const stock = useData((s) => s.stock)
  const workOrders = useData((s) => s.workOrders)
  const [kind, setKind] = useState<StockMoveKind | 'all'>('all')
  const [limit, setLimit] = useState(50)
  const KIND: Record<StockMoveKind, { label: string; tone: 'green' | 'gray' | 'amber' }> = {
    receipt: { label: 'Приход', tone: 'green' },
    writeoff: { label: 'Списание в ЗН', tone: 'gray' },
    adjust: { label: 'Корректировка', tone: 'amber' },
  }
  const rows = [...moves].filter((m) => kind === 'all' || m.kind === kind).sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Card className="animate-rise overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <Segmented<StockMoveKind | 'all'>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: 'Все' },
            { value: 'receipt', label: 'Приход' },
            { value: 'writeoff', label: 'Списание' },
            { value: 'adjust', label: 'Корректировки' },
          ]}
        />
        <span className="ml-auto text-[13px] text-muted">{nWord(rows.length, 'операция', 'операции', 'операций')}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <tbody className="divide-y divide-line">
            {rows.slice(0, limit).map((m) => {
              const it = stock.find((x) => x.id === m.stockItemId)
              const wo = m.workOrderId ? workOrders.find((w) => w.id === m.workOrderId) : undefined
              return (
                <tr key={m.id} className="hover:bg-surface-2">
                  <td className="py-2.5 pl-5 whitespace-nowrap text-ink-2">{fmtDateTime(m.at)}</td>
                  <td className="px-4 py-2.5">
                    <div className="text-ink">{it?.name ?? '—'}</div>
                    <div className="font-mono text-xs text-muted">{it?.sku}</div>
                  </td>
                  <td className="px-4 py-2.5"><Badge tone={KIND[m.kind].tone}>{KIND[m.kind].label}</Badge></td>
                  <td className="px-4 py-2.5 text-[13px] text-muted">
                    {wo ? <Link to={`/work-orders/${wo.id}`} className="text-accent-ink hover:underline">{m.note}</Link> : m.note}
                  </td>
                  <td className={cn('num py-2.5 pr-5 text-right font-semibold whitespace-nowrap', m.qty > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink')}>
                    {m.qty > 0 ? '+' : '−'}{fmtNum(Math.abs(m.qty))} {it?.unit}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="border-t border-line p-3 text-center">
          <Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + 50)}>Показать ещё</Button>
        </div>
      )}
    </Card>
  )
}
