import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  Car,
  Check,
  ChevronDown,
  CircleAlert,
  ClipboardList,
  Clock,
  Copy,
  Globe,
  History,
  MessageCircle,
  Pencil,
  Phone,
  Send,
  Sparkles,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { useLookups, useOrderStats, vehicleTitle, clientTitle } from '../../store/selectors'
import { Modal } from '../ui/overlays'
import { Combobox } from '../ui/Combobox'
import { Avatar, Badge, Button, Field, Input, Plate, Segmented, Select, Textarea } from '../ui/primitives'
import { ServicePicker } from './ServicePicker'
import { MAKES } from './VehicleForm'
import {
  cap,
  cn,
  fmtDate,
  fmtDateTime,
  fmtDuration,
  fmtMoney,
  fmtRelDay,
  fmtWeekdayLong,
  formatPhone,
  minToTime,
  nWord,
  timeToMin,
  todayISO,
} from '../../lib/utils'
import { APPT_SOURCE, APPT_STATUS, CLIENT_STATUS, ROLES, WO_ACTIVE } from '../../lib/meta'
import { CANCEL_REASONS, findConflicts, findFreeSlots, isActiveAppt, nowMinutes, rankBays, reminderText, workWindow } from '../../lib/schedule'
import { SHIFT, shiftOf, shiftWindow } from '../../lib/staff'
import type { AppointmentSource, AppointmentStatus, ClientSource, ReminderChannel, ServiceCategory } from '../../types'

const TECH_ROLES = ['mechanic', 'diagnostician', 'electrician', 'bodyman']
const CLIENT_SOURCE: Record<AppointmentSource, ClientSource> = {
  phone: 'Рекомендация',
  whatsapp: 'Рекомендация',
  online: 'Сайт',
  bmwtown: 'BMW Town',
  walk_in: 'Проезжали мимо',
}

/** Ближайший получасовой слот, если запись на сегодня; иначе 10:00 */
const defaultStart = (date: string) => {
  if (date !== todayISO()) return '10:00'
  const m = Math.ceil((nowMinutes() + 15) / 30) * 30
  return m >= 9 * 60 && m <= 19 * 60 ? minToTime(m) : '10:00'
}

