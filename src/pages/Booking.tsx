/**
 * Публичная страница онлайн-записи (виджет для сайта / 2GIS / BMW Town).
 * Создаёт клиента, автомобиль и запись с источником «Онлайн-запись» в той же CRM.
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, ArrowRight, Car, Check, CircleAlert, Clock, MapPin, Phone, Wrench } from 'lucide-react'
import { useData } from '../store/data'
import { Button, Field, Input, Textarea } from '../components/ui/primitives'
import { addDaysISO, cn, diffDays, fmtDuration, fmtMoney, fmtWeekday, fmtWeekdayLong, formatPhone, matches, nWord, parseDate, timeToMin, todayISO } from '../lib/utils'
import { SERVICE_CATEGORIES } from '../lib/meta'
import { daySlots, nowMinutes, rankBays, workWindow } from '../lib/schedule'
import type { Appointment, ServiceCategory } from '../types'

const STEPS = ['Услуги', 'Автомобиль', 'Дата и время', 'Контакты']
const MAKES = ['BMW', 'Mercedes-Benz', 'Toyota', 'Lexus', 'Kia', 'Hyundai', 'Volkswagen', 'Другая']

export default function Booking() {
  const services = useData((s) => s.services)
  const workOrders = useData((s) => s.workOrders)
  const appointments = useData((s) => s.appointments)
  const clients = useData((s) => s.clients)
  const vehicles = useData((s) => s.vehicles)
  const settings = useData((s) => s.settings)
  const addClient = useData((s) => s.addClient)
  const addVehicle = useData((s) => s.addVehicle)
  const addAppointment = useData((s) => s.addAppointment)
  const ob = settings.onlineBooking

  const [step, setStep] = useState(0)
  const [cat, setCat] = useState<ServiceCategory | 'popular'>('popular')
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [car, setCar] = useState({ make: 'BMW', otherMake: '', model: '', year: '', plate: '' })
  const [date, setDate] = useState('')
  const [slot, setSlot] = useState<{ start: string; bayId: string } | null>(null)
  const [contact, setContact] = useState({ name: '', phone: '+7 ', comment: '', consent: true })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [created, setCreated] = useState<{ appt: Appointment; known: boolean } | null>(null)

  const popular = useMemo(() => {
    const m = new Map<string, number>()
    workOrders
      .filter((o) => o.status === 'closed' && diffDays(todayISO(), o.createdAt.slice(0, 10)) < 60)
      .forEach((o) => o.works.forEach((w) => w.serviceId && m.set(w.serviceId, (m.get(w.serviceId) ?? 0) + 1)))
    return services
      .filter((s) => s.active && !s.name.includes('Сезонное'))
      .sort((a, b) => (m.get(b.id) ?? 0) - (m.get(a.id) ?? 0))
      .slice(0, 8)
  }, [services, workOrders])

  const list = cat === 'popular' ? popular : services.filter((s) => s.active && s.category === cat)
  const selected = serviceIds.map((id) => services.find((s) => s.id === id)).filter((s) => !!s)
  const total = selected.reduce((s, x) => s + x.price, 0)
  const duration = Math.max(30, Math.ceil(selected.reduce((s, x) => s + x.durationMin, 0) / 30) * 30)
  const cats = [...new Set(selected.map((s) => s.category))]
  const bayIds = rankBays(settings.bays, cats).suitable.map((b) => b.id)
  const make = car.make === 'Другая' ? car.otherMake : car.make

  const today = todayISO()
  const days = Array.from({ length: ob.maxDaysAhead }, (_, i) => addDaysISO(today, i))
  const slotsFor = (d: string) =>
    daySlots({
      appointments,
      settings,
      date: d,
      durationMin: duration,
      bayIds,
      minStartMin: d === today ? nowMinutes() + ob.minLeadHours * 60 : undefined,
    })
  const slotMap = useMemo(
    () => new Map(days.map((d) => [d, slotsFor(d)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [appointments, settings, duration, bayIds.join(), step],
  )
  const daySlotsList = date ? slotMap.get(date) ?? [] : []

  const validate = (s: number) => {
    const e: Record<string, string> = {}
    if (s === 0 && !serviceIds.length) e.services = 'Выберите хотя бы одну услугу'
    if (s === 1) {
      if (!make.trim()) e.make = 'Укажите марку'
      if (!car.model.trim()) e.model = 'Укажите модель'
    }
    if (s === 2 && !slot) e.slot = 'Выберите дату и время'
    if (s === 3) {
      if (!contact.name.trim()) e.name = 'Как к вам обращаться?'
      if (contact.phone.replace(/\D/g, '').length < 11) e.phone = 'Телефон в формате +7 7XX XXX XX XX'
      if (!contact.consent) e.consent = 'Нужно согласие на обработку данных'
    }
    setErrors(e)
    return !Object.keys(e).length
  }

  const next = () => {
    if (!validate(step)) return
    if (step === 1 && !date) {
      const first = days.find((d) => (slotMap.get(d) ?? []).length)
      if (first) setDate(first)
    }
    if (step < 3) return setStep(step + 1)
    submit()
  }

  const submit = () => {
    // Слот могли занять, пока клиент заполнял контакты
    const fresh = slotsFor(date)
    const still = fresh.find((s) => s.start === slot!.start)
    if (!still) {
      setSlot(null)
      setStep(2)
      setErrors({ slot: 'Это время только что заняли — выберите другое, пожалуйста' })
      return
    }
    const digits = contact.phone.replace(/\D/g, '').replace(/^8/, '7')
    let client = clients.find((c) => c.phone.replace(/\D/g, '') === digits)
    const known = !!client
    if (!client)
      client = addClient({
        type: 'individual',
        name: contact.name.trim(),
        phone: formatPhone(contact.phone),
        source: 'Сайт',
        status: 'active',
        tags: [],
        discount: 0,
        bonus: 0,
        consentSms: contact.consent,
      })
    const plate = car.plate.toUpperCase().replace(/\s+/g, ' ').trim()
    let vehicle = vehicles.find(
      (v) => v.clientId === client!.id && ((plate && v.plate.replace(/\s/g, '') === plate.replace(/\s/g, '')) || matches(car.model, v.model)),
    )
    if (!vehicle)
      vehicle = addVehicle({
        clientId: client.id,
        make: make.trim(),
        model: car.model.trim(),
        year: Number(car.year) || new Date().getFullYear(),
        vin: '',
        plate,
        color: '—',
        mileage: 0,
        engine: '—',
        fuel: 'Бензин',
        transmission: 'АКПП',
      })
    const appt = addAppointment({
      clientId: client.id,
      vehicleId: vehicle.id,
      date,
      start: still.start,
      durationMin: duration,
      serviceIds,
      bayId: still.bayId,
      status: ob.autoConfirm ? 'confirmed' : 'scheduled',
      source: 'online',
      comment: contact.comment.trim() || undefined,
    })
    setCreated({ appt, known })
    setStep(4)
  }

  const reset = () => {
    setStep(0)
    setServiceIds([])
    setDate('')
    setSlot(null)
    setCreated(null)
    setCar({ make: 'BMW', otherMake: '', model: '', year: '', plate: '' })
    setContact({ name: '', phone: '+7 ', comment: '', consent: true })
  }

  const wh = settings.workHours.find((d) => d.enabled)
  const sat = settings.workHours.find((d) => d.day === 6)

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-3 px-4">
          <div className="flex size-9 items-center justify-center rounded-[10px] bg-accent">
            <svg viewBox="0 0 24 24" className="size-5" fill="none">
              <path d="M4.5 18 10.6 5h2.8L19.5 18h-3.1l-1.3-3H8.9l-1.3 3H4.5Zm5.5-5.6h4L12 7.8l-2 4.6Z" fill="white" />
            </svg>
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate font-display text-[15px] font-semibold text-ink">{settings.company.name}</div>
            <div className="text-xs text-muted">Онлайн-запись на сервис</div>
          </div>
          <div className="ml-auto hidden items-center gap-5 text-[13px] text-ink-2 md:flex">
            <span className="flex items-center gap-1.5"><MapPin className="size-4 text-muted" /> {settings.company.city}, {settings.company.address}</span>
            <span className="num flex items-center gap-1.5"><Phone className="size-4 text-muted" /> {settings.company.phone}</span>
          </div>
        </div>
      </header>

      {!ob.enabled ? (
        <div className="mx-auto max-w-lg px-4 py-24 text-center">
          <CircleAlert className="mx-auto size-8 text-muted" />
          <h1 className="mt-4 font-display text-xl font-semibold text-ink">Онлайн-запись временно недоступна</h1>
          <p className="mt-2 text-sm text-muted">Позвоните нам: {settings.company.phone}</p>
        </div>
      ) : step === 4 && created ? (
        <Success created={created} onAgain={reset} />
      ) : (
        <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="min-w-0">
            <h1 className="font-display text-2xl leading-tight font-semibold tracking-tight text-ink sm:text-[30px]">
              Запишитесь на сервис <span className="text-accent">за минуту</span>
            </h1>
            <p className="mt-2 text-sm text-muted">Выберите услуги и удобное время — мы подтвердим запись и напомним о визите.</p>

            <ol className="mt-6 flex gap-1.5">
              {STEPS.map((s, i) => (
                <li key={s} className="flex-1">
                  <button
                    disabled={i > step}
                    onClick={() => i < step && setStep(i)}
                    className={cn('h-1.5 w-full rounded-full transition-colors', i <= step ? 'bg-accent' : 'bg-line')}
                    aria-label={s}
                  />
                  <span className={cn('mt-1.5 hidden text-xs sm:block', i === step ? 'font-medium text-ink' : 'text-muted')}>
                    {i + 1}. {s}
                  </span>
                </li>
              ))}
            </ol>

            <div key={step} className="mt-6 animate-rise rounded-2xl border border-line bg-surface p-4 sm:p-6">
              {step === 0 && (
                <>
                  <h2 className="text-base font-semibold text-ink">Что нужно сделать?</h2>
                  <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                    {(['popular', ...SERVICE_CATEGORIES] as const).map((c) => (
                      <button
                        key={c}
                        onClick={() => setCat(c)}
                        className={cn(
                          'h-8 shrink-0 rounded-full border px-3 text-[13px] font-medium transition-colors',
                          cat === c ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-2 hover:border-line-strong',
                        )}
                      >
                        {c === 'popular' ? 'Популярное' : c}
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {list.map((s) => {
                      const on = serviceIds.includes(s.id)
                      return (
                        <button
                          key={s.id}
                          onClick={() => setServiceIds(on ? serviceIds.filter((x) => x !== s.id) : [...serviceIds, s.id])}
                          className={cn(
                            'flex items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                            on ? 'border-accent bg-accent/[.05] ring-3 ring-accent/10' : 'border-line hover:border-line-strong',
                          )}
                        >
                          <span className={cn('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-accent bg-accent text-white' : 'border-line-strong')}>
                            {on && <Check className="size-3.5" strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-ink">{s.name}</span>
                            <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                              <Clock className="size-3" /> {fmtDuration(s.durationMin)} · от <b className="num font-semibold text-ink-2">{fmtMoney(s.price)}</b>
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {errors.services && <p className="mt-3 text-sm text-rose-600">{errors.services}</p>}
                </>
              )}

              {step === 1 && (
                <>
                  <h2 className="text-base font-semibold text-ink">Ваш автомобиль</h2>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {MAKES.map((m) => (
                      <button
                        key={m}
                        onClick={() => setCar({ ...car, make: m })}
                        className={cn(
                          'h-9 rounded-lg border px-3.5 text-sm font-medium transition-colors',
                          car.make === m ? 'border-accent bg-accent/[.06] text-accent-ink' : 'border-line text-ink-2 hover:border-line-strong',
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-6">
                    {car.make === 'Другая' && (
                      <Field label="Марка" required error={errors.make} className="sm:col-span-6">
                        <Input value={car.otherMake} onChange={(e) => setCar({ ...car, otherMake: e.target.value })} placeholder="Например, Audi" />
                      </Field>
                    )}
                    <Field label="Модель" required error={errors.model} className="sm:col-span-4">
                      <Input value={car.model} onChange={(e) => setCar({ ...car, model: e.target.value })} placeholder={car.make === 'BMW' ? 'X5, 530i, X3…' : 'Модель'} autoFocus />
                    </Field>
                    <Field label="Год" className="sm:col-span-2">
                      <Input value={car.year} onChange={(e) => setCar({ ...car, year: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="2021" inputMode="numeric" />
                    </Field>
                    <Field label="Госномер" hint="Если вы уже были у нас — по номеру мы найдём историю обслуживания" className="sm:col-span-6">
                      <Input value={car.plate} onChange={(e) => setCar({ ...car, plate: e.target.value })} placeholder="777 ABC 02" className="font-mono uppercase" />
                    </Field>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <h2 className="text-base font-semibold text-ink">Когда удобно приехать?</h2>
                  <p className="mt-1 text-[13px] text-muted">Длительность работ ≈ {fmtDuration(duration)}. Показаны только свободные окна.</p>
                  <div className="-mx-4 mt-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
                    <div className="flex min-w-max gap-1.5">
                      {days.map((d) => {
                        const n = (slotMap.get(d) ?? []).length
                        const closed = !workWindow(settings, d)
                        return (
                          <button
                            key={d}
                            disabled={!n}
                            onClick={() => (setDate(d), setSlot(null))}
                            className={cn(
                              'flex w-[68px] flex-col items-center rounded-xl border py-2 transition-colors disabled:opacity-40',
                              date === d ? 'border-accent bg-accent text-white' : 'border-line hover:border-line-strong',
                            )}
                          >
                            <span className={cn('text-[11px] uppercase', date === d ? 'text-white/80' : 'text-muted')}>{d === today ? 'сег.' : fmtWeekday(d)}</span>
                            <span className="num font-display text-lg font-semibold">{parseDate(d).getDate()}</span>
                            <span className={cn('text-[10.5px]', date === d ? 'text-white/80' : 'text-muted')}>{closed ? 'выходной' : n ? `${n} окон` : 'нет мест'}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  {date && (
                    <div className="mt-4 space-y-4">
                      {[
                        ['Утро', 0, 12 * 60],
                        ['День', 12 * 60, 16 * 60],
                        ['Вечер', 16 * 60, 24 * 60],
                      ].map(([label, from, to]) => {
                        const part = daySlotsList.filter((s) => timeToMin(s.start) >= (from as number) && timeToMin(s.start) < (to as number))
                        if (!part.length) return null
                        return (
                          <div key={label as string}>
                            <div className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">{label}</div>
                            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                              {part.map((s) => (
                                <button
                                  key={s.start}
                                  onClick={() => setSlot(s)}
                                  className={cn(
                                    'num h-10 rounded-lg border font-mono text-sm font-medium transition-colors',
                                    slot?.start === s.start ? 'border-accent bg-accent text-white' : 'border-line text-ink hover:border-accent/60',
                                  )}
                                >
                                  {s.start}
                                </button>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                      {!daySlotsList.length && <p className="text-sm text-muted">На этот день свободных окон нет.</p>}
                    </div>
                  )}
                  {errors.slot && <p className="mt-3 text-sm text-rose-600">{errors.slot}</p>}
                </>
              )}

              {step === 3 && (
                <>
                  <h2 className="text-base font-semibold text-ink">Как с вами связаться?</h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Field label="Имя" required error={errors.name}>
                      <Input value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} placeholder="Ваше имя" autoFocus />
                    </Field>
                    <Field label="Телефон" required error={errors.phone} hint="Пришлём подтверждение в WhatsApp">
                      <Input value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} inputMode="tel" />
                    </Field>
                    <Field label="Комментарий" className="sm:col-span-2">
                      <Textarea value={contact.comment} onChange={(e) => setContact({ ...contact, comment: e.target.value })} placeholder="Опишите проблему или пожелания" />
                    </Field>
                  </div>
                  <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[13px] text-ink-2">
                    <input
                      type="checkbox"
                      checked={contact.consent}
                      onChange={(e) => setContact({ ...contact, consent: e.target.checked })}
                      className="mt-0.5 size-4 accent-[var(--color-accent)]"
                    />
                    Согласен на обработку персональных данных и получение уведомлений о записи
                  </label>
                  {errors.consent && <p className="mt-1 text-xs text-rose-600">{errors.consent}</p>}
                </>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              {step > 0 ? (
                <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => setStep(step - 1)}>
                  Назад
                </Button>
              ) : (
                <span />
              )}
              <Button variant="primary" onClick={next} className="h-11 px-5 text-[15px]">
                {step === 3 ? 'Записаться' : 'Далее'} <ArrowRight className="size-4" />
              </Button>
            </div>
          </section>

          <aside className="lg:sticky lg:top-6 lg:self-start">
            <div className="overflow-hidden rounded-2xl border border-graphite-line bg-graphite text-white">
              <div className="p-5">
                <div className="text-xs tracking-wide text-white/50 uppercase">Ваша запись</div>
                {selected.length === 0 ? (
                  <p className="mt-3 text-sm text-white/50">Выберите услуги — здесь появится стоимость и время.</p>
                ) : (
                  <ul className="mt-3 space-y-2 text-sm">
                    {selected.map((s) => (
                      <li key={s.id} className="flex justify-between gap-3">
                        <span className="text-white/80">{s.name}</span>
                        <span className="num shrink-0">{fmtMoney(s.price)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-[13px] text-white/70">
                  <div className="flex items-center gap-2"><Wrench className="size-4 text-white/40" /> {selected.length ? `${nWord(selected.length, 'услуга', 'услуги', 'услуг')} · ≈ ${fmtDuration(duration)}` : '—'}</div>
                  <div className="flex items-center gap-2"><Car className="size-4 text-white/40" /> {car.model ? `${make} ${car.model}` : '—'}</div>
                  <div className="flex items-center gap-2">
                    <Clock className="size-4 text-white/40" />
                    <span className="inline-block first-letter:uppercase">{date && slot ? `${fmtWeekdayLong(date)}, ${slot.start}` : '—'}</span>
                  </div>
                </div>
              </div>
              <div className="border-t border-white/10 bg-white/[.03] px-5 py-4">
                <div className="text-xs text-white/50">Предварительная стоимость работ</div>
                <div className="num mt-1 font-display text-2xl font-semibold">{fmtMoney(total)}</div>
                <div className="mt-1 text-xs text-white/40">Запчасти оцениваются после диагностики</div>
              </div>
            </div>
            <div className="mt-3 space-y-1 px-1 text-xs text-muted">
              <div>Пн–Пт {wh?.open}–{wh?.close}{sat?.enabled ? ` · Сб ${sat.open}–${sat.close}` : ''}</div>
              <div className="md:hidden">{settings.company.city}, {settings.company.address} · {settings.company.phone}</div>
            </div>
          </aside>
        </main>
      )}

      <footer className="mx-auto max-w-5xl px-4 pb-8 text-center text-xs text-muted">
        Демонстрационная страница онлайн-записи. Запись сохраняется в CRM этого браузера ·{' '}
        <Link to="/appointments" className="font-medium text-accent-ink hover:underline">
          перейти в CRM
        </Link>
      </footer>
    </div>
  )
}

function Success({ created, onAgain }: { created: { appt: Appointment; known: boolean }; onAgain: () => void }) {
  const services = useData((s) => s.services)
  const settings = useData((s) => s.settings)
  const { appt, known } = created
  const end = timeToMin(appt.start) + appt.durationMin
  return (
    <main className="mx-auto max-w-xl animate-rise px-4 py-12 text-center sm:py-16">
      <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600">
        <Check className="size-8" strokeWidth={2.5} />
      </div>
      <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight text-ink">
        {appt.status === 'confirmed' ? 'Вы записаны!' : 'Заявка принята!'}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {appt.status === 'confirmed'
          ? 'Напомним о визите накануне.'
          : 'Администратор подтвердит запись в ближайшее время и пришлёт сообщение в WhatsApp.'}
        {known && ' Мы нашли вас в базе — запись привязана к вашей карточке.'}
      </p>
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 text-left text-sm">
        <div className="font-semibold text-ink first-letter:uppercase">
          {fmtWeekdayLong(appt.date)}, {appt.start}–{String(Math.floor(end / 60)).padStart(2, '0')}:{String(end % 60).padStart(2, '0')}
        </div>
        <div className="mt-1 text-muted">{settings.company.city}, {settings.company.address}</div>
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-ink-2">
          {appt.serviceIds.map((id) => (
            <li key={id}>· {services.find((s) => s.id === id)?.name}</li>
          ))}
        </ul>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={onAgain}>Записаться ещё</Button>
        <Link to={`/appointments?date=${appt.date}&focus=${appt.id}`}>
          <Button variant="primary">Открыть в CRM (демо)</Button>
        </Link>
      </div>
    </main>
  )
}
