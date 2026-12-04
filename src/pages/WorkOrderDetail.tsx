import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Car,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  FileText,
  History,
  Package,
  PackageCheck,
  Phone,
  Plus,
  Printer,
  Receipt,
  Send,
  Trash2,
  Truck,
  User,
  Wrench,
  X,
} from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useLookups, vehicleTitle, clientTitle } from '../store/selectors'
import { Badge, Button, Card, DOT, EmptyState, Input, Plate, Segmented, Select, Textarea } from '../components/ui/primitives'
import { Menu, MenuItem } from '../components/ui/overlays'
import { Combobox } from '../components/ui/Combobox'
import { InspectionPanel } from '../components/InspectionPanel'
import { cn, fmtDate, fmtDateTime, fmtKm, fmtMoney, fmtNum, fmtRelDay, nWord, orderTotals, todayISO } from '../lib/utils'
import { PAYMENT, ROLES, WO_FLOW, WO_STATUS } from '../lib/meta'
import { accrualFor, spend12m, tierFor } from '../lib/clients'
import { PURCHASE_STATUS, orderMargin, reservedMap } from '../lib/inventory'
import type { LineStatus, MessageChannel, PartLine, WorkLine, WorkOrderStatus } from '../types'

const NEXT: Partial<Record<WorkOrderStatus, { to: WorkOrderStatus; label: string }>> = {
  new: { to: 'diagnostics', label: 'Начать диагностику' },
  diagnostics: { to: 'approval', label: 'На согласование' },
  approval: { to: 'in_progress', label: 'Согласовано — в работу' },
  in_progress: { to: 'ready', label: 'Работы выполнены' },
  waiting_parts: { to: 'in_progress', label: 'Запчасти получены' },
  ready: { to: 'closed', label: 'Выдать и закрыть' },
}
type Section = 'estimate' | 'inspection' | 'docs'
const APPROVAL_STAGES: WorkOrderStatus[] = ['new', 'diagnostics', 'approval']