export function AppointmentForm({
  id,
  date,
  start,
  bayId,
  clientId,
  vehicleId,
  durationMin,
  employeeId,
  serviceIds,
  onClose,
}: {
  id?: string
  date?: string
  start?: string
  bayId?: string
  clientId?: string
  vehicleId?: string
  durationMin?: number
  employeeId?: string
  serviceIds?: string[]
  onClose: () => void
}) {
  const existing = useData((s) => s.appointments.find((a) => a.id === id))
  const appointments = useData((s) => s.appointments)
  const clients = useData((s) => s.clients)
  const employees = useData((s) => s.employees)
  const workOrders = useData((s) => s.workOrders)
  const settings = useData((s) => s.settings)
  const schedule = useData((s) => s.schedule)
  const addAppointment = useData((s) => s.addAppointment)
  const updateAppointment = useData((s) => s.updateAppointment)
  const reschedule = useData((s) => s.rescheduleAppointment)
  const setStatus = useData((s) => s.setAppointmentStatus)
  const addClient = useData((s) => s.addClient)
  const addVehicle = useData((s) => s.addVehicle)
  const toast = useUI((s) => s.toast)
  const L = useLookups()
  const { byClient } = useOrderStats()

  const initialVehicle = vehicleId ?? existing?.vehicleId ?? ''
  const initialDate = existing?.date ?? date ?? todayISO()
  const [f, setF] = useState({
    clientId: existing?.clientId ?? clientId ?? (initialVehicle ? L.vehicle.get(initialVehicle)?.clientId ?? '' : ''),
    vehicleId: initialVehicle,
    date: initialDate,
    start: existing?.start ?? start ?? defaultStart(initialDate),
    bayId: existing?.bayId ?? bayId ?? settings.bays.find((b) => b.active)?.id ?? '',
    employeeId: existing?.employeeId ?? employeeId ?? '',
    serviceIds: existing?.serviceIds ?? serviceIds ?? ([] as string[]),
    durationMin: existing?.durationMin ?? durationMin ?? 60,
    source: existing?.source ?? ('phone' as AppointmentSource),
    status: existing?.status ?? ('scheduled' as AppointmentStatus),
    comment: existing?.comment ?? '',
  })
  const [autoDuration, setAutoDuration] = useState(!existing && !(durationMin && durationMin > 30))
  const [bayTouched, setBayTouched] = useState(!!existing || !!bayId)
  const [newClient, setNewClient] = useState(false)
  const [nc, setNc] = useState({ name: '', phone: '+7 ', make: 'BMW', model: '', plate: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))

  const vehiclesOfClient = L.vehiclesByClient.get(f.clientId) ?? []
  useEffect(() => {
    if (f.clientId && !vehiclesOfClient.some((v) => v.id === f.vehicleId)) set('vehicleId', vehiclesOfClient[0]?.id ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.clientId])

  const selected = f.serviceIds.map((sid) => L.service.get(sid)).filter((s) => !!s)
  const cats = [...new Set(selected.map((s) => s.category))] as ServiceCategory[]
  const estimate = selected.reduce((s, x) => s + x.price, 0)
  const estDuration = Math.max(30, Math.ceil(selected.reduce((s, x) => s + x.durationMin, 0) / 30) * 30)
  useEffect(() => {
    if (autoDuration && selected.length) set('durationMin', estDuration)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estDuration, autoDuration])

  // Автоподбор поста по специализации — пока пользователь не выбрал пост вручную
  const { suitable } = rankBays(settings.bays, cats)
  useEffect(() => {
    if (bayTouched || !cats.length) return
    const free = suitable.find(
      (b) => !findConflicts(appointments, { date: f.date, start: f.start, durationMin: f.durationMin, bayId: b.id, excludeId: id }).bay.length,
    )
    const pick = free ?? suitable[0]
    if (pick && pick.id !== f.bayId) set('bayId', pick.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cats.join(), f.date, f.start, f.durationMin, bayTouched])

  const win = workWindow(settings, f.date)
  const slots = useMemo(() => {
    const open = win?.open ?? 9 * 60
    const close = win?.close ?? 20 * 60
    const out: string[] = []
    for (let t = open; t < close; t += 30) out.push(minToTime(t))
    if (!out.includes(f.start)) out.unshift(f.start)
    return out
  }, [win, f.start])

  const conflicts = useMemo(
    () => findConflicts(appointments, { date: f.date, start: f.start, durationMin: f.durationMin, bayId: f.bayId, employeeId: f.employeeId || undefined, excludeId: id }),
    [appointments, f.date, f.start, f.durationMin, f.bayId, f.employeeId, id],
  )
  const freeSlots = useMemo(
    () =>
      findFreeSlots({
        appointments,
        settings,
        durationMin: f.durationMin,
        bayIds: suitable.map((b) => b.id),
        excludeId: id,
        limit: 6,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [appointments, settings, f.durationMin, suitable.map((b) => b.id).join(), id],
  )

  const startMin = timeToMin(f.start)
  const inPast = f.date < todayISO() || (f.date === todayISO() && startMin < nowMinutes())
  const outsideHours = !!win && (startMin < win.open || startMin + f.durationMin > win.close)

  // Мастера: сначала те, кто в смене в выбранный день и успевает по времени
  const onShift = (empId: string) => {
    const w = shiftWindow(shiftOf(schedule, empId, f.date), settings, f.date)
    return !!w && startMin >= w.start && startMin + f.durationMin <= w.end
  }
  const masters = employees
    .filter((e) => TECH_ROLES.includes(e.role) && (e.status === 'active' || e.id === f.employeeId))
    .sort((a, b) => Number(onShift(b.id)) - Number(onShift(a.id)))
  const masterOff = !!f.employeeId && !onShift(f.employeeId)
  const clientOptions = useMemo(
    () =>
      clients.map((c) => {
        const vs = L.vehiclesByClient.get(c.id) ?? []
        return {
          value: c.id,
          label: clientTitle(c),
          sub: `${c.phone}${vs[0] ? ` · ${vs[0].plate}` : ''}`,
          keywords: [c.name, c.phone, ...vs.map((v) => v.plate), ...vs.map((v) => v.model)],
        }
      }),
    [clients, L],
  )

  // Контекст клиента для администратора
  const client = L.client.get(f.clientId)
  const cStats = byClient.get(f.clientId)
  const openOrders = workOrders.filter((o) => o.clientId === f.clientId && WO_ACTIVE.includes(o.status))
  const otherUpcoming = appointments
    .filter((a) => a.clientId === f.clientId && a.id !== id && a.date >= todayISO() && isActiveAppt(a) && a.status !== 'done')
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))

  const submit = () => {
    const e: Record<string, string> = {}
    if (newClient) {
      if (!nc.name.trim()) e.ncName = 'Укажите имя'
      if (nc.phone.replace(/\D/g, '').length < 11) e.ncPhone = 'Телефон в формате +7 7XX XXX XX XX'
      if (!nc.model.trim()) e.ncModel = 'Укажите модель'
      if (!nc.plate.trim()) e.ncPlate = 'Укажите госномер'
    } else {
      if (!f.clientId) e.clientId = 'Выберите клиента'
      if (!f.vehicleId) e.vehicleId = 'Выберите автомобиль'
    }
    if (!f.serviceIds.length) e.services = 'Добавьте хотя бы одну услугу'
    setErrors(e)
    if (Object.keys(e).length) return

    let cid = f.clientId
    let vid = f.vehicleId
    if (newClient) {
      const c = addClient({
        type: 'individual',
        name: nc.name.trim(),
        phone: formatPhone(nc.phone),
        source: CLIENT_SOURCE[f.source],
        status: 'active',
        tags: [],
        discount: 0,
        bonus: 0,
        consentSms: true,
      })
      const v = addVehicle({
        clientId: c.id,
        make: nc.make,
        model: nc.model.trim(),
        year: new Date().getFullYear() - 3,
        vin: '',
        plate: nc.plate.toUpperCase().replace(/\s+/g, ' ').trim(),
        color: '—',
        mileage: 0,
        engine: '—',
        fuel: 'Бензин',
        transmission: 'АКПП',
      })
      cid = c.id
      vid = v.id
    }

    const employee = f.employeeId || undefined
    if (id && existing) {
      reschedule(id, { date: f.date, start: f.start, bayId: f.bayId, employeeId: employee, durationMin: f.durationMin })
      const servicesChanged = existing.serviceIds.join() !== f.serviceIds.join()
      updateAppointment(
        id,
        { clientId: cid, vehicleId: vid, serviceIds: f.serviceIds, source: f.source, comment: f.comment || undefined },
        servicesChanged ? 'Изменён состав услуг' : undefined,
      )
      if (f.status !== existing.status) setStatus(id, f.status)
      toast('Запись обновлена', `${fmtWeekdayLong(f.date)}, ${f.start}`)
    } else {
      addAppointment({
        clientId: cid,
        vehicleId: vid,
        date: f.date,
        start: f.start,
        durationMin: f.durationMin,
        serviceIds: f.serviceIds,
        employeeId: employee,
        bayId: f.bayId,
        status: f.status,
        source: f.source,
        comment: f.comment || undefined,
      })
      toast(newClient ? 'Новый клиент записан' : 'Клиент записан', `${newClient ? nc.name : clientTitle(L.client.get(cid))} · ${fmtWeekdayLong(f.date)}, ${f.start}`)
    }
    onClose()
  }

  const bayName = (bid: string) => settings.bays.find((b) => b.id === bid)?.name ?? '—'
  const hasConflict = conflicts.bay.length > 0

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      icon={<CalendarPlus className="size-4.5" />}
      title={id ? 'Изменить запись' : 'Новая запись'}
      description="Клиент, автомобиль, услуги и время на посту"
      footer={
        <>
          <span className="mr-auto hidden text-sm text-muted sm:block">
            Предварительно: <b className="num font-semibold text-ink">{fmtMoney(estimate)}</b> · {fmtDuration(f.durationMin)} · {bayName(f.bayId)}
          </span>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant={hasConflict ? 'danger' : 'primary'} onClick={submit}>
            {hasConflict ? 'Записать с наложением' : id ? 'Сохранить' : 'Записать клиента'}
          </Button>
        </>
      }
    >
      <datalist id="appt-makes">
        {MAKES.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          {/* ── Клиент ── */}
          {newClient ? (
            <div className="animate-rise rounded-xl border border-accent/40 bg-accent/[.04] p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <UserPlus className="size-4 text-accent" /> Новый клиент
                </span>
                <button type="button" onClick={() => setNewClient(false)} className="text-xs font-medium text-muted hover:text-ink">
                  Выбрать из базы
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Имя" required error={errors.ncName}>
                  <Input value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} placeholder="Имя Фамилия" autoFocus />
                </Field>
                <Field label="Телефон" required error={errors.ncPhone}>
                  <Input value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} inputMode="tel" />
                </Field>
                <Field label="Марка">
                  <Input value={nc.make} onChange={(e) => setNc({ ...nc, make: e.target.value })} list="appt-makes" />
                </Field>
                <Field label="Модель" required error={errors.ncModel}>
                  <Input value={nc.model} onChange={(e) => setNc({ ...nc, model: e.target.value })} placeholder="X5 xDrive40i" />
                </Field>
                <Field label="Госномер" required error={errors.ncPlate} className="col-span-2">
                  <Input value={nc.plate} onChange={(e) => setNc({ ...nc, plate: e.target.value })} placeholder="777 ABC 02" className="font-mono uppercase" />
                </Field>
              </div>
            </div>
          ) : (
            <>
              <Field label="Клиент" required error={errors.clientId}>
                <Combobox
                  options={clientOptions}
                  value={f.clientId}
                  onChange={(v) => set('clientId', v)}
                  placeholder="Имя, телефон или госномер"
                  footer={(close) => (
                    <button
                      type="button"
                      onClick={() => (close(), setNewClient(true))}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-accent-ink hover:bg-surface-3"
                    >
                      <UserPlus className="size-4" /> Новый клиент — заполнить прямо здесь
                    </button>
                  )}
                />
              </Field>
              {client && (
                <div className="animate-rise rounded-xl border border-line bg-surface-2 p-3 text-[13px]">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={clientTitle(client)} size={28} />
                    <span className="min-w-0 flex-1 truncate font-medium text-ink">{clientTitle(client)}</span>
                    {client.status !== 'active' && <Badge tone={CLIENT_STATUS[client.status].tone}>{CLIENT_STATUS[client.status].label}</Badge>}
                    {client.discount > 0 && <Badge tone="orange">−{client.discount}% на работы</Badge>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    <span>{nWord(cStats?.visits ?? 0, 'визит', 'визита', 'визитов')}</span>
                    <span>{cStats?.lastVisit ? `был ${fmtDate(cStats.lastVisit)}` : 'ещё не был'}</span>
                    {openOrders.length > 0 && <span className="text-amber-600 dark:text-amber-400">открытых ЗН: {openOrders.length}</span>}
                    {client.tags.map((t) => (
                      <span key={t}>· {t}</span>
                    ))}
                  </div>
                  {client.notes && <p className="mt-2 rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-800 dark:text-amber-200">{client.notes}</p>}
                  {otherUpcoming.length > 0 && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-sky-700 dark:text-sky-300">
                      <CalendarDays className="size-3.5" /> Уже записан: {otherUpcoming.slice(0, 2).map((a) => `${fmtRelDay(a.date)} ${a.start} (${bayName(a.bayId)})`).join(', ')}
                    </p>
                  )}
                </div>
              )}
              <Field label="Автомобиль" required error={errors.vehicleId}>
                <div className="grid gap-1.5">
                  {!f.clientId && <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-sm text-muted">Сначала выберите клиента</p>}
                  {f.clientId && vehiclesOfClient.length === 0 && (
                    <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-sm text-muted">У клиента нет автомобилей</p>
                  )}
                  {vehiclesOfClient.map((v) => (
                    <button
                      type="button"
                      key={v.id}
                      onClick={() => set('vehicleId', v.id)}
                      className={cn(
                        'flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                        f.vehicleId === v.id ? 'border-accent bg-accent/[.06] ring-3 ring-accent/10' : 'border-line hover:border-line-strong',
                      )}
                    >
                      <Car className="size-4 text-muted" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                        {vehicleTitle(v)} <span className="font-normal text-muted">· {v.year}</span>
                      </span>
                      <Plate value={v.plate} size="sm" />
                    </button>
                  ))}
                </div>
              </Field>
            </>
          )}

          {/* ── Время и пост ── */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Дата">
              <Input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
            </Field>
            <Field label="Время">
              <Select value={f.start} onChange={(e) => set('start', e.target.value)}>
                {slots.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="Пост" hint={!bayTouched && cats.length ? 'Подобран по услугам' : undefined}>
              <Select
                value={f.bayId}
                onChange={(e) => {
                  setBayTouched(true)
                  set('bayId', e.target.value)
                }}
              >
                {settings.bays
                  .filter((b) => b.active)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} — {b.type}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Длительность" hint={autoDuration && selected.length ? 'По нормативам услуг' : undefined}>
              <Select
                value={f.durationMin}
                onChange={(e) => {
                  setAutoDuration(false)
                  set('durationMin', Number(e.target.value))
                }}
              >
                {[...new Set([30, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480, f.durationMin])]
                  .sort((a, b) => a - b)
                  .map((m) => (
                    <option key={m} value={m}>
                      {fmtDuration(m)}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Исполнитель">
              <Select value={f.employeeId} onChange={(e) => set('employeeId', e.target.value)}>
                <option value="">Не назначен</option>
                {masters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {onShift(m.id) ? ROLES[m.role].label : SHIFT[shiftOf(schedule, m.id, f.date)].work ? 'другая смена' : SHIFT[shiftOf(schedule, m.id, f.date)].label.toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Источник">
              <Select value={f.source} onChange={(e) => set('source', e.target.value as AppointmentSource)}>
                {Object.entries(APPT_SOURCE).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            {id && (
              <Field label="Статус" className="col-span-2">
                <Select value={f.status} onChange={(e) => set('status', e.target.value as AppointmentStatus)}>
                  {Object.entries(APPT_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>

          {/* ── Предупреждения ── */}
          <div className="space-y-1.5 empty:hidden">
            {!win && <Warn tone="amber">В этот день автосервис не работает по графику.</Warn>}
            {outsideHours && <Warn tone="amber">Запись выходит за рабочие часы ({minToTime(win!.open)}–{minToTime(win!.close)}).</Warn>}
            {inPast && !id && <Warn tone="amber">Выбранное время уже прошло.</Warn>}
            {hasConflict && (
              <Warn tone="red">
                {bayName(f.bayId)} занят: {conflicts.bay.map((c) => `${c.start} — ${clientTitle(L.client.get(c.clientId))}`).join('; ')}
              </Warn>
            )}
            {masterOff && (
              <Warn tone="amber">
                {L.employee.get(f.employeeId)?.name} в это время не в смене ({SHIFT[shiftOf(schedule, f.employeeId, f.date)].label.toLowerCase()}) — выберите другого мастера или поправьте график.
              </Warn>
            )}
            {conflicts.master.length > 0 && (
              <Warn tone="amber">
                {L.employee.get(f.employeeId)?.name} в это время на {bayName(conflicts.master[0].bayId)} ({conflicts.master[0].start}).
              </Warn>
            )}
          </div>

          <Field label="Комментарий">
            <Textarea value={f.comment} onChange={(e) => set('comment', e.target.value)} placeholder="Пожелания клиента, подменный автомобиль…" className="min-h-16" />
          </Field>
        </div>

        <div className="space-y-4">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-ink-2">
                Услуги <span className="text-accent">*</span>
              </span>
              <span className="text-xs text-muted">Выбрано: {f.serviceIds.length}</span>
            </div>
            <ServicePicker value={f.serviceIds} onChange={(v) => set('serviceIds', v)} maxHeight="max-h-[260px]" />
            {errors.services && <p className="mt-1 text-xs text-rose-600">{errors.services}</p>}
            {selected.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {selected.map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1 rounded-md bg-surface-3 py-1 pr-1 pl-2 text-xs text-ink-2">
                    {s.name}
                    <button type="button" onClick={() => set('serviceIds', f.serviceIds.filter((x) => x !== s.id))} className="rounded p-0.5 hover:bg-line">
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* ── Свободные окна ── */}
          <div className="rounded-xl border border-line p-3">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-medium text-ink">
              <Sparkles className="size-4 text-accent" /> Ближайшие свободные окна
              <span className="ml-auto truncate text-xs font-normal text-muted">
                {fmtDuration(f.durationMin)} · {cats.length ? suitable.map((b) => b.name).join(', ') : 'любой пост'}
              </span>
            </div>
            {freeSlots.length === 0 ? (
              <p className="py-2 text-center text-xs text-muted">Нет свободных окон на ближайшие 2 недели</p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {freeSlots.map((s) => {
                  const active = s.date === f.date && s.start === f.start && s.bayId === f.bayId
                  return (
                    <button
                      type="button"
                      key={`${s.date}-${s.start}-${s.bayId}`}
                      onClick={() => {
                        setBayTouched(true)
                        setF((p) => ({ ...p, date: s.date, start: s.start, bayId: s.bayId }))
                      }}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5 text-left transition-colors',
                        active ? 'border-accent bg-accent/[.08]' : 'border-line hover:border-accent/50 hover:bg-surface-2',
                      )}
                    >
                      <div className="text-[12.5px] font-semibold text-ink">
                        {fmtRelDay(s.date)}, <span className="num font-mono">{s.start}</span>
                      </div>
                      <div className="text-[11px] text-muted">{bayName(s.bayId)}</div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  )
}

const Warn = ({ tone, children }: { tone: 'amber' | 'red'; children: React.ReactNode }) => (
  <p
    className={cn(
      'flex items-start gap-2 rounded-lg px-3 py-2 text-[13px]',
      tone === 'red' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    )}
  >
    <CircleAlert className="mt-0.5 size-4 shrink-0" />
    <span>{children}</span>
  </p>
)

/** Карточка записи: статусы, напоминание клиенту, история изменений */
export function AppointmentView({ id, onClose }: { id: string; onClose: () => void }) {
  const a = useData((s) => s.appointments.find((x) => x.id === id))
  const settings = useData((s) => s.settings)
  const setStatus = useData((s) => s.setAppointmentStatus)
  const sendReminder = useData((s) => s.sendReminder)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const L = useLookups()
  const [compose, setCompose] = useState(false)
  const [channel, setChannel] = useState<ReminderChannel>('whatsapp')
  const [text, setText] = useState('')
  const [cancelMode, setCancelMode] = useState<'cancelled' | 'no_show' | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  if (!a) return null

  const c = L.client.get(a.clientId)
  const v = L.vehicle.get(a.vehicleId)
  const emp = a.employeeId ? L.employee.get(a.employeeId) : undefined
  const bay = settings.bays.find((b) => b.id === a.bayId)
  const svcs = a.serviceIds.map((sid) => L.service.get(sid)).filter((s) => !!s)
  const total = svcs.reduce((s, x) => s + x.price, 0)
  const st = APPT_STATUS[a.status]
  const open = a.status === 'scheduled' || a.status === 'confirmed'
  const finished = a.status === 'done' || a.status === 'cancelled' || a.status === 'no_show'

  const change = (status: AppointmentStatus, msg: string, reason?: string) => {
    setStatus(a.id, status, reason)
    setCancelMode(null)
    toast(msg, `${clientTitle(c)} · ${a.start}${reason ? ` · ${reason}` : ''}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      icon={<CalendarDays className="size-4.5" />}
      title={
        <span className="flex flex-wrap items-center gap-2">
          Запись на {a.start}
          <Badge tone={st.tone} dot>{st.label}</Badge>
          {a.source === 'online' && <Badge tone="cyan"><Globe className="size-3" /> Онлайн</Badge>}
        </span>
      }
      description={`${cap(fmtWeekdayLong(a.date))} · ${APPT_SOURCE[a.source]}`}
      footer={
        <>
          {!finished && (
            <Button variant="ghost" icon={<Pencil className="size-4" />} onClick={() => openModal({ type: 'appointment', id: a.id })} className="mr-auto">
              Изменить / перенести
            </Button>
          )}
          {a.workOrderId ? (
            <Button variant="dark" icon={<ClipboardList className="size-4" />} onClick={() => (onClose(), navigate(`/work-orders/${a.workOrderId}`))}>
              Открыть заказ-наряд
            </Button>
          ) : (
            !finished && (
              <Button
                variant="primary"
                icon={<ClipboardList className="size-4" />}
                onClick={() => openModal({ type: 'workOrder', appointmentId: a.id, clientId: a.clientId, vehicleId: a.vehicleId })}
              >
                Принять авто · заказ-наряд
              </Button>
            )
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-line p-3">
          <Avatar name={clientTitle(c)} size={36} />
          <div className="min-w-0 flex-1">
            <button onClick={() => (onClose(), navigate(`/clients/${a.clientId}`))} className="block truncate text-left font-semibold text-ink hover:text-accent-ink">
              {clientTitle(c)}
            </button>
            <div className="mt-0.5 flex items-center gap-2 text-[13px] text-muted">
              <Phone className="size-3.5" /> <span className="num">{c?.phone}</span>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(c?.phone ?? '')
                  toast('Телефон скопирован', c?.phone, 'info')
                }}
                className="rounded p-0.5 hover:bg-surface-3 hover:text-ink"
                aria-label="Скопировать телефон"
              >
                <Copy className="size-3.5" />
              </button>
            </div>
          </div>
          {c?.status === 'vip' && <Badge tone="orange">VIP</Badge>}
        </div>

        <button onClick={() => (onClose(), navigate(`/vehicles/${a.vehicleId}`))} className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left hover:border-line-strong">
          <Car className="size-5 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-ink">{vehicleTitle(v)}</span>
            <span className="text-[13px] text-muted">{v?.year} · {v?.engine}</span>
          </span>
          {v && <Plate value={v.plate} />}
        </button>

        <div className="grid grid-cols-3 gap-2 text-sm">
          <Info label="Пост" value={bay?.name ?? '—'} />
          <Info
            label="Время"
            value={
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5 text-muted" /> {a.start}–{minToTime(timeToMin(a.start) + a.durationMin)}
              </span>
            }
          />
          <Info label="Мастер" value={emp ? emp.name.split(' ')[0] : 'Не назначен'} />
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-[13px] font-medium text-ink-2">
            <Wrench className="size-3.5" /> Услуги · {fmtDuration(a.durationMin)}
          </div>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {svcs.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="text-ink">{s.name}</span>
                <span className="num shrink-0 text-ink-2">{fmtMoney(s.price)}</span>
              </li>
            ))}
            <li className="flex items-center justify-between px-3 py-2 text-sm font-semibold">
              <span>Итого (предварительно)</span>
              <span className="num">{fmtMoney(total)}</span>
            </li>
          </ul>
        </div>

        {a.comment && (
          <p className="flex gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800 dark:text-amber-200">
            <MessageCircle className="mt-0.5 size-3.5 shrink-0" /> {a.comment}
          </p>
        )}
        {a.cancelReason && (
          <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-[13px] text-rose-700 dark:text-rose-300">Причина: {a.cancelReason}</p>
        )}

        {/* ── Подтверждение и напоминание ── */}
        {open && a.date >= todayISO() && (
          <div className="rounded-xl border border-line">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2.5 text-[13px]">
              <span className="flex items-center gap-1.5">
                <Check className={cn('size-4', a.confirmedAt ? 'text-emerald-500' : 'text-line-strong')} strokeWidth={3} />
                {a.confirmedAt ? `Подтверждена ${fmtDateTime(a.confirmedAt)}` : 'Не подтверждена'}
              </span>
              <span className="flex items-center gap-1.5 text-ink-2">
                <BellRing className="size-3.5 text-muted" />
                {a.reminderSentAt ? `${a.reminderChannel === 'sms' ? 'SMS' : 'WhatsApp'} · ${fmtDateTime(a.reminderSentAt)}` : 'Напоминание не отправлено'}
              </span>
              {!compose && (
                <Button
                  size="xs"
                  variant="ghost"
                  className="ml-auto"
                  icon={<Send className="size-3.5" />}
                  onClick={() => {
                    setText(reminderText({ client: c, vehicle: v, date: a.date, start: a.start, settings }))
                    setCompose(true)
                  }}
                >
                  Написать клиенту
                </Button>
              )}
            </div>
            {compose && (
              <div className="animate-rise space-y-2 border-t border-line p-3">
                <Segmented<ReminderChannel>
                  size="sm"
                  value={channel}
                  onChange={setChannel}
                  options={[
                    { value: 'whatsapp', label: 'WhatsApp' },
                    { value: 'sms', label: 'SMS' },
                  ]}
                />
                <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-28 text-[13px]" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted">
                    {channel === 'sms' ? `${text.length} симв. · ${Math.ceil(text.length / 70)} SMS` : 'Демо: сообщение не отправляется'}
                  </span>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => setCompose(false)}>
                      Отмена
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Send className="size-3.5" />}
                      onClick={() => {
                        sendReminder(a.id, channel)
                        setCompose(false)
                        toast('Напоминание отправлено', `${channel === 'sms' ? 'SMS' : 'WhatsApp'} · ${clientTitle(c)}`, 'info')
                      }}
                    >
                      Отправить
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Действия по статусу ── */}
        {!finished &&
          (cancelMode ? (
            <div className="animate-rise rounded-xl border border-rose-500/30 bg-rose-500/[.04] p-3">
              <div className="mb-2 text-[13px] font-medium text-ink">
                {cancelMode === 'cancelled' ? 'Причина отмены' : 'Клиент не приехал'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(cancelMode === 'cancelled' ? CANCEL_REASONS : ['Не приехал без предупреждения', 'Не дозвонились', 'Сообщил, что опаздывает на день']).map((r) => (
                  <button
                    key={r}
                    onClick={() => change(cancelMode, cancelMode === 'cancelled' ? 'Запись отменена' : 'Отмечено: не приехал', r)}
                    className="h-7.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink-2 hover:border-rose-400 hover:text-rose-600"
                  >
                    {r}
                  </button>
                ))}
                <button onClick={() => setCancelMode(null)} className="h-7.5 px-2 text-xs text-muted hover:text-ink">
                  Назад
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {a.status === 'scheduled' && (
                <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => change('confirmed', 'Запись подтверждена')}>
                  Подтвердить
                </Button>
              )}
              {open && (
                <Button size="sm" onClick={() => change('arrived', 'Клиент приехал')}>
                  Клиент приехал
                </Button>
              )}
              {a.status === 'in_progress' && (
                <Button size="sm" onClick={() => change('done', 'Работы завершены')}>
                  Завершить
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setCancelMode('no_show')}>
                Не приехал
              </Button>
              <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setCancelMode('cancelled')}>
                Отменить
              </Button>
            </div>
          ))}

        {/* ── История ── */}
        {(a.history?.length ?? 0) > 0 && (
          <div>
            <button onClick={() => setShowHistory((x) => !x)} className="flex items-center gap-2 text-[13px] font-medium text-ink-2 hover:text-ink">
              <History className="size-3.5" /> История изменений · {a.history!.length}
              <ChevronDown className={cn('size-3.5 transition-transform', showHistory && 'rotate-180')} />
            </button>
            {showHistory && (
              <ol className="mt-2 ml-1.5 animate-rise space-y-2.5 border-l border-line pl-4">
                {[...a.history!].reverse().map((h, i) => (
                  <li key={i} className="relative">
                    <span className={cn('absolute top-1.5 -left-[21px] size-2 rounded-full ring-4 ring-surface', i === 0 ? 'bg-accent' : 'bg-line-strong')} />
                    <div className="text-[13px] text-ink">{h.text}</div>
                    <div className="text-xs text-muted">{fmtDateTime(h.at)}</div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

const Info = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-lg bg-surface-2 p-2.5">
    <div className="text-xs text-muted">{label}</div>
    <div className="mt-0.5 truncate font-medium text-ink">{value}</div>
  </div>
)
