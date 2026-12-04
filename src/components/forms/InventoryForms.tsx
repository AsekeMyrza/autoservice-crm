import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Boxes, PackagePlus, Plus, Trash2, Truck } from 'lucide-react'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { Modal } from '../ui/overlays'
import { Combobox } from '../ui/Combobox'
import { Badge, Button, Field, Input, Segmented, Select, Toggle } from '../ui/primitives'
import { addDaysISO, fmtMoney, fmtRelDay, todayISO } from '../../lib/utils'
import { PART_CATEGORIES, markup, reservedMap, suggestedQty } from '../../lib/inventory'
import type { PartCategory, PurchaseLine, StockItem } from '../../types'

// ─────────── Позиция склада ───────────
export function StockItemForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const existing = useData((s) => s.stock.find((x) => x.id === id))
  const suppliers = useData((s) => s.suppliers)
  const addStockItem = useData((s) => s.addStockItem)
  const updateStockItem = useData((s) => s.updateStockItem)
  const toast = useUI((s) => s.toast)
  const [f, setF] = useState<Omit<StockItem, 'id'>>(
    existing ?? { sku: '', name: '', brand: '', category: 'Расходники', unit: 'шт', qty: 0, minQty: 2, cost: 0, price: 0, location: 'A-01-1', supplierId: suppliers[0]?.id },
  )
  const [error, setError] = useState('')
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))

  const submit = () => {
    if (!f.name.trim() || !f.sku.trim()) return setError('Укажите артикул и наименование')
    if (id) updateStockItem(id, f)
    else addStockItem(f)
    toast(id ? 'Позиция обновлена' : 'Позиция добавлена на склад', `${f.sku} · ${f.name}`)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={<Boxes className="size-4.5" />}
      title={id ? 'Позиция склада' : 'Новая позиция'}
      description="Артикул, цены и минимальный остаток"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button variant="primary" onClick={submit}>{id ? 'Сохранить' : 'Добавить'}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-6">
        <Field label="Артикул" required error={error} className="sm:col-span-2">
          <Input value={f.sku} onChange={(e) => set('sku', e.target.value)} className="font-mono" />
        </Field>
        <Field label="Наименование" required className="sm:col-span-4">
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="Бренд" className="sm:col-span-2">
          <Input value={f.brand} onChange={(e) => set('brand', e.target.value)} />
        </Field>
        <Field label="Категория" className="sm:col-span-2">
          <Select value={f.category} onChange={(e) => set('category', e.target.value as PartCategory)}>
            {PART_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Ед. изм." className="sm:col-span-1">
          <Select value={f.unit} onChange={(e) => set('unit', e.target.value as StockItem['unit'])}>
            {['шт', 'л', 'компл'].map((u) => <option key={u}>{u}</option>)}
          </Select>
        </Field>
        <Field label="Ячейка" className="sm:col-span-1">
          <Input value={f.location} onChange={(e) => set('location', e.target.value.toUpperCase())} className="font-mono" />
        </Field>
        <Field label="Закупка, ₸" className="sm:col-span-2">
          <Input type="number" value={f.cost} onChange={(e) => set('cost', Number(e.target.value))} className="num" />
        </Field>
        <Field label="Продажа, ₸" hint={f.cost ? `Наценка ${markup(f)}%` : undefined} className="sm:col-span-2">
          <Input type="number" value={f.price} onChange={(e) => set('price', Number(e.target.value))} className="num" />
        </Field>
        <Field label="Мин. остаток" className="sm:col-span-2">
          <Input type="number" value={f.minQty} onChange={(e) => set('minQty', Number(e.target.value))} className="num" />
        </Field>
        {!id && (
          <Field label="Начальный остаток" className="sm:col-span-2">
            <Input type="number" value={f.qty} onChange={(e) => set('qty', Number(e.target.value))} className="num" />
          </Field>
        )}
        <Field label="Поставщик" className={id ? 'sm:col-span-6' : 'sm:col-span-4'}>
          <Select value={f.supplierId ?? ''} onChange={(e) => set('supplierId', e.target.value || undefined)}>
            <option value="">—</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.deliveryDays} дн.</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}

