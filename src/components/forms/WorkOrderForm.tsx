import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Car, FilePlus2, Plus, Trash2 } from 'lucide-react'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { useLookups, vehicleTitle, clientTitle } from '../../store/selectors'
import { Modal } from '../ui/overlays'
import { Combobox } from '../ui/Combobox'
import { Button, Field, Input, Plate, Select, Textarea } from '../ui/primitives'
import { ServicePicker } from './ServicePicker'
import { cn, fmtMoney, orderTotals, todayISO, uid } from '../../lib/utils'
import type { PartLine, WorkLine } from '../../types'

export function WorkOrderForm({
  clientId,
  vehicleId,
  appointmentId,
  onClose,
}: {
  clientId?: string
  vehicleId?: string
  appointmentId?: string
  onClose: () => void
}) {
  const appt = useData((s) => s.appointments.find((a) => a.id === appointmentId))
  const clients = useData((s) => s.clients)
  const employees = useData((s) => s.employees)
  const bays = useData((s) => s.settings.bays)
  const addWorkOrder = useData((s) => s.addWorkOrder)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const L = useLookups()

  const [cid, setCid] = useState(appt?.clientId ?? clientId ?? '')
  const [vid, setVid] = useState(appt?.vehicleId ?? vehicleId ?? '')
  const [serviceIds, setServiceIds] = useState<string[]>(appt?.serviceIds ?? [])
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [parts, setParts] = useState<PartLine[]>([])
  const [mileage, setMileage] = useState<number>(L.vehicle.get(vid)?.mileage ?? 0)
  const [complaint, setComplaint] = useState(appt?.comment ?? '')
  const [receiverId, setReceiverId] = useState('e3')
  const [mechanicId, setMechanicId] = useState(appt?.employeeId ?? '')
  const [bayId, setBayId] = useState(appt?.bayId ?? bays[0]?.id ?? '')
  const [plannedAt, setPlannedAt] = useState(appt?.date ?? todayISO())
  const [discount, setDiscount] = useState(L.client.get(cid)?.discount ?? 0)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const vehicles = L.vehiclesByClient.get(cid) ?? []
  useEffect(() => {
    if (cid && !vehicles.some((v) => v.id === vid)) setVid(vehicles[0]?.id ?? '')
    setDiscount(L.client.get(cid)?.discount ?? 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid])
  useEffect(() => {
    const v = L.vehicle.get(vid)
    if (v) setMileage(v.mileage)
  }, [vid, L])

  const works: WorkLine[] = serviceIds
    .map((sid) => L.service.get(sid))
    .filter((s) => !!s)
    .map((s) => ({ id: s.id, serviceId: s.id, name: s.name, qty: 1, price: prices[s.id] ?? s.price, employeeId: mechanicId || undefined }))
  const totals = orderTotals({ works, parts, discount })

  const receivers = employees.filter((e) => ['receiver', 'admin', 'owner'].includes(e.role))
  const mechanics = employees.filter((e) => ['mechanic', 'diagnostician', 'electrician', 'bodyman'].includes(e.role) && e.status === 'active')
  const clientOptions = useMemo(
    () =>
      clients.map((c) => {
        const vs = L.vehiclesByClient.get(c.id) ?? []
        return { value: c.id, label: clientTitle(c), sub: c.phone, keywords: [c.name, c.phone, ...vs.map((v) => v.plate)] }
      }),
    [clients, L],
  )

  const submit = () => {
    const e: Record<string, string> = {}
    if (!cid) e.client = 'Выберите клиента'
    if (!vid) e.vehicle = 'Выберите автомобиль'
    if (!complaint.trim() && !works.length) e.complaint = 'Опишите обращение клиента или добавьте работы'
    setErrors(e)
    if (Object.keys(e).length) return
    const o = addWorkOrder({
      clientId: cid,
      vehicleId: vid,
      appointmentId,
      status: works.length ? 'approval' : 'new',
      plannedAt,
      mileage,
      complaint: complaint || 'Обращение клиента',
      receiverId,
      mechanicId: mechanicId || undefined,
      bayId,
      works: works.map((w) => ({ ...w, id: uid('wl') })),
      parts,
      discount,
      payment: 'unpaid',
      paid: 0,
    })
    toast('Заказ-наряд создан', `${o.number} · ${vehicleTitle(L.vehicle.get(vid))}`)
    onClose()
    navigate(`/work-orders/${o.id}`)
  }

  const updatePart = (id: string, patch: Partial<PartLine>) => setParts((p) => p.map((l) => (l.id === id ? { ...l, ...patch } : l)))

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      icon={<FilePlus2 className="size-4.5" />}
      title="Новый заказ-наряд"
      description={appt ? `По записи на ${appt.start}` : 'Приём автомобиля в ремонт'}
      footer={
        <>
          <span className="mr-auto text-sm text-muted">
            Итого: <b className="num text-base font-semibold text-ink">{fmtMoney(totals.total)}</b>
          </span>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={submit}>
            Создать заказ-наряд
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-4">
          <Field label="Клиент" required error={errors.client}>
            <Combobox options={clientOptions} value={cid} onChange={setCid} placeholder="Имя, телефон или госномер" />
          </Field>
          <Field label="Автомобиль" required error={errors.vehicle}>
            <div className="grid gap-1.5">
              {!cid && <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-sm text-muted">Сначала выберите клиента</p>}
              {vehicles.map((v) => (
                <button
                  type="button"
                  key={v.id}
                  onClick={() => setVid(v.id)}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                    vid === v.id ? 'border-accent bg-accent/[.06] ring-3 ring-accent/10' : 'border-line hover:border-line-strong',
                  )}
                >
                  <Car className="size-4 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{vehicleTitle(v)}</span>
                  <Plate value={v.plate} size="sm" />
                </button>
              ))}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Пробег при приёмке, км">
              <Input type="number" value={mileage} onChange={(e) => setMileage(Number(e.target.value))} />
            </Field>
            <Field label="Плановая выдача">
              <Input type="date" value={plannedAt} onChange={(e) => setPlannedAt(e.target.value)} />
            </Field>
            <Field label="Мастер-приёмщик">
              <Select value={receiverId} onChange={(e) => setReceiverId(e.target.value)}>
                {receivers.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Исполнитель">
              <Select value={mechanicId} onChange={(e) => setMechanicId(e.target.value)}>
                <option value="">Не назначен</option>
                {mechanics.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Пост">
              <Select value={bayId} onChange={(e) => setBayId(e.target.value)}>
                {bays.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} — {b.type}</option>
                ))}
              </Select>
            </Field>
            <Field label="Скидка на работы, %">
              <Input type="number" min={0} max={50} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} />
            </Field>
          </div>
          <Field label="Обращение клиента" required error={errors.complaint}>
            <Textarea value={complaint} onChange={(e) => setComplaint(e.target.value)} placeholder="Например: стук в передней подвеске, плановое ТО…" />
          </Field>
        </div>

        <div className="space-y-4">
          <div>
            <div className="mb-1.5 text-[13px] font-medium text-ink-2">Работы</div>
            <ServicePicker value={serviceIds} onChange={setServiceIds} maxHeight="max-h-52" />
          </div>
          {works.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-line">
              {works.map((w) => (
                <div key={w.id} className="flex items-center gap-2 border-b border-line px-3 py-2 last:border-0">
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{w.name}</span>
                  <Input
                    type="number"
                    value={w.price}
                    onChange={(e) => setPrices((p) => ({ ...p, [w.id]: Number(e.target.value) }))}
                    className="num h-8 w-28 text-right"
                  />
                  <button type="button" onClick={() => setServiceIds((s) => s.filter((x) => x !== w.id))} className="rounded p-1 text-muted hover:text-rose-600">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink-2">Запчасти и материалы</span>
              <Button
                size="xs"
                variant="ghost"
                icon={<Plus className="size-3.5" />}
                onClick={() => setParts((p) => [...p, { id: uid('pl'), name: '', article: '', qty: 1, price: 0 }])}
              >
                Добавить
              </Button>
            </div>
            {parts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-3 py-3 text-center text-[13px] text-muted">
                Запчасти можно добавить сейчас или после диагностики
              </p>
            ) : (
              <div className="space-y-1.5">
                {parts.map((p) => (
                  <div key={p.id} className="grid grid-cols-[minmax(0,1fr)_90px_56px_96px_28px] items-center gap-1.5">
                    <Input value={p.name} onChange={(e) => updatePart(p.id, { name: e.target.value })} placeholder="Наименование" className="h-8" />
                    <Input value={p.article} onChange={(e) => updatePart(p.id, { article: e.target.value })} placeholder="Артикул" className="h-8 font-mono text-xs" />
                    <Input type="number" value={p.qty} onChange={(e) => updatePart(p.id, { qty: Number(e.target.value) })} className="num h-8 text-center" />
                    <Input type="number" value={p.price} onChange={(e) => updatePart(p.id, { price: Number(e.target.value) })} className="num h-8 text-right" />
                    <button type="button" onClick={() => setParts((x) => x.filter((l) => l.id !== p.id))} className="rounded p-1 text-muted hover:text-rose-600">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-1.5 rounded-xl bg-surface-2 p-4 text-sm">
            <Row k="Работы" v={fmtMoney(totals.works)} />
            <Row k="Запчасти" v={fmtMoney(totals.parts)} />
            {totals.discount > 0 && <Row k={`Скидка ${discount}% на работы`} v={`−${fmtMoney(totals.discount)}`} />}
            <div className="mt-2 flex items-baseline justify-between border-t border-line pt-2">
              <span className="font-medium text-ink">К оплате</span>
              <span className="num font-display text-lg font-semibold text-ink">{fmtMoney(totals.total)}</span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between text-muted">
    <span>{k}</span>
    <span className="num text-ink-2">{v}</span>
  </div>
)
