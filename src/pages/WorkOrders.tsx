import { useMemo, useState, type DragEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ClipboardList, FilePlus2, GripVertical, Clock } from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useLookups, vehicleTitle, clientTitle } from '../store/selectors'
import { Avatar, Badge, Button, Card, DOT, EmptyState, PageHeader, Plate, SearchInput, Segmented, Select, Th } from '../components/ui/primitives'
import { cn, diffDays, fmtDate, fmtDateTime, fmtMoney, fmtMoneyShort, localDay, matches, orderTotals, todayISO } from '../lib/utils'
import { PAYMENT, WO_ACTIVE, WO_STATUS } from '../lib/meta'
import type { PaymentStatus, WorkOrder, WorkOrderStatus } from '../types'

type View = 'kanban' | 'table'
type Period = 'active' | '7' | '30' | 'all'

const ago = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 60) return `${Math.max(mins, 1)} мин назад`
  const h = Math.round(mins / 60)
  if (h < 24) return `${h} ч назад`
  const d = Math.round(h / 24)
  return `${d} дн. назад`
}

export default function WorkOrders() {
  const workOrders = useData((s) => s.workOrders)
  const employees = useData((s) => s.employees)
  const purchaseOrders = useData((s) => s.purchaseOrders)
  const setStatus = useData((s) => s.setWorkOrderStatus)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const L = useLookups()
  const [params] = useSearchParams()
  const initialStatus = params.get('status') as WorkOrderStatus | null

  const [view, setView] = useState<View>(initialStatus ? 'table' : 'kanban')
  const [q, setQ] = useState('')
  const [master, setMaster] = useState('all')
  const [payment, setPayment] = useState<PaymentStatus | 'all'>('all')
  const [status, setStatusFilter] = useState<WorkOrderStatus | 'all'>(initialStatus ?? 'all')
  const [period, setPeriod] = useState<Period>(initialStatus ? 'active' : '30')
  const [limit, setLimit] = useState(40)
  const [dragId, setDragId] = useState<string | null>(null)
  const [overCol, setOverCol] = useState<string | null>(null)

  const base = useMemo(
    () =>
      workOrders.filter((o) => {
        if (master !== 'all' && o.mechanicId !== master) return false
        if (payment !== 'all' && o.payment !== payment) return false
        if (q) {
          const c = L.client.get(o.clientId)
          const v = L.vehicle.get(o.vehicleId)
          if (!matches(q, o.number, o.number.replace(/\D/g, ''), c?.name, c?.company, c?.phone, v?.plate, v?.model, v?.make, v?.vin)) return false
        }
        return true
      }),
    [workOrders, master, payment, q, L],
  )

  const active = base.filter((o) => WO_ACTIVE.includes(o.status))
  const closedToday = base
    .filter((o) => o.status === 'closed' && o.closedAt && localDay(o.closedAt) >= todayISO())
    .sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''))
  const activeSum = active.reduce((s, o) => s + orderTotals(o).total, 0)

  const tableRows = useMemo(() => {
    return base
      .filter((o) => {
        if (status !== 'all' && o.status !== status) return false
        if (period === 'active') return WO_ACTIVE.includes(o.status)
        if (period === 'all') return true
        return diffDays(todayISO(), o.createdAt.slice(0, 10)) < Number(period)
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [base, status, period])

  const masters = employees.filter((e) => ['mechanic', 'diagnostician', 'electrician', 'bodyman'].includes(e.role))

  const drop = (e: DragEvent, st: WorkOrderStatus) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain') || dragId
    setDragId(null)
    setOverCol(null)
    const o = workOrders.find((x) => x.id === id)
    if (!o || o.status === st) return
    setStatus(o.id, st)
    toast(`${o.number}: ${WO_STATUS[st].label}`, vehicleTitle(L.vehicle.get(o.vehicleId)))
  }

  const columns: { st: WorkOrderStatus; items: WorkOrder[] }[] = [
    ...WO_ACTIVE.map((st) => ({ st, items: active.filter((o) => o.status === st).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) })),
    { st: 'closed' as WorkOrderStatus, items: closedToday },
  ]

  return (
    <div>
      <PageHeader
        title="Заказ-наряды"
        subtitle={`${active.length} в работе на ${fmtMoneyShort(activeSum)} · ${active.filter((o) => o.status === 'ready').length} готовы к выдаче · ${closedToday.length} закрыто сегодня`}
        actions={
          <>
            <Segmented<View>
              value={view}
              onChange={setView}
              options={[
                { value: 'kanban', label: 'Канбан' },
                { value: 'table', label: 'Таблица' },
              ]}
            />
            <Button variant="primary" icon={<FilePlus2 className="size-4" />} onClick={() => openModal({ type: 'workOrder' })}>
              Новый заказ-наряд
            </Button>
          </>
        }
      />

      <div className="mb-4 flex animate-rise flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="№ заказа, клиент, госномер, VIN…" className="sm:w-80" />
        <Select value={master} onChange={(e) => setMaster(e.target.value)} className="h-9 sm:w-48">
          <option value="all">Все исполнители</option>
          {masters.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
        <Select value={payment} onChange={(e) => setPayment(e.target.value as PaymentStatus | 'all')} className="h-9 sm:w-44">
          <option value="all">Любая оплата</option>
          {Object.entries(PAYMENT).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        {view === 'table' && (
          <>
            <Select value={status} onChange={(e) => setStatusFilter(e.target.value as WorkOrderStatus | 'all')} className="h-9 sm:w-48">
              <option value="all">Все статусы</option>
              {Object.entries(WO_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
            <Segmented<Period>
              size="sm"
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'active', label: 'Открытые' },
                { value: '7', label: '7 дн.' },
                { value: '30', label: '30 дн.' },
                { value: 'all', label: 'Все' },
              ]}
            />
          </>
        )}
      </div>

      {view === 'kanban' ? (
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className="flex min-w-max gap-3">
            {columns.map(({ st, items }, ci) => {
              const meta = WO_STATUS[st]
              const sum = items.reduce((s, o) => s + orderTotals(o).total, 0)
              return (
                <div
                  key={st}
                  style={{ animationDelay: `${ci * 40}ms` }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (overCol !== st) setOverCol(st)
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null)
                  }}
                  onDrop={(e) => drop(e, st)}
                  className={cn(
                    'flex w-[284px] animate-rise flex-col rounded-2xl border bg-surface-2/70 transition-colors',
                    overCol === st ? 'border-accent bg-accent/[.04] ring-3 ring-accent/10' : 'border-line',
                    st === 'closed' && 'bg-transparent',
                  )}
                >
                  <div className="flex items-center gap-2 px-3.5 pt-3 pb-2">
                    <span className={cn('size-2 rounded-full', DOT[meta.tone])} />
                    <span className="text-[13px] font-semibold text-ink">{st === 'closed' ? 'Выданы сегодня' : meta.label}</span>
                    <span className="num rounded-md bg-surface-3 px-1.5 text-[11px] font-medium text-muted">{items.length}</span>
                    <span className="num ml-auto text-[11.5px] text-muted">{fmtMoneyShort(sum)}</span>
                  </div>
                  <div className="flex max-h-[calc(100dvh-290px)] min-h-[120px] flex-col gap-2 overflow-y-auto px-2 pb-2">
                    {items.map((o) => (
                      <OrderCard key={o.id} o={o} L={L} expected={purchaseOrders.find((p) => p.workOrderId === o.id && p.status === 'ordered')?.expectedAt} dragging={dragId === o.id} onDragStart={() => setDragId(o.id)} onDragEnd={() => (setDragId(null), setOverCol(null))} onOpen={() => navigate(`/work-orders/${o.id}`)} />
                    ))}
                    {items.length === 0 && (
                      <div className="hatch flex flex-1 items-center justify-center rounded-xl border border-dashed border-line py-8 text-center text-xs text-muted">
                        Перетащите сюда
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <Card className="animate-rise overflow-hidden">
          {tableRows.length === 0 ? (
            <EmptyState icon={<ClipboardList className="size-5" />} title="Заказ-наряды не найдены" description="Измените фильтры или период" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-sm">
                <thead className="bg-surface-2">
                  <tr>
                    <Th className="pl-5">Номер</Th>
                    <Th>Клиент</Th>
                    <Th>Автомобиль</Th>
                    <Th>Исполнитель</Th>
                    <Th>Статус</Th>
                    <Th>Оплата</Th>
                    <Th className="pr-5 text-right">Сумма</Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {tableRows.slice(0, limit).map((o) => {
                    const v = L.vehicle.get(o.vehicleId)
                    const m = o.mechanicId ? L.employee.get(o.mechanicId) : undefined
                    return (
                      <tr key={o.id} onClick={() => navigate(`/work-orders/${o.id}`)} className="cursor-pointer hover:bg-surface-2">
                        <td className="py-3 pr-3 pl-5">
                          <div className="font-mono text-[13px] font-medium text-ink">{o.number}</div>
                          <div className="text-xs text-muted">{fmtDateTime(o.createdAt)}</div>
                        </td>
                        <td className="px-4 py-3 text-ink">{clientTitle(L.client.get(o.clientId))}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-ink">{vehicleTitle(v)}</span>
                            {v && <Plate value={v.plate} size="sm" />}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-ink-2">{m?.name ?? '—'}</td>
                        <td className="px-4 py-3"><Badge tone={WO_STATUS[o.status].tone} dot>{WO_STATUS[o.status].label}</Badge></td>
                        <td className="px-4 py-3"><Badge tone={PAYMENT[o.payment].tone}>{PAYMENT[o.payment].label}</Badge></td>
                        <td className="num py-3 pr-5 pl-4 text-right font-medium whitespace-nowrap text-ink">{fmtMoney(orderTotals(o).total)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-line bg-surface-2 px-5 py-3 text-[13px] text-muted">
            <span>
              Показано {Math.min(limit, tableRows.length)} из {tableRows.length} · на сумму{' '}
              <b className="num font-semibold text-ink">{fmtMoneyShort(tableRows.reduce((s, o) => s + orderTotals(o).total, 0))}</b>
            </span>
            {tableRows.length > limit && (
              <Button size="sm" onClick={() => setLimit((l) => l + 40)}>
                Показать ещё
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}

function OrderCard({
  o,
  L,
  expected,
  dragging,
  onDragStart,
  onDragEnd,
  onOpen,
}: {
  o: WorkOrder
  L: ReturnType<typeof useLookups>
  expected?: string
  dragging: boolean
  onDragStart: () => void
  onDragEnd: () => void
  onOpen: () => void
}) {
  const v = L.vehicle.get(o.vehicleId)
  const c = L.client.get(o.clientId)
  const m = o.mechanicId ? L.employee.get(o.mechanicId) : undefined
  const t = orderTotals(o)
  const overdue = o.plannedAt && o.status !== 'closed' && o.plannedAt < todayISO()
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', o.id)
        e.dataTransfer.effectAllowed = 'move'
        onDragStart()
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={cn(
        'group cursor-grab rounded-xl border border-line bg-surface p-3 shadow-[0_1px_2px_rgba(0,0,0,.05)] transition-[box-shadow,border,opacity] hover:border-line-strong hover:shadow-[0_8px_20px_-10px_rgba(0,0,0,.25)] active:cursor-grabbing',
        dragging && 'opacity-40',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-[12px] font-semibold text-ink">{o.number}</span>
        <span className="flex items-center gap-1 text-[11px] text-muted">
          <Clock className="size-3" /> {ago(o.createdAt)}
        </span>
        <GripVertical className="ml-auto size-3.5 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="truncate text-[13.5px] font-semibold text-ink">{vehicleTitle(v)}</span>
        {v && <Plate value={v.plate} size="sm" />}
      </div>
      <div className="mt-0.5 truncate text-xs text-muted">{clientTitle(c)}</div>
      <div className="mt-2 line-clamp-2 text-xs text-ink-2">{o.works.length ? o.works.map((w) => w.name).join(' · ') : o.complaint}</div>
      <div className="mt-3 flex items-center gap-2 border-t border-dashed border-line pt-2.5">
        {m ? <Avatar name={m.name} size={22} /> : <span className="size-[22px] rounded-full border border-dashed border-line-strong" />}
        {expected ? (
          <Badge tone="blue">Поставка {fmtDate(expected)}</Badge>
        ) : overdue ? (
          <Badge tone="red">Срок {fmtDate(o.plannedAt)}</Badge>
        ) : o.payment !== 'unpaid' ? (
          <Badge tone={PAYMENT[o.payment].tone}>{PAYMENT[o.payment].label}</Badge>
        ) : null}
        <span className="num ml-auto text-[13px] font-semibold text-ink">{fmtMoney(t.total)}</span>
      </div>
    </div>
  )
}