export default function WorkOrderDetail() {
  const { id = '' } = useParams()
  const o = useData((s) => s.workOrders.find((x) => x.id === id))
  const allOrders = useData((s) => s.workOrders)
  const employees = useData((s) => s.employees)
  const services = useData((s) => s.services)
  const settings = useData((s) => s.settings)
  const stock = useData((s) => s.stock)
  const suppliers = useData((s) => s.suppliers)
  const purchaseOrders = useData((s) => s.purchaseOrders)
  const bonusTxs = useData((s) => s.bonusTxs)
  const update = useData((s) => s.updateWorkOrder)
  const setStatus = useData((s) => s.setWorkOrderStatus)
  const addWorkLine = useData((s) => s.addWorkLine)
  const addPartLine = useData((s) => s.addPartLine)
  const removeLine = useData((s) => s.removeLine)
  const setLineStatus = useData((s) => s.setLineStatus)
  const sendEstimate = useData((s) => s.sendEstimate)
  const setPurchaseStatus = useData((s) => s.setPurchaseStatus)
  const registerPayment = useData((s) => s.registerPayment)
  const redeemBonus = useData((s) => s.redeemBonus)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const L = useLookups()

  const [section, setSection] = useState<Section>('estimate')
  const [svcPick, setSvcPick] = useState('')
  const [stockPick, setStockPick] = useState('')
  const [stockQty, setStockQty] = useState(1)
  const [manual, setManual] = useState(false)
  const [part, setPart] = useState({ name: '', article: '', brand: '', qty: 1, price: 0 })
  const [payOpen, setPayOpen] = useState(false)
  const [payAmount, setPayAmount] = useState(0)
  const [payMethod, setPayMethod] = useState('Kaspi QR')

  const reserved = useMemo(() => reservedMap(allOrders), [allOrders])
  const itemById = useMemo(() => new Map(stock.map((x) => [x.id, x])), [stock])
  const serviceOptions = useMemo(
    () => services.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name, sub: `${s.code} · ${s.category} · ${s.normHours} н/ч`, right: <span className="num text-xs text-muted">{fmtMoney(s.price)}</span> })),
    [services],
  )
  const stockOptions = useMemo(
    () =>
      stock.map((x) => {
        const free = x.qty - (reserved.get(x.id) ?? 0)
        return {
          value: x.id,
          label: x.name,
          sub: `${x.sku} · ${x.brand} · свободно ${Math.max(0, free)} ${x.unit} · ${x.location}`,
          keywords: [x.sku, x.brand],
          right: <span className={cn('num text-xs', free > 0 ? 'text-muted' : 'text-rose-600')}>{fmtMoney(x.price)}</span>,
        }
      }),
    [stock, reserved],
  )

  if (!o)
    return <EmptyState icon={<ClipboardList className="size-5" />} title="Заказ-наряд не найден" action={<Button onClick={() => navigate('/work-orders')}>К списку</Button>} />

  const c = L.client.get(o.clientId)
  const v = L.vehicle.get(o.vehicleId)
  const t = orderTotals(o)
  const debt = Math.max(0, t.total - o.paid)
  const st = WO_STATUS[o.status]
  const next = NEXT[o.status]
  const locked = o.status === 'closed' || o.status === 'cancelled'
  const approvalStage = APPROVAL_STAGES.includes(o.status)
  const mechanics = employees.filter((e) => ['mechanic', 'diagnostician', 'electrician', 'bodyman'].includes(e.role))
  const stepIdx = WO_FLOW.indexOf(o.status)
  const myPOs = purchaseOrders.filter((p) => p.workOrderId === o.id)
  const margin = orderMargin(o)
  const declined = [...o.works, ...o.parts].filter((l) => l.status === 'declined')
  const declinedSum = declined.reduce((s, l) => s + l.qty * l.price, 0)
  const pending = [...o.works, ...o.parts].filter((l) => !l.status).length

  // Лояльность
  const loyal = settings.loyalty.enabled && c?.type === 'individual'
  const tierNow = loyal ? tierFor(spend12m(allOrders.filter((x) => x.id !== o.id), o.clientId), settings.loyalty.tiers).tier : undefined
  const accrued = bonusTxs.find((x) => x.workOrderId === o.id && x.kind === 'accrual')
  const willAccrue = tierNow ? accrualFor(o, tierNow.accrual) : 0
  const paidByBonus = -bonusTxs.filter((x) => x.workOrderId === o.id && x.kind === 'redeem').reduce((s, x) => s + x.amount, 0)
  const bonusLimit = loyal && c ? Math.max(0, Math.min(c.bonus, Math.floor((t.total * settings.loyalty.maxRedeemPercent) / 100) - paidByBonus, debt)) : 0

  // Наличие запчастей по строкам
  const availability = (p: PartLine): { label: string; tone: 'green' | 'amber' | 'red' | 'blue' | 'gray'; short: boolean } => {
    if (!p.stockItemId) return { label: 'Не со склада', tone: 'gray', short: false }
    if (o.writtenOff) return { label: 'Списано', tone: 'gray', short: false }
    const it = itemById.get(p.stockItemId)
    if (!it) return { label: '—', tone: 'gray', short: false }
    const otherReserved = (reserved.get(it.id) ?? 0) - (p.status === 'declined' ? 0 : p.qty)
    const free = it.qty - otherReserved
    if (free >= p.qty) return { label: `В наличии · ${it.location}`, tone: 'green', short: false }
    const po = myPOs.find((x) => x.status === 'ordered' && x.lines.some((l) => l.stockItemId === it.id))
    if (po) return { label: `Заказано · ${fmtDate(po.expectedAt)}`, tone: 'blue', short: false }
    return free > 0 ? { label: `Не хватает ${p.qty - free}`, tone: 'amber', short: true } : { label: 'Нет на складе', tone: 'red', short: true }
  }
  const shortages = o.parts.filter((p) => p.status !== 'declined' && availability(p).short)

  const changeStatus = (to: WorkOrderStatus) => {
    if (to === 'closed' && debt > 0) {
      toast('Есть задолженность', `Перед закрытием примите оплату ${fmtMoney(debt)}`, 'error')
      setPayAmount(debt)
      setPayMethod('Kaspi QR')
      setPayOpen(true)
      return
    }
    if (to === 'in_progress' && pending > 0 && o.status === 'approval') {
      // всё, что не отклонено явно, считается согласованным
      update(
        o.id,
        {
          works: o.works.map((l) => (l.status ? l : { ...l, status: 'approved' as const })),
          parts: o.parts.map((l) => (l.status ? l : { ...l, status: 'approved' as const })),
        },
        `Смета согласована клиентом${declined.length ? `, отказ: ${declined.length} поз.` : ''}`,
      )
    }
    setStatus(o.id, to)
    toast(`Статус: ${WO_STATUS[to].label}`, o.number)
  }

  const openDoc = (doc: string) => window.open(`/print/work-order/${o.id}?doc=${doc}`, '_blank')

  const decision = (kind: 'works' | 'parts', l: WorkLine | PartLine) =>
    locked ? (
      l.status === 'declined' ? <Badge tone="red">Отказ</Badge> : null
    ) : (
      <div className="flex items-center justify-center gap-0.5">
        {(['approved', 'declined'] as LineStatus[]).map((s) => (
          <button
            key={s}
            title={s === 'approved' ? 'Клиент согласовал' : 'Клиент отказался'}
            onClick={() => setLineStatus(o.id, kind, l.id, l.status === s ? undefined : s)}
            className={cn(
              'flex size-6.5 items-center justify-center rounded-md transition-colors',
              l.status === s
                ? s === 'approved'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-rose-500 text-white'
                : 'text-muted hover:bg-surface-3 hover:text-ink',
            )}
          >
            {s === 'approved' ? <Check className="size-3.5" strokeWidth={3} /> : <X className="size-3.5" strokeWidth={3} />}
          </button>
        ))}
      </div>
    )

  return (
    <div>
      <Link to="/work-orders" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Заказ-наряды
      </Link>

      <div className="mb-5 flex animate-rise flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{o.number}</h1>
            <Badge tone={st.tone} dot>{st.label}</Badge>
            <Badge tone={PAYMENT[o.payment].tone}>{PAYMENT[o.payment].label}</Badge>
            {o.inspection?.signedAt && <Badge tone="gray"><ClipboardCheck className="size-3" /> Акт подписан</Badge>}
            {o.estimateSentAt && !locked && <Badge tone="violet"><Send className="size-3" /> Смета у клиента</Badge>}
          </div>
          <p className="mt-1.5 text-[13px] text-muted">
            Создан {fmtDateTime(o.createdAt)} · приёмщик {o.receiverId ? L.employee.get(o.receiverId)?.name : '—'}
            {o.closedAt && ` · закрыт ${fmtDateTime(o.closedAt)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <Menu
            trigger={({ toggle }) => (
              <Button icon={<Printer className="size-4" />} onClick={toggle}>
                Документы <ChevronDown className="size-3.5 opacity-60" />
              </Button>
            )}
          >
            {(close) => (
              <>
                <MenuItem icon={<FileText />} onClick={() => (close(), openDoc('order'))}>Заказ-наряд и акт осмотра</MenuItem>
                <MenuItem icon={<ClipboardCheck />} onClick={() => (close(), openDoc('act'))}>Акт выполненных работ</MenuItem>
                <MenuItem icon={<Receipt />} onClick={() => (close(), openDoc('invoice'))}>Счёт на оплату</MenuItem>
              </>
            )}
          </Menu>
          {!locked && (
            <Menu
              trigger={({ toggle }) => (
                <Button onClick={toggle}>
                  Статус <ChevronDown className="size-3.5 opacity-60" />
                </Button>
              )}
            >
              {(close) => (
                <>
                  {(Object.keys(WO_STATUS) as WorkOrderStatus[])
                    .filter((s) => s !== o.status)
                    .map((s) => (
                      <MenuItem key={s} danger={s === 'cancelled'} onClick={() => (close(), changeStatus(s))} icon={<span className={cn('block size-2 rounded-full', DOT[WO_STATUS[s].tone])} />}>
                        {WO_STATUS[s].label}
                      </MenuItem>
                    ))}
                </>
              )}
            </Menu>
          )}
          {next && (
            <Button variant="primary" icon={o.status === 'ready' ? <Check className="size-4" /> : <ArrowRight className="size-4" />} onClick={() => changeStatus(next.to)}>
              {next.label}
            </Button>
          )}
        </div>
      </div>

      {o.status !== 'cancelled' && (
        <div className="mb-5 animate-rise overflow-x-auto rounded-2xl border border-line bg-surface p-1.5" style={{ animationDelay: '60ms' }}>
          <ol className="flex min-w-[720px]">
            {WO_FLOW.map((s, i) => {
              const skipped = s === 'waiting_parts' && !o.history.some((h) => h.text.includes('Ждём запчасти') || h.text.includes('Заказаны запчасти')) && o.status !== 'waiting_parts'
              const done = (i < stepIdx || o.status === 'closed') && !skipped
              const current = s === o.status
              return (
                <li key={s} className="flex flex-1 items-center">
                  <div className={cn('flex flex-1 items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-medium', current && 'bg-ink text-canvas', done && !current && 'text-ink', !done && !current && 'text-muted')}>
                    <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold', current ? 'bg-accent text-white' : done ? 'bg-ink/90 text-canvas' : 'border border-line-strong')}>
                      {done && !current ? <Check className="size-3" strokeWidth={3} /> : i + 1}
                    </span>
                    <span className="truncate">{WO_STATUS[s].label}</span>
                  </div>
                  {i < WO_FLOW.length - 1 && <span className="mx-0.5 h-px w-3 shrink-0 bg-line-strong" />}
                </li>
              )
            })}
          </ol>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Link to={`/clients/${o.clientId}`} className="block rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted uppercase"><User className="size-3.5" /> Клиент</div>
              <div className="font-semibold text-ink">{clientTitle(c)}</div>
              <div className="mt-1 flex items-center gap-3 text-[13px] text-muted">
                <span className="num inline-flex items-center gap-1"><Phone className="size-3.5" /> {c?.phone}</span>
                {c?.discount ? <Badge tone="orange">Скидка {c.discount}%</Badge> : null}
              </div>
            </Link>
            <Link to={`/vehicles/${o.vehicleId}`} className="block rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted uppercase"><Car className="size-3.5" /> Автомобиль</div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold text-ink">{vehicleTitle(v)}</span>
                {v && <Plate value={v.plate} size="sm" />}
              </div>
              <div className="mt-1 truncate font-mono text-xs text-muted">VIN {v?.vin || '—'} · {fmtKm(o.mileage)}</div>
            </Link>
          </div>

          <Segmented<Section>
            value={section}
            onChange={setSection}
            options={[
              { value: 'estimate', label: 'Смета и работы', count: o.works.length + o.parts.length },
              { value: 'inspection', label: 'Приёмка авто', count: o.inspection?.damages.length },
              { value: 'docs', label: 'Документы' },
            ]}
          />

          {section === 'estimate' && (
            <>
              {approvalStage && (
                <div className="flex animate-rise flex-col gap-3 rounded-2xl border border-violet-500/30 bg-violet-500/[.05] p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink">Согласование с клиентом</div>
                    <div className="mt-0.5 text-[13px] text-ink-2">
                      Отметьте ✓ или ✗ по каждой строке. Отклонённые работы не войдут в счёт и сохранятся как рекомендации для автомобиля.
                      {o.estimateSentAt && <> Смета отправлена {fmtDateTime(o.estimateSentAt)}.</>}
                    </div>
                  </div>
                  <Menu
                    trigger={({ toggle }) => (
                      <Button variant="dark" icon={<Send className="size-4" />} onClick={toggle} disabled={!o.works.length && !o.parts.length}>
                        {o.estimateSentAt ? 'Отправить ещё раз' : 'Отправить смету'}
                      </Button>
                    )}
                  >
                    {(close) =>
                      (['whatsapp', 'sms', 'email'] as MessageChannel[]).map((ch) => (
                        <MenuItem
                          key={ch}
                          onClick={() => {
                            close()
                            sendEstimate(o.id, ch)
                            toast('Смета отправлена клиенту (демо)', `${fmtMoney(t.total)} · ${ch === 'whatsapp' ? 'WhatsApp' : ch === 'sms' ? 'SMS' : 'Email'}`)
                          }}
                        >
                          {ch === 'whatsapp' ? 'WhatsApp' : ch === 'sms' ? 'SMS' : 'Email'}
                        </MenuItem>
                      ))
                    }
                  </Menu>
                </div>
              )}

              <Card title="Обращение и рекомендации" bodyClassName="px-5 pb-5 grid gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[13px] font-medium text-ink-2">Со слов клиента</div>
                  <Textarea defaultValue={o.complaint} disabled={locked} onBlur={(e) => e.target.value !== o.complaint && update(o.id, { complaint: e.target.value })} className="min-h-24" />
                </div>
                <div>
                  <div className="mb-1.5 text-[13px] font-medium text-ink-2">Рекомендации мастера</div>
                  <Textarea
                    defaultValue={o.recommendations ?? ''}
                    placeholder="Что рекомендовано клиенту на будущее"
                    onBlur={(e) => e.target.value !== (o.recommendations ?? '') && (update(o.id, { recommendations: e.target.value }), toast('Рекомендации сохранены', undefined, 'info'))}
                    className="min-h-24"
                  />
                </div>
              </Card>

              {/* Работы */}
              <Card
                title={<span className="flex items-center gap-2"><Wrench className="size-4 text-muted" /> Работы</span>}
                actions={<span className="num text-sm font-semibold text-ink">{fmtMoney(t.works)}</span>}
                className="overflow-hidden"
              >
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="border-y border-line bg-surface-2 text-[11.5px] tracking-wide whitespace-nowrap text-muted uppercase">
                      <tr>
                        <th className="h-9 pl-5 text-left font-medium">Наименование</th>
                        <th className="w-44 px-3 text-left font-medium">Исполнитель</th>
                        <th className="w-16 px-3 text-center font-medium">Кол-во</th>
                        <th className="w-28 px-3 text-right font-medium">Цена</th>
                        <th className="w-28 px-3 text-right font-medium">Сумма</th>
                        <th className="w-20 px-2 text-center font-medium">Клиент</th>
                        <th className="w-10 pr-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {o.works.map((w) => {
                        const off = w.status === 'declined'
                        const nh = w.serviceId ? L.service.get(w.serviceId)?.normHours : undefined
                        return (
                          <tr key={w.id} className={cn(off && 'bg-surface-2/60')}>
                            <td className="py-2 pl-5">
                              <div className={cn('text-ink', off && 'text-muted line-through')}>{w.name}</div>
                              {nh !== undefined && <div className="text-xs text-muted">{nh} н/ч</div>}
                            </td>
                            <td className="px-3 py-2">
                              <Select
                                value={w.employeeId ?? ''}
                                disabled={locked || off}
                                onChange={(e) => update(o.id, { works: o.works.map((x) => (x.id === w.id ? { ...x, employeeId: e.target.value || undefined } : x)) })}
                                className="h-8 border-transparent bg-transparent px-2 text-[13px] hover:border-line"
                              >
                                <option value="">—</option>
                                {mechanics.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                              </Select>
                            </td>
                            <td className="px-3 py-2">
                              <Input type="number" min={1} value={w.qty} disabled={locked} onChange={(e) => update(o.id, { works: o.works.map((x) => (x.id === w.id ? { ...x, qty: Math.max(1, Number(e.target.value)) } : x)) })} className="num h-8 border-transparent bg-transparent px-1 text-center hover:border-line" />
                            </td>
                            <td className="px-3 py-2">
                              <Input type="number" value={w.price} disabled={locked} onChange={(e) => update(o.id, { works: o.works.map((x) => (x.id === w.id ? { ...x, price: Number(e.target.value) } : x)) })} className="num h-8 border-transparent bg-transparent px-1 text-right hover:border-line" />
                            </td>
                            <td className={cn('num px-3 py-2 text-right font-medium whitespace-nowrap', off ? 'text-muted line-through' : 'text-ink')}>{fmtMoney(w.qty * w.price)}</td>
                            <td className="px-2 py-2">{decision('works', w)}</td>
                            <td className="pr-3">
                              {!locked && (
                                <button onClick={() => removeLine(o.id, 'works', w.id)} className="rounded p-1 text-muted hover:text-rose-600" aria-label="Удалить">
                                  <Trash2 className="size-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                      {o.works.length === 0 && (
                        <tr><td colSpan={7} className="py-6 text-center text-sm text-muted">Работы ещё не добавлены</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {!locked && (
                  <div className="flex flex-col gap-2 border-t border-line bg-surface-2 p-3 sm:flex-row">
                    <div className="flex-1">
                      <Combobox options={serviceOptions} value={svcPick} onChange={setSvcPick} placeholder="Добавить работу из каталога…" />
                    </div>
                    <Button
                      icon={<Plus className="size-4" />}
                      disabled={!svcPick}
                      onClick={() => {
                        const s = L.service.get(svcPick)
                        if (!s) return
                        addWorkLine(o.id, { serviceId: s.id, name: s.name, qty: 1, price: s.price, employeeId: o.mechanicId })
                        setSvcPick('')
                        toast('Работа добавлена', s.name)
                      }}
                    >
                      Добавить
                    </Button>
                  </div>
                )}
              </Card>

              {/* Запчасти */}
              <Card
                title={<span className="flex items-center gap-2"><Package className="size-4 text-muted" /> Запчасти и материалы</span>}
                actions={<span className="num text-sm font-semibold text-ink">{fmtMoney(t.parts)}</span>}
                className="overflow-hidden"
              >
                {(shortages.length > 0 || myPOs.length > 0) && !locked && (
                  <div className="space-y-2 border-t border-line px-5 py-3">
                    {shortages.length > 0 && (
                      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-500/10 px-3 py-2.5 text-[13px] text-amber-800 dark:text-amber-200">
                        <CircleAlert className="size-4 shrink-0" />
                        <span className="flex-1">Не хватает на складе: {nWord(shortages.length, 'позиция', 'позиции', 'позиций')}</span>
                        <Button size="sm" variant="dark" icon={<Truck className="size-3.5" />} onClick={() => openModal({ type: 'purchase', workOrderId: o.id })}>
                          Заказать у поставщика
                        </Button>
                      </div>
                    )}
                    {myPOs.map((po) => (
                      <div key={po.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line px-3 py-2 text-[13px]">
                        <Truck className="size-4 text-muted" />
                        <Link to="/inventory?tab=purchases" className="font-mono font-medium text-ink hover:text-accent-ink">{po.number}</Link>
                        <span className="text-ink-2">{suppliers.find((s) => s.id === po.supplierId)?.name}</span>
                        <Badge tone={PURCHASE_STATUS[po.status].tone}>{PURCHASE_STATUS[po.status].label}</Badge>
                        <span className={cn(po.status === 'ordered' && po.expectedAt < todayISO() ? 'text-rose-600' : 'text-muted')}>
                          {po.status === 'received'
                            ? `получено ${fmtDateTime(po.receivedAt!)}`
                            : po.expectedAt < todayISO()
                              ? `поставка задерживается — ждали ${fmtRelDay(po.expectedAt).toLowerCase()}`
                              : `ожидается ${fmtRelDay(po.expectedAt).toLowerCase()}`}
                        </span>
                        {po.status === 'ordered' && (
                          <Button size="xs" className="ml-auto" icon={<PackageCheck className="size-3.5" />} onClick={() => (setPurchaseStatus(po.id, 'received'), toast('Запчасти оприходованы', po.number))}>
                            Оприходовать
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead className="border-y border-line bg-surface-2 text-[11.5px] tracking-wide whitespace-nowrap text-muted uppercase">
                      <tr>
                        <th className="h-9 pl-5 text-left font-medium">Наименование</th>
                        <th className="w-40 px-3 text-left font-medium">Склад</th>
                        <th className="w-16 px-3 text-center font-medium">Кол-во</th>
                        <th className="w-28 px-3 text-right font-medium">Цена</th>
                        <th className="w-28 px-3 text-right font-medium">Сумма</th>
                        <th className="w-20 px-2 text-center font-medium">Клиент</th>
                        <th className="w-10 pr-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {o.parts.map((p) => {
                        const off = p.status === 'declined'
                        const av = availability(p)
                        return (
                          <tr key={p.id} className={cn(off && 'bg-surface-2/60')}>
                            <td className="py-2.5 pl-5">
                              <div className={cn('text-ink', off && 'text-muted line-through')}>{p.name}</div>
                              <div className="text-xs text-muted">
                                {p.brand}
                                {p.article && <span className="font-mono"> · {p.article}</span>}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">{!off && <Badge tone={av.tone}>{av.label}</Badge>}</td>
                            <td className="px-3 py-2">
                              <Input type="number" min={1} value={p.qty} disabled={locked} onChange={(e) => update(o.id, { parts: o.parts.map((x) => (x.id === p.id ? { ...x, qty: Math.max(1, Number(e.target.value)) } : x)) })} className="num h-8 border-transparent bg-transparent px-1 text-center hover:border-line" />
                            </td>
                            <td className="num px-3 py-2.5 text-right text-ink-2">{fmtMoney(p.price)}</td>
                            <td className={cn('num px-3 py-2.5 text-right font-medium whitespace-nowrap', off ? 'text-muted line-through' : 'text-ink')}>{fmtMoney(p.qty * p.price)}</td>
                            <td className="px-2 py-2">{decision('parts', p)}</td>
                            <td className="pr-3">
                              {!locked && (
                                <button onClick={() => removeLine(o.id, 'parts', p.id)} className="rounded p-1 text-muted hover:text-rose-600" aria-label="Удалить">
                                  <Trash2 className="size-4" />
                                </button>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                      {o.parts.length === 0 && (
                        <tr><td colSpan={7} className="py-6 text-center text-sm text-muted">Запчасти не добавлены</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {!locked && (
                  <div className="space-y-2 border-t border-line bg-surface-2 p-3">
                    {!manual ? (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="flex-1">
                          <Combobox options={stockOptions} value={stockPick} onChange={setStockPick} placeholder="Запчасть со склада: название, артикул, бренд…" />
                        </div>
                        <Input type="number" min={1} value={stockQty} onChange={(e) => setStockQty(Math.max(1, Number(e.target.value)))} className="num h-9.5 w-20 text-center" aria-label="Количество" />
                        <Button
                          icon={<Plus className="size-4" />}
                          disabled={!stockPick}
                          onClick={() => {
                            const it = itemById.get(stockPick)
                            if (!it) return
                            addPartLine(o.id, { name: it.name, article: it.sku, brand: it.brand, qty: stockQty, price: it.price, cost: it.cost, unit: it.unit, stockItemId: it.id })
                            const free = it.qty - (reserved.get(it.id) ?? 0)
                            toast(free >= stockQty ? 'Запчасть зарезервирована' : 'Запчасть добавлена — на складе не хватает', `${it.name} × ${stockQty}`, free >= stockQty ? 'success' : 'info')
                            setStockPick('')
                            setStockQty(1)
                          }}
                        >
                          Добавить
                        </Button>
                      </div>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px_100px_70px_110px_auto]">
                        <Input value={part.name} onChange={(e) => setPart({ ...part, name: e.target.value })} placeholder="Наименование" className="h-9" />
                        <Input value={part.article} onChange={(e) => setPart({ ...part, article: e.target.value })} placeholder="Артикул" className="h-9 font-mono text-xs" />
                        <Input value={part.brand} onChange={(e) => setPart({ ...part, brand: e.target.value })} placeholder="Бренд" className="h-9" />
                        <Input type="number" value={part.qty} onChange={(e) => setPart({ ...part, qty: Number(e.target.value) })} className="num h-9 text-center" />
                        <Input type="number" value={part.price || ''} onChange={(e) => setPart({ ...part, price: Number(e.target.value) })} placeholder="Цена" className="num h-9 text-right" />
                        <Button
                          icon={<Plus className="size-4" />}
                          disabled={!part.name || !part.price}
                          onClick={() => {
                            addPartLine(o.id, { ...part, qty: Math.max(1, part.qty) })
                            setPart({ name: '', article: '', brand: '', qty: 1, price: 0 })
                            toast('Запчасть добавлена', part.name)
                          }}
                        >
                          Добавить
                        </Button>
                      </div>
                    )}
                    <button onClick={() => setManual((m) => !m)} className="text-xs font-medium text-accent-ink hover:underline">
                      {manual ? '← Выбрать со склада' : 'Позиции нет на складе — добавить вручную (запчасть клиента, срочная закупка)'}
                    </button>
                  </div>
                )}
              </Card>

              {declined.length > 0 && (
                <p className="flex items-start gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[13px] text-ink-2">
                  <X className="mt-0.5 size-4 shrink-0 text-rose-500" />
                  Клиент отказался от {nWord(declined.length, 'позиции', 'позиций', 'позиций')} на {fmtMoney(declinedSum)}. Они не входят в счёт и показаны в карточке автомобиля как отложенные работы.
                </p>
              )}
            </>
          )}

          {section === 'inspection' && (
            <Card title="Акт приёмки автомобиля" description={`Пробег при приёмке: ${fmtKm(o.mileage)}`} className="animate-rise">
              <InspectionPanel order={o} />
            </Card>
          )}

          {section === 'docs' && (
            <div className="grid animate-rise gap-3 md:grid-cols-3">
              {[
                { doc: 'order', icon: <FileText className="size-5" />, title: 'Заказ-наряд', text: 'С перечнем работ, сметой и актом осмотра — клиент подписывает при приёмке', ok: true },
                { doc: 'act', icon: <ClipboardCheck className="size-5" />, title: 'Акт выполненных работ', text: 'Подписывается при выдаче автомобиля', ok: o.status === 'ready' || o.status === 'closed' },
                { doc: 'invoice', icon: <Receipt className="size-5" />, title: 'Счёт на оплату', text: 'С банковскими реквизитами и суммой прописью — для юрлиц', ok: true },
              ].map((d) => (
                <div key={d.doc} className="flex flex-col rounded-2xl border border-line bg-surface p-5">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-surface-3 text-ink-2">{d.icon}</div>
                  <div className="mt-3 font-semibold text-ink">{d.title}</div>
                  <p className="mt-1 flex-1 text-[13px] text-muted">{d.text}</p>
                  <Button className="mt-4" icon={<Printer className="size-4" />} disabled={!d.ok} onClick={() => openDoc(d.doc)}>
                    {d.ok ? 'Открыть и распечатать' : 'После выполнения работ'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-graphite-line bg-graphite text-white">
            <div className="space-y-2 p-5 text-sm">
              <Row k="Работы" v={fmtMoney(t.works)} />
              <Row k="Запчасти" v={fmtMoney(t.parts)} />
              <div className="flex items-center justify-between text-white/60">
                <span>Скидка на работы</span>
                <span className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={o.discount}
                    disabled={locked}
                    onChange={(e) => update(o.id, { discount: Math.max(0, Math.min(50, Number(e.target.value))) })}
                    className="num w-12 rounded-md border border-white/15 bg-white/[.06] px-1.5 py-0.5 text-right text-white outline-none focus:border-accent"
                  />
                  %
                </span>
              </div>
              {t.discount > 0 && <Row k="" v={`−${fmtMoney(t.discount)}`} />}
              <div className="mt-3 border-t border-white/10 pt-3">
                <div className="text-xs text-white/50">Итого к оплате</div>
                <div className="num mt-1 font-display text-[28px] leading-none font-semibold">{fmtMoney(t.total)}</div>
                {settings.vatEnabled && <div className="mt-1.5 text-xs text-white/40">в т.ч. НДС {settings.vatRate}%: {fmtMoney((t.total * settings.vatRate) / (100 + settings.vatRate))}</div>}
                {loyal &&
                  (accrued ? (
                    <div className="mt-1.5 text-xs text-emerald-300">Начислено бонусов: {fmtNum(accrued.amount)}</div>
                  ) : (
                    willAccrue > 0 && tierNow && <div className="mt-1.5 text-xs text-white/50">При закрытии начислится {fmtNum(willAccrue)} бонусов ({tierNow.name}, {tierNow.accrual}% с работ)</div>
                  ))}
              </div>
            </div>
            <div className="border-t border-white/10 bg-white/[.03] p-5">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-white/60">Оплачено</span>
                <span className="num font-medium">{fmtMoney(o.paid)}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-emerald-400" style={{ width: `${t.total ? Math.min(100, (o.paid / t.total) * 100) : 0}%` }} />
              </div>
              {debt > 0 ? (
                <>
                  <div className="mt-2 flex items-baseline justify-between text-sm">
                    <span className="text-white/60">Долг</span>
                    <span className="num font-semibold text-rose-300">{fmtMoney(debt)}</span>
                  </div>
                  {!payOpen ? (
                    <Button variant="primary" className="mt-4 w-full" icon={<Banknote className="size-4" />} onClick={() => (setPayAmount(debt), setPayMethod('Kaspi QR'), setPayOpen(true))}>
                      Принять оплату
                    </Button>
                  ) : (
                    <div className="mt-4 animate-rise space-y-2">
                      <div className="grid grid-cols-2 gap-1">
                        {['Kaspi QR', 'Карта', 'Наличные', 'Счёт', ...(bonusLimit > 0 ? ['Бонусы'] : [])].map((m) => (
                          <button
                            key={m}
                            onClick={() => {
                              setPayMethod(m)
                              if (m === 'Бонусы') setPayAmount(bonusLimit)
                              else if (payMethod === 'Бонусы') setPayAmount(debt)
                            }}
                            className={cn('h-8 rounded-md text-xs font-medium transition-colors', payMethod === m ? 'bg-white text-graphite' : 'bg-white/[.06] text-white/70 hover:bg-white/[.12]')}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input type="number" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="num h-9.5 min-w-0 flex-1 rounded-lg border border-white/15 bg-white/[.06] px-3 text-sm text-white outline-none focus:border-accent" />
                        <button onClick={() => setPayOpen(false)} className="rounded-lg px-2 text-white/50 hover:text-white" aria-label="Отмена"><X className="size-4" /></button>
                      </div>
                      {payMethod === 'Бонусы' && (
                        <p className="text-xs text-white/60">На счёте {fmtNum(c?.bonus ?? 0)} бонусов · можно оплатить до {fmtMoney(bonusLimit)} ({settings.loyalty.maxRedeemPercent}% заказа)</p>
                      )}
                      <Button
                        variant="primary"
                        className="w-full"
                        disabled={payAmount <= 0 || (payMethod === 'Бонусы' && payAmount > bonusLimit)}
                        onClick={() => {
                          if (payMethod === 'Бонусы') redeemBonus(o.id, Math.min(payAmount, bonusLimit), t.total)
                          else registerPayment(o.id, payAmount, t.total, payMethod)
                          setPayOpen(false)
                          toast('Оплата принята', `${fmtMoney(payAmount)} · ${payMethod}`)
                        }}
                      >
                        Провести {fmtMoney(payAmount)}
                      </Button>
                    </div>
                  )}
                </>
              ) : t.total === 0 ? (
                <div className="mt-3 text-sm text-white/50">Сумма появится после добавления работ и запчастей</div>
              ) : (
                <div className="mt-3 flex items-center gap-2 text-sm text-emerald-300"><Check className="size-4" /> Оплачено полностью</div>
              )}
            </div>
          </div>

          <Card title="Маржа заказа" description="Для руководителя · по согласованным строкам" bodyClassName="px-5 pb-4 space-y-1.5 text-sm">
            <MRow k="Работы (после скидки)" v={fmtMoney(margin.worksNet)} />
            <MRow k="Запчасти: продажа" v={fmtMoney(margin.partsRevenue)} />
            <MRow k="Запчасти: закупка" v={margin.partsCost ? `−${fmtMoney(margin.partsCost)}` : fmtMoney(0)} />
            <MRow k="Наценка на запчасти" v={`${fmtMoney(margin.partsMargin)}${margin.partsCost ? ` · ${Math.round((margin.partsMargin / margin.partsCost) * 100)}%` : ''}`} />
            <div className="flex items-baseline justify-between border-t border-line pt-2">
              <span className="font-medium text-ink">Валовая прибыль</span>
              <span className="num font-semibold text-emerald-600 dark:text-emerald-400">{fmtMoney(margin.gross)}</span>
            </div>
          </Card>

          <Card title="Детали" bodyClassName="px-5 pb-4 space-y-3 text-sm">
            <div>
              <div className="mb-1 text-xs text-muted">Исполнитель</div>
              <Select value={o.mechanicId ?? ''} disabled={locked} onChange={(e) => update(o.id, { mechanicId: e.target.value || undefined }, `Назначен исполнитель: ${L.employee.get(e.target.value)?.name ?? '—'}`)} className="h-9">
                <option value="">Не назначен</option>
                {mechanics.map((m) => <option key={m.id} value={m.id}>{m.name} · {ROLES[m.role].label}</option>)}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 text-xs text-muted">Пост</div>
                <Select value={o.bayId ?? ''} disabled={locked} onChange={(e) => update(o.id, { bayId: e.target.value })} className="h-9">
                  {settings.bays.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </div>
              <div>
                <div className="mb-1 text-xs text-muted">Выдача</div>
                <Input type="date" value={o.plannedAt ?? ''} disabled={locked} onChange={(e) => update(o.id, { plannedAt: e.target.value })} className="h-9 px-2" />
              </div>
            </div>
            <div className="flex justify-between border-t border-line pt-3">
              <span className="text-muted">Пробег при приёмке</span>
              <span className="num font-medium text-ink">{fmtKm(o.mileage)}</span>
            </div>
            {o.appointmentId && (
              <div className="flex justify-between">
                <span className="text-muted">Основание</span>
                <span className="font-medium text-ink">Запись клиента</span>
              </div>
            )}
          </Card>

          <Card title={<span className="flex items-center gap-2"><History className="size-4 text-muted" /> История</span>} bodyClassName="px-5 pb-5">
            <ol className="relative max-h-96 space-y-3 overflow-y-auto border-l border-line pl-4">
              {[...o.history].reverse().map((h, i) => (
                <li key={i} className="relative">
                  <span className={cn('absolute top-1.5 -left-[21px] size-2 rounded-full ring-4 ring-surface', i === 0 ? 'bg-accent' : 'bg-line-strong')} />
                  <div className="text-[13px] text-ink">{h.text}</div>
                  <div className="text-xs text-muted">{fmtDateTime(h.at)}</div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between text-white/60">
    <span>{k}</span>
    <span className="num text-white/90">{v}</span>
  </div>
)
const MRow = ({ k, v }: { k: string; v: ReactNode }) => (
  <div className="flex justify-between gap-3">
    <span className="text-muted">{k}</span>
    <span className="num text-ink-2">{v}</span>
  </div>
)