// ─────────── Приход / списание вручную ───────────
export function StockAdjustForm({ id, mode, onClose }: { id: string; mode: 'in' | 'out'; onClose: () => void }) {
  const item = useData((s) => s.stock.find((x) => x.id === id))
  const adjustStock = useData((s) => s.adjustStock)
  const toast = useUI((s) => s.toast)
  const [m, setM] = useState(mode)
  const [qty, setQty] = useState(1)
  const reasons = m === 'in' ? ['Поступление без заказа', 'Инвентаризация: излишек', 'Возврат от клиента'] : ['Инвентаризация: недостача', 'Брак', 'Возврат поставщику', 'На нужды сервиса']
  const [reason, setReason] = useState(reasons[0])
  if (!item) return null
  const tooMuch = m === 'out' && qty > item.qty
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      icon={<PackagePlus className="size-4.5" />}
      title={m === 'in' ? 'Приход на склад' : 'Списание со склада'}
      description={`${item.sku} · ${item.name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button
            variant="primary"
            disabled={qty <= 0 || tooMuch}
            onClick={() => {
              adjustStock(id, m === 'in' ? qty : -qty, m === 'in' ? 'receipt' : 'adjust', reason)
              toast(m === 'in' ? 'Приход проведён' : 'Списание проведено', `${item.name}: ${m === 'in' ? '+' : '−'}${qty} ${item.unit}`)
              onClose()
            }}
          >
            Провести
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          value={m}
          onChange={(v) => {
            setM(v)
            setReason((v === 'in' ? ['Поступление без заказа'] : ['Инвентаризация: недостача'])[0])
          }}
          options={[
            { value: 'in', label: 'Приход' },
            { value: 'out', label: 'Списание' },
          ]}
        />
        <div className="rounded-xl bg-surface-2 p-3 text-sm">
          На складе: <b className="num">{item.qty} {item.unit}</b> · ячейка <span className="font-mono">{item.location}</span>
        </div>
        <Field label={`Количество, ${item.unit}`} error={tooMuch ? 'Больше, чем на складе' : undefined}>
          <Input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="num" />
        </Field>
        <Field label="Основание">
          <Select value={reason} onChange={(e) => setReason(e.target.value)}>
            {reasons.map((r) => <option key={r}>{r}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}

// ─────────── Заказ поставщику ───────────
export function PurchaseOrderForm({ workOrderId, itemIds, onClose }: { workOrderId?: string; itemIds?: string[]; onClose: () => void }) {
  const stock = useData((s) => s.stock)
  const suppliers = useData((s) => s.suppliers)
  const workOrders = useData((s) => s.workOrders)
  const createPurchaseOrder = useData((s) => s.createPurchaseOrder)
  const setWorkOrderStatus = useData((s) => s.setWorkOrderStatus)
  const updateWorkOrder = useData((s) => s.updateWorkOrder)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const wo = workOrders.find((x) => x.id === workOrderId)
  const reserved = useMemo(() => reservedMap(workOrders), [workOrders])
  const itemById = useMemo(() => new Map(stock.map((x) => [x.id, x])), [stock])

  const initialLines = useMemo<PurchaseLine[]>(() => {
    if (wo) {
      // нехватка по этому заказ-наряду с учётом резервов других заказов
      const need = new Map<string, number>()
      wo.parts.filter((p) => p.stockItemId && p.status !== 'declined').forEach((p) => need.set(p.stockItemId!, (need.get(p.stockItemId!) ?? 0) + p.qty))
      return [...need.entries()]
        .map(([sid, q]) => {
          const it = itemById.get(sid)!
          const free = it.qty - (reserved.get(sid) ?? 0) + q
          return { stockItemId: sid, qty: Math.max(0, q - Math.max(0, free)), cost: it.cost }
        })
        .filter((l) => l.qty > 0)
    }
    const ids = itemIds?.length ? itemIds : stock.filter((x) => x.qty - (reserved.get(x.id) ?? 0) <= x.minQty).map((x) => x.id)
    return ids.map((sid) => {
      const it = itemById.get(sid)!
      return { stockItemId: sid, qty: suggestedQty(it, reserved.get(sid) ?? 0), cost: it.cost }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [lines, setLines] = useState<PurchaseLine[]>(initialLines)
  const firstSupplier = (lines[0] && itemById.get(lines[0].stockItemId)?.supplierId) || suppliers[0]?.id
  const [supplierId, setSupplierId] = useState(firstSupplier)
  const supplier = suppliers.find((s) => s.id === supplierId)
  const [expectedAt, setExpectedAt] = useState(addDaysISO(todayISO(), supplier?.deliveryDays ?? 2))
  const [moveWo, setMoveWo] = useState(!!wo && wo.status !== 'waiting_parts')
  const [pick, setPick] = useState('')
  const total = lines.reduce((s, l) => s + l.qty * l.cost, 0)

  const options = useMemo(
    () =>
      stock
        .filter((x) => !lines.some((l) => l.stockItemId === x.id))
        .map((x) => ({ value: x.id, label: x.name, sub: `${x.sku} · ${x.brand} · на складе ${x.qty} ${x.unit}`, keywords: [x.sku, x.brand] })),
    [stock, lines],
  )

  const submit = (status: 'draft' | 'ordered') => {
    const clean = lines.filter((l) => l.qty > 0)
    if (!clean.length || !supplierId) return
    const po = createPurchaseOrder({ supplierId, status, expectedAt, lines: clean, workOrderId, note: wo ? `Под заказ-наряд ${wo.number}` : undefined })
    if (wo && moveWo && status === 'ordered') {
      setWorkOrderStatus(wo.id, 'waiting_parts')
      updateWorkOrder(wo.id, { plannedAt: addDaysISO(expectedAt, 1) })
    }
    toast(status === 'ordered' ? 'Заказ отправлен поставщику (демо)' : 'Черновик заказа сохранён', `${po.number} · ${supplier?.name} · ${fmtMoney(total)}`)
    onClose()
    if (!wo) navigate('/inventory?tab=purchases')
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={<Truck className="size-4.5" />}
      title="Заказ поставщику"
      description={wo ? `Недостающие запчасти по ${wo.number}` : 'Пополнение склада'}
      footer={
        <>
          <span className="mr-auto text-sm text-muted">
            Сумма закупки: <b className="num text-ink">{fmtMoney(total)}</b>
          </span>
          <Button variant="ghost" onClick={() => submit('draft')} disabled={!lines.length}>Черновик</Button>
          <Button variant="primary" icon={<Truck className="size-4" />} onClick={() => submit('ordered')} disabled={!lines.length}>
            Отправить поставщику
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Поставщик">
            <Select
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value)
                const sp = suppliers.find((s) => s.id === e.target.value)
                if (sp) setExpectedAt(addDaysISO(todayISO(), sp.deliveryDays))
              }}
            >
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} · доставка {s.deliveryDays} дн.</option>)}
            </Select>
          </Field>
          <Field label="Ожидаемая поставка" hint={fmtRelDay(expectedAt)}>
            <Input type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
          </Field>
        </div>
        {supplier?.note && <p className="text-xs text-muted">{supplier.note} · {supplier.phone}</p>}

        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-[11.5px] tracking-wide whitespace-nowrap text-muted uppercase">
              <tr>
                <th className="h-9 pl-3 text-left font-medium">Позиция</th>
                <th className="w-20 px-2 text-right font-medium">Склад</th>
                <th className="w-20 px-2 text-center font-medium">Кол-во</th>
                <th className="w-28 px-2 text-right font-medium">Цена</th>
                <th className="w-28 px-2 text-right font-medium">Сумма</th>
                <th className="w-9" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {lines.map((l, i) => {
                const it = itemById.get(l.stockItemId)!
                return (
                  <tr key={l.stockItemId}>
                    <td className="py-2 pl-3">
                      <div className="text-ink">{it.name}</div>
                      <div className="font-mono text-xs text-muted">{it.sku} · {it.brand}</div>
                    </td>
                    <td className="num px-2 text-right text-ink-2">{it.qty}</td>
                    <td className="px-2">
                      <Input type="number" min={1} value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)))} className="num h-8 px-1 text-center" />
                    </td>
                    <td className="px-2">
                      <Input type="number" value={l.cost} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, cost: Number(e.target.value) } : x)))} className="num h-8 px-1 text-right" />
                    </td>
                    <td className="num px-2 text-right font-medium whitespace-nowrap text-ink">{fmtMoney(l.qty * l.cost)}</td>
                    <td className="pr-2">
                      <button onClick={() => setLines(lines.filter((_, j) => j !== i))} className="rounded p-1 text-muted hover:text-rose-600" aria-label="Убрать"><Trash2 className="size-4" /></button>
                    </td>
                  </tr>
                )
              })}
              {lines.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-sm text-muted">Добавьте позиции для заказа</td></tr>
              )}
            </tbody>
          </table>
          <div className="flex gap-2 border-t border-line bg-surface-2 p-2">
            <div className="flex-1">
              <Combobox options={options} value={pick} onChange={setPick} placeholder="Добавить позицию со склада…" />
            </div>
            <Button
              icon={<Plus className="size-4" />}
              disabled={!pick}
              onClick={() => {
                const it = itemById.get(pick)!
                setLines([...lines, { stockItemId: pick, qty: suggestedQty(it, reserved.get(pick) ?? 0), cost: it.cost }])
                setPick('')
              }}
            >
              Добавить
            </Button>
          </div>
        </div>

        {wo && wo.status !== 'waiting_parts' && (
          <div className="rounded-xl border border-line p-3">
            <Toggle checked={moveWo} onChange={setMoveWo} label="Перевести заказ-наряд в «Ждём запчасти»" description={`Плановая выдача сдвинется на ${fmtRelDay(addDaysISO(expectedAt, 1)).toLowerCase()}`} />
          </div>
        )}
        {wo && <Badge tone="blue">Заказ будет привязан к {wo.number}</Badge>}
      </div>
    </Modal>
  )
}
