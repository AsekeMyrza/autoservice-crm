import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Phone,
  Send,
  X,
} from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useLookups, vehicleTitle, clientTitle } from '../store/selectors'
import { Avatar, Badge, Button, Card, DOT, EDGE, PageHeader, Plate, SearchInput, Segmented, Select } from '../components/ui/primitives'
import { Menu, MenuItem } from '../components/ui/overlays'
import {
  addDays,
  addDaysISO,
  cap,
  cn,
  fmtDateTime,
  fmtDuration,
  fmtMoneyShort,
  fmtMonth,
  fmtRelDay,
  fmtWeekday,
  fmtWeekdayLong,
  matches,
  minToTime,
  nWord,
  parseDate,
  startOfWeek,
  timeToMin,
  toISODate,
  todayISO,
} from '../lib/utils'
import { APPT_SOURCE, APPT_STATUS, ROLES } from '../lib/meta'
import { CANCEL_REASONS, findConflicts, isActiveAppt, isNewOnline, nowMinutes, workWindow } from '../lib/schedule'
import { SHIFT, shiftOf, shiftTime } from '../lib/staff'
import type { Appointment, AppointmentStatus, Settings } from '../types'

type View = 'day' | 'week' | 'list' | 'calls'
type Group = 'bay' | 'master'
type Lookups = ReturnType<typeof useLookups>
const TECH = ['mechanic', 'diagnostician', 'electrician', 'bodyman']
const LOCKED: AppointmentStatus[] = ['done', 'cancelled', 'no_show']

/** Раскладка пересекающихся событий по «дорожкам» */
function layoutLanes(items: Appointment[]) {
  const sorted = [...items].sort((a, b) => timeToMin(a.start) - timeToMin(b.start) || b.durationMin - a.durationMin)
  const res = new Map<string, { lane: number; lanes: number }>()
  let cluster: Appointment[] = []
  let clusterEnd = -1
  let laneEnds: number[] = []
  const flush = () => {
    const lanes = laneEnds.length || 1
    cluster.forEach((a) => (res.get(a.id)!.lanes = lanes))
    cluster = []
    laneEnds = []
  }
  for (const a of sorted) {
    const s = timeToMin(a.start)
    const e = s + a.durationMin
    if (s >= clusterEnd) flush()
    let lane = laneEnds.findIndex((end) => end <= s)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(e)
    } else laneEnds[lane] = e
    res.set(a.id, { lane, lanes: 1 })
    cluster.push(a)
    clusterEnd = Math.max(clusterEnd, e)
  }
  flush()
  return res
}

const nextWorkDay = (settings: Settings, from: string) => {
  for (let i = 1; i <= 7; i++) {
    const d = addDaysISO(from, i)
    if (workWindow(settings, d)) return d
  }
  return addDaysISO(from, 1)
}

const apptPrice = (a: Appointment, L: Lookups) => a.serviceIds.reduce((s, id) => s + (L.service.get(id)?.price ?? 0), 0)

export default function Appointments() {
  const appointments = useData((s) => s.appointments)
  const employees = useData((s) => s.employees)
  const settings = useData((s) => s.settings)
  const reschedule = useData((s) => s.rescheduleAppointment)
  const schedule = useData((s) => s.schedule)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const L = useLookups()
  const [params, setParams] = useSearchParams()

  const [view, setViewState] = useState<View>('day')
  const [cursor, setCursor] = useState(todayISO())
  const [group, setGroup] = useState<Group>('bay')
  const [master, setMaster] = useState('all')
  const [hideCancelled, setHideCancelled] = useState(true)
  const [q, setQ] = useState('')
  const [dragging, setDragging] = useState(false)
  const grab = useRef<{ id: string; offset: number } | null>(null)

  const setView = (v: View) => {
    if (v === 'calls' && cursor <= todayISO()) setCursor(nextWorkDay(settings, todayISO()))
    setViewState(v)
  }

  // Параметры из ссылок: ?view=calls, ?date=YYYY-MM-DD, ?focus=<id записи>
  useEffect(() => {
    if (!params.toString()) return
    const v = params.get('view') as View | null
    const d = params.get('date')
    const f = params.get('focus')
    if (d) setCursor(d)
    if (v) v === 'calls' && !d ? setView('calls') : setViewState(v)
    if (f) openModal({ type: 'appointmentView', id: f })
    setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  // ─────────── Геометрия сетки ───────────
  const bays = settings.bays.filter((b) => b.active)
  const enabledDays = settings.workHours.filter((d) => d.enabled)
  const gridStart = Math.floor(Math.min(9 * 60, ...enabledDays.map((d) => timeToMin(d.open))) / 60) * 60
  const gridEnd = Math.ceil(Math.max(20 * 60, ...enabledDays.map((d) => timeToMin(d.close))) / 60) * 60
  const hours = Array.from({ length: (gridEnd - gridStart) / 60 }, (_, i) => gridStart + i * 60)
  const HOUR = view === 'day' ? 76 : 60

  const weekStart = toISODate(startOfWeek(parseDate(cursor)))
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i))

  const matchQ = (a: Appointment) => {
    if (!q) return true
    const c = L.client.get(a.clientId)
    const v = L.vehicle.get(a.vehicleId)
    return matches(q, c?.name, c?.company, c?.phone, v?.plate, v?.make, v?.model, `${v?.make} ${v?.model}`)
  }

  const visible = useMemo(
    () => appointments.filter((a) => (master === 'all' || a.employeeId === master) && (!hideCancelled || isActiveAppt(a))),
    [appointments, master, hideCancelled],
  )
  const dayItems = visible.filter((a) => a.date === cursor)
  const weekItems = visible.filter((a) => a.date >= weekDays[0] && a.date <= weekDays[6])

  const stats = useMemo(() => {
    const items = appointments.filter((a) => (view === 'day' ? a.date === cursor : a.date >= weekDays[0] && a.date <= weekDays[6]))
    const m = new Map<AppointmentStatus, number>()
    items.forEach((a) => m.set(a.status, (m.get(a.status) ?? 0) + 1))
    const revenue = items.filter(isActiveAppt).reduce((s, a) => s + apptPrice(a, L), 0)
    return { total: items.length, m, revenue }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, cursor, view, L])

  const masters = employees.filter((e) => TECH.includes(e.role))
  const callsCount = useMemo(() => {
    const d = nextWorkDay(settings, todayISO())
    return appointments.filter((a) => a.date === d && a.status === 'scheduled').length
  }, [appointments, settings])

  // ─────────── Перенос и изменение длительности ───────────
  const describe = (a: Appointment) => `${clientTitle(L.client.get(a.clientId))}, ${a.start}`

  const tryMove = (id: string, date: string, startMin: number, target: { bayId?: string; employeeId?: string | null }) => {
    const a = appointments.find((x) => x.id === id)
    if (!a) return
    if (LOCKED.includes(a.status)) return toast('Запись нельзя перенести', `Статус «${APPT_STATUS[a.status].label}»`, 'error')
    const start = minToTime(Math.max(gridStart, Math.min(gridEnd - a.durationMin, startMin)))
    const bayId = target.bayId ?? a.bayId
    const employeeId = target.employeeId === undefined ? a.employeeId : target.employeeId || undefined
    const c = findConflicts(appointments, { date, start, durationMin: a.durationMin, bayId, employeeId, excludeId: id })
    if (c.bay.length) return toast('Пост занят', `${settings.bays.find((b) => b.id === bayId)?.name}: ${describe(c.bay[0])}`, 'error')
    if (c.master.length) return toast('Мастер занят', `${L.employee.get(employeeId!)?.name}: ${describe(c.master[0])}`, 'error')
    if (!workWindow(settings, date)) return toast('Выходной день', 'По графику автосервис не работает', 'error')
    reschedule(id, { date, start, bayId, employeeId })
    toast('Запись перенесена', `${fmtWeekdayLong(date)}, ${start} · ${settings.bays.find((b) => b.id === bayId)?.name}`)
  }

  const tryResize = (id: string, durationMin: number) => {
    const a = appointments.find((x) => x.id === id)
    if (!a) return
    if (timeToMin(a.start) + durationMin > gridEnd) return toast('Выходит за рабочий день', undefined, 'error')
    const c = findConflicts(appointments, { date: a.date, start: a.start, durationMin, bayId: a.bayId, employeeId: a.employeeId, excludeId: id })
    if (c.bay.length) return toast('Наложение на посту', describe(c.bay[0]), 'error')
    reschedule(id, { durationMin })
    toast('Длительность изменена', `${describe(a)} · ${fmtDuration(durationMin)}`)
  }

  const onDropAt = (e: DragEvent, yPx: number, date: string, target: { bayId?: string; employeeId?: string | null }) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain') || grab.current?.id
    const offset = grab.current?.offset ?? 0
    grab.current = null
    setDragging(false)
    if (!id) return
    tryMove(id, date, gridStart + Math.round((yPx - offset) / (HOUR / 2)) * 30, target)
  }

  const step = (dir: number) => setCursor((c) => addDaysISO(c, view === 'week' || view === 'list' ? dir * 7 : dir))

  const title =
    view === 'day' || view === 'calls'
      ? cap(fmtWeekdayLong(cursor))
      : `${parseDate(weekDays[0]).getDate()} – ${new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(parseDate(weekDays[6]))}`

  // ─────────── Колонки дня ───────────
  const dayWin = workWindow(settings, cursor)
  const capacity = dayWin ? dayWin.close - dayWin.open : 0
  const load = (items: Appointment[]) =>
    capacity ? Math.min(100, Math.round((items.reduce((s, a) => s + a.durationMin, 0) / capacity) * 100)) : 0
  const dayColumns: { key: string; title: ReactNode; sub: string; items: Appointment[]; target: { bayId?: string; employeeId?: string | null } }[] =
    group === 'bay'
      ? bays.map((b) => ({ key: b.id, title: b.name, sub: b.type, items: dayItems.filter((a) => a.bayId === b.id), target: { bayId: b.id } }))
      : [
          ...masters
            .filter((m) => (SHIFT[shiftOf(schedule, m.id, cursor)].work || dayItems.some((a) => a.employeeId === m.id)) && (master === 'all' || m.id === master))
            .map((m) => ({
              key: m.id,
              title: (
                <span className="flex items-center gap-2">
                  <Avatar name={m.name} size={20} /> {m.name.split(' ')[0]} {m.name.split(' ')[1]?.[0]}.
                </span>
              ),
              sub: SHIFT[shiftOf(schedule, m.id, cursor)].work
                ? `${ROLES[m.role].label} · ${shiftTime(shiftOf(schedule, m.id, cursor), settings, cursor)}`
                : `Не в смене: ${SHIFT[shiftOf(schedule, m.id, cursor)].label.toLowerCase()}`,
              items: dayItems.filter((a) => a.employeeId === m.id),
              target: { employeeId: m.id },
            })),
          ...(dayItems.some((a) => !a.employeeId)
            ? [{ key: 'none', title: 'Без исполнителя', sub: 'Назначьте мастера', items: dayItems.filter((a) => !a.employeeId), target: { employeeId: null } }]
            : []),
        ]

  const eventSub = (a: Appointment) =>
    group === 'bay' || view === 'week'
      ? (a.employeeId ? L.employee.get(a.employeeId)?.name.split(' ')[0] : undefined)
      : settings.bays.find((b) => b.id === a.bayId)?.name

  const renderEvents = (items: Appointment[], detailed: boolean) => {
    const lanes = layoutLanes(items)
    return items.map((a) => (
      <EventBlock
        key={a.id}
        a={a}
        HOUR={HOUR}
        gridStart={gridStart}
        lane={lanes.get(a.id)!}
        detailed={detailed}
        sub={eventSub(a)}
        dim={!!q && !matchQ(a)}
        highlight={!!q && matchQ(a)}
        L={L}
        onGrab={(id, offset) => {
          grab.current = { id, offset }
          setDragging(true)
        }}
        onDragEnd={() => setDragging(false)}
        onOpen={() => openModal({ type: 'appointmentView', id: a.id })}
        onResize={(d) => tryResize(a.id, d)}
      />
    ))
  }

  return (
    <div>
      <PageHeader
        title="Записи"
        subtitle="Выделите интервал — новая запись · перетащите — перенос · потяните за нижний край — длительность"
        actions={
          <>
            <a href="/booking" target="_blank" rel="noreferrer">
              <Button icon={<Globe className="size-4" />}>Онлайн-запись</Button>
            </a>
            <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => openModal({ type: 'appointment', date: cursor })}>
              Новая запись
            </Button>
          </>
        }
      />

      <Card className="animate-rise overflow-clip">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-line p-4 2xl:flex-row 2xl:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => setCursor(view === 'calls' ? nextWorkDay(settings, todayISO()) : todayISO())}>
              {view === 'calls' ? 'Завтра' : 'Сегодня'}
            </Button>
            <div className="flex">
              <button onClick={() => step(-1)} className="rounded-l-lg border border-line p-1.5 text-ink-2 hover:bg-surface-3" aria-label="Назад">
                <ChevronLeft className="size-4" />
              </button>
              <button onClick={() => step(1)} className="-ml-px rounded-r-lg border border-line p-1.5 text-ink-2 hover:bg-surface-3" aria-label="Вперёд">
                <ChevronRight className="size-4" />
              </button>
            </div>
            <Menu
              align="left"
              width="w-72"
              trigger={({ toggle }) => (
                <button onClick={toggle} className="flex items-center gap-2 rounded-lg px-2 py-1 font-display text-[15px] font-semibold text-ink first-letter:uppercase hover:bg-surface-3 sm:text-base">
                  {title}
                  <CalendarDays className="size-4 text-muted" />
                </button>
              )}
            >
              {(close) => <MiniCalendar value={cursor} onChange={(d) => (setCursor(d), close())} appointments={appointments} />}
            </Menu>
          </div>
          <div className="flex flex-wrap items-center gap-2 2xl:ml-auto">
            <SearchInput value={q} onChange={setQ} placeholder="Клиент, телефон, госномер" className="w-full sm:w-60 [&_input]:h-8.5" />
            <Select value={master} onChange={(e) => setMaster(e.target.value)} className="h-8.5 w-auto min-w-40 text-[13px]">
              <option value="all">Все мастера</option>
              {masters.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
            {view === 'day' && (
              <Segmented<Group>
                size="sm"
                value={group}
                onChange={setGroup}
                options={[
                  { value: 'bay', label: 'Посты' },
                  { value: 'master', label: 'Мастера' },
                ]}
              />
            )}
            <label className="flex h-8.5 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-[13px] text-ink-2 select-none">
              <input type="checkbox" checked={!hideCancelled} onChange={(e) => setHideCancelled(!e.target.checked)} className="accent-[var(--color-accent)]" />
              Отменённые
            </label>
            <Segmented<View>
              value={view}
              onChange={setView}
              options={[
                { value: 'day', label: 'День' },
                { value: 'week', label: 'Неделя' },
                { value: 'list', label: 'Список' },
                { value: 'calls', label: 'Обзвон', count: callsCount || undefined },
              ]}
            />
          </div>
        </div>

        {/* Summary strip */}
        {view !== 'calls' && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-line bg-surface-2 px-4 py-2.5 text-[12.5px]">
            <span className="font-medium text-ink">
              {nWord(stats.total, 'запись', 'записи', 'записей')} {view === 'day' ? 'на день' : 'за неделю'}
            </span>
            {(Object.keys(APPT_STATUS) as AppointmentStatus[]).map((s) =>
              stats.m.get(s) ? (
                <span key={s} className="inline-flex items-center gap-1.5 text-ink-2">
                  <span className={cn('size-2 rounded-full', DOT[APPT_STATUS[s].tone])} />
                  {APPT_STATUS[s].label} <b className="num font-semibold text-ink">{stats.m.get(s)}</b>
                </span>
              ) : null,
            )}
            <span className="text-ink-2 sm:ml-auto">
              Ожидаемая выручка по услугам: <b className="num font-semibold text-ink">{fmtMoneyShort(stats.revenue)}</b>
            </span>
          </div>
        )}

        {view === 'day' && (
          <TimeGrid hours={hours} HOUR={HOUR} gridStart={gridStart} cols={Math.max(1, dayColumns.length)} scrollKey={`day-${cursor}-${group}`}>
            <div className="sticky top-0 z-30 col-span-full grid grid-cols-subgrid border-b border-line bg-surface/95 backdrop-blur">
              <div />
              {dayColumns.map((c) => {
                const pct = load(c.items.filter(isActiveAppt))
                return (
                  <div key={c.key} className="min-w-0 border-l border-line px-3 py-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold text-ink">{c.title}</span>
                      <span className="num shrink-0 text-[11px] text-muted">{pct}%</span>
                    </div>
                    <div className="truncate text-[11.5px] text-muted">{c.sub}</div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-3">
                      <div className={cn('h-full rounded-full', pct >= 85 ? 'bg-accent' : 'bg-series-1')} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
            {dayColumns.map((c) => (
              <Column
                key={c.key}
                hours={hours}
                HOUR={HOUR}
                gridStart={gridStart}
                gridEnd={gridEnd}
                win={dayWin}
                showNow={cursor === todayISO()}
                dragging={dragging}
                onDropAt={(e, y) => onDropAt(e, y, cursor, c.target)}
                onCreate={(start, dur) =>
                  openModal({
                    type: 'appointment',
                    date: cursor,
                    start: minToTime(start),
                    durationMin: dur,
                    bayId: c.target.bayId,
                    employeeId: c.target.employeeId ?? undefined,
                  })
                }
              >
                {renderEvents(c.items, true)}
              </Column>
            ))}
          </TimeGrid>
        )}

        {view === 'week' && (
          <TimeGrid hours={hours} HOUR={HOUR} gridStart={gridStart} cols={7} scrollKey={`week-${weekStart}`}>
            <div className="sticky top-0 z-30 col-span-full grid grid-cols-subgrid border-b border-line bg-surface/95 backdrop-blur">
              <div />
              {weekDays.map((d) => {
                const isToday = d === todayISO()
                const n = weekItems.filter((a) => a.date === d).length
                return (
                  <button key={d} onClick={() => (setCursor(d), setView('day'))} className="border-l border-line px-2 py-2.5 text-left hover:bg-surface-2">
                    <div className="text-[11px] font-medium tracking-wide text-muted uppercase">{fmtWeekday(d)}</div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <span className={cn('num flex size-7 items-center justify-center rounded-full font-display text-[15px] font-semibold', isToday ? 'bg-accent text-white' : 'text-ink')}>
                        {parseDate(d).getDate()}
                      </span>
                      {n > 0 && <span className="text-[11px] text-muted">{n} зап.</span>}
                    </div>
                  </button>
                )
              })}
            </div>
            {weekDays.map((d) => (
              <Column
                key={d}
                hours={hours}
                HOUR={HOUR}
                gridStart={gridStart}
                gridEnd={gridEnd}
                win={workWindow(settings, d)}
                showNow={d === todayISO()}
                dragging={dragging}
                onDropAt={(e, y) => onDropAt(e, y, d, {})}
                onCreate={(start, dur) => openModal({ type: 'appointment', date: d, start: minToTime(start), durationMin: dur })}
              >
                {renderEvents(weekItems.filter((a) => a.date === d), false)}
              </Column>
            ))}
          </TimeGrid>
        )}

        {view === 'list' && <ListView days={weekDays} items={weekItems.filter(matchQ)} L={L} settings={settings} />}
        {view === 'calls' && <CallsView date={cursor} matchQ={matchQ} L={L} />}
      </Card>
    </div>
  )
}

// ─────────── Сетка времени ───────────
function TimeGrid({
  hours,
  HOUR,
  gridStart,
  cols,
  scrollKey,
  children,
}: {
  hours: number[]
  HOUR: number
  gridStart: number
  cols: number
  scrollKey: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const target = Math.max(0, ((nowMinutes() - gridStart - 90) / 60) * HOUR)
    ref.current?.scrollTo({ top: target })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey])
  return (
    <div ref={ref} className="max-h-[calc(100dvh-260px)] min-h-[480px] overflow-auto">
      <div className="relative grid min-w-[860px]" style={{ gridTemplateColumns: `56px repeat(${cols}, minmax(136px, 1fr))` }}>
        {children}
        <div className="relative col-start-1 row-start-2" style={{ height: hours.length * HOUR }}>
          {hours.map((h, i) => (
            <div key={h} className="absolute right-2 -translate-y-1/2 font-mono text-[10.5px] text-muted" style={{ top: i * HOUR }}>
              {i === 0 ? '' : minToTime(h)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function useNowMinutes(active: boolean) {
  const [now, setNow] = useState(nowMinutes)
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(nowMinutes()), 60_000)
    return () => clearInterval(t)
  }, [active])
  return now
}

/** Колонка календаря: выделение интервала для новой записи, приём перетаскивания, нерабочее время */
function Column({
  hours,
  HOUR,
  gridStart,
  gridEnd,
  win,
  showNow,
  dragging,
  onCreate,
  onDropAt,
  children,
}: {
  hours: number[]
  HOUR: number
  gridStart: number
  gridEnd: number
  win: { open: number; close: number } | null
  showNow: boolean
  dragging: boolean
  onCreate: (start: number, durationMin: number) => void
  onDropAt: (e: DragEvent<HTMLDivElement>, yPx: number) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [over, setOver] = useState(false)
  const nowMin = useNowMinutes(showNow)
  const y = (m: number) => ((m - gridStart) / 60) * HOUR

  const minAt = (clientY: number) => {
    const r = ref.current!.getBoundingClientRect()
    return Math.max(gridStart, Math.min(gridEnd - 30, gridStart + Math.floor((clientY - r.top) / (HOUR / 2)) * 30))
  }
  const inWork = (m: number) => !!win && m >= win.open && m < win.close
  const onEvent = (t: EventTarget) => !!(t as HTMLElement).closest('[data-event]')

  const selStart = sel ? Math.min(sel.a, sel.b) : 0
  const selEnd = sel ? Math.max(sel.a, sel.b) + 30 : 0

  return (
    <div
      ref={ref}
      className={cn('relative row-start-2 touch-none border-l border-line select-none', !win && 'hatch', over && 'bg-accent/[.05]')}
      style={{ height: hours.length * HOUR }}
      onPointerDown={(e) => {
        if (!win || e.button !== 0 || onEvent(e.target)) return
        const m = minAt(e.clientY)
        if (!inWork(m)) return
        e.preventDefault()
        ref.current!.setPointerCapture(e.pointerId)
        setSel({ a: m, b: m })
        setHover(null)
      }}
      onPointerMove={(e) => {
        const m = minAt(e.clientY)
        if (sel) {
          const b = win ? Math.max(win.open, Math.min(win.close - 30, m)) : m
          if (b !== sel.b) setSel({ ...sel, b })
          return
        }
        const h = !dragging && !onEvent(e.target) && inWork(m) ? m : null
        if (h !== hover) setHover(h)
      }}
      onPointerUp={() => {
        if (!sel) return
        setSel(null)
        onCreate(selStart, selEnd - selStart)
      }}
      onPointerCancel={() => setSel(null)}
      onPointerLeave={() => setHover(null)}
      onDragOver={(e) => {
        e.preventDefault()
        if (!over) setOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false)
      }}
      onDrop={(e) => {
        setOver(false)
        onDropAt(e, e.clientY - ref.current!.getBoundingClientRect().top)
      }}
    >
      {hours.map((h, i) => (
        <div key={h} className="pointer-events-none absolute inset-x-0" style={{ top: i * HOUR, height: HOUR }}>
          <div className="absolute inset-x-0 top-0 border-t border-line" />
          <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line/60" />
        </div>
      ))}
      {win && win.open > gridStart && <div className="hatch pointer-events-none absolute inset-x-0 top-0" style={{ height: y(win.open) }} />}
      {win && win.close < gridEnd && <div className="hatch pointer-events-none absolute inset-x-0 bottom-0" style={{ top: y(win.close) }} />}

      {hover !== null && !sel && (
        <div className="pointer-events-none absolute inset-x-1 flex items-center justify-center rounded-md bg-accent/[.07] text-[11px] font-medium text-accent-ink" style={{ top: y(hover), height: HOUR / 2 }}>
          + {minToTime(hover)}
        </div>
      )}
      {sel && (
        <div
          className="pointer-events-none absolute inset-x-1 z-20 flex flex-col items-center justify-center rounded-md border-2 border-dashed border-accent bg-accent/12 text-[11.5px] font-semibold text-accent-ink"
          style={{ top: y(selStart), height: y(selEnd) - y(selStart) }}
        >
          <span className="num">{minToTime(selStart)}–{minToTime(selEnd)}</span>
          {selEnd - selStart > 30 && <span className="font-normal">{fmtDuration(selEnd - selStart)}</span>}
        </div>
      )}
      {showNow && nowMin >= gridStart && nowMin <= gridEnd && (
        <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: y(nowMin) }}>
          <div className="absolute -top-[4px] -left-[5px] size-[9px] rounded-full bg-accent" />
          <div className="h-[2px] bg-accent" />
        </div>
      )}
      {children}
    </div>
  )
}

/** Карточка записи в календаре: клик — открыть, перетаскивание — перенос, нижний край — длительность */
function EventBlock({
  a,
  HOUR,
  gridStart,
  lane,
  detailed,
  sub,
  dim,
  highlight,
  L,
  onGrab,
  onDragEnd,
  onOpen,
  onResize,
}: {
  a: Appointment
  HOUR: number
  gridStart: number
  lane: { lane: number; lanes: number }
  detailed: boolean
  sub?: string
  dim: boolean
  highlight: boolean
  L: Lookups
  onGrab: (id: string, offsetPx: number) => void
  onDragEnd: () => void
  onOpen: () => void
  onResize: (durationMin: number) => void
}) {
  const [resizeDur, setResizeDur] = useState<number | null>(null)
  const resizing = useRef(false)
  const suppressClick = useRef(false)
  const st = APPT_STATUS[a.status]
  const dur = resizeDur ?? a.durationMin
  const top = ((timeToMin(a.start) - gridStart) / 60) * HOUR
  const height = Math.max((dur / 60) * HOUR - 3, 22)
  const c = L.client.get(a.clientId)
  const v = L.vehicle.get(a.vehicleId)
  const compact = height < 44
  const w = 100 / lane.lanes
  const editable = !LOCKED.includes(a.status)
  const crossed = a.status === 'cancelled' || a.status === 'no_show'

  return (
    <div
      data-event
      role="button"
      tabIndex={0}
      draggable={editable}
      onDragStart={(e) => {
        if (resizing.current) return e.preventDefault()
        e.dataTransfer.setData('text/plain', a.id)
        e.dataTransfer.effectAllowed = 'move'
        onGrab(a.id, e.clientY - e.currentTarget.getBoundingClientRect().top)
      }}
      onDragEnd={onDragEnd}
      onClick={() => !suppressClick.current && onOpen()}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      title={`${a.start} · ${clientTitle(c)} · ${vehicleTitle(v)}`}
      className={cn(
        'group/ev absolute z-[5] flex flex-col overflow-hidden rounded-md border border-line border-l-[3px] bg-surface px-2 text-left shadow-[0_1px_2px_rgba(0,0,0,.06)] transition-[box-shadow,opacity] outline-none hover:z-20 hover:shadow-[0_8px_20px_-8px_rgba(0,0,0,.3)] focus-visible:ring-2 focus-visible:ring-accent',
        editable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        EDGE[st.tone],
        compact ? 'justify-center py-0.5' : 'py-1.5',
        a.status === 'done' && 'opacity-60',
        crossed && 'hatch opacity-60',
        a.status === 'in_progress' && 'bg-accent/[.05] ring-1 ring-accent/30',
        resizeDur !== null && 'z-30 ring-2 ring-accent',
        highlight && 'ring-2 ring-accent',
        dim && 'opacity-25',
      )}
      style={{ top: top + 1, height, left: `calc(${lane.lane * w}% + 3px)`, width: `calc(${w}% - 6px)` }}
    >
      <div className="flex items-center gap-1.5 text-[11px] leading-tight">
        <span className="num font-mono font-semibold text-ink">
          {a.start}
          {resizeDur !== null && `–${minToTime(timeToMin(a.start) + resizeDur)}`}
        </span>
        {compact ? (
          <span className="truncate font-medium text-ink">{clientTitle(c)}</span>
        ) : (
          <span className="truncate text-muted">{resizeDur !== null ? fmtDuration(resizeDur) : st.label}</span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-0.5 text-muted">
          {a.source === 'online' && <Globe className="size-3 text-sky-500" />}
          {a.reminderSentAt && <BellRing className="size-3" />}
          {a.confirmedAt && <Check className="size-3 text-emerald-500" strokeWidth={3} />}
        </span>
      </div>
      {!compact && (
        <>
          <div className={cn('mt-0.5 truncate text-[12.5px] leading-tight font-semibold text-ink', crossed && 'line-through')}>{clientTitle(c)}</div>
          <div className="truncate text-[11.5px] leading-tight text-ink-2">{vehicleTitle(v)}</div>
          {detailed && height > 88 && (
            <div className="mt-1 truncate text-[11px] leading-tight text-muted">{a.serviceIds.map((s) => L.service.get(s)?.name).join(' · ')}</div>
          )}
          {height > 104 && (
            <div className="mt-auto flex items-center justify-between gap-1 pt-1">
              {v && detailed ? <Plate value={v.plate} size="sm" /> : <span />}
              {sub && <span className="truncate text-[10.5px] text-muted">{sub}</span>}
            </div>
          )}
        </>
      )}
      {editable && (
        <div
          className="absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize touch-none items-end justify-center pb-[3px] opacity-0 transition-opacity group-hover/ev:opacity-100"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => {
            e.stopPropagation()
            e.preventDefault()
            resizing.current = true
            const el = e.currentTarget
            const startY = e.clientY
            const base = a.durationMin
            const calc = (cy: number) => Math.max(30, base + Math.round((cy - startY) / (HOUR / 2)) * 30)
            el.setPointerCapture(e.pointerId)
            const move = (ev: PointerEvent) => setResizeDur(calc(ev.clientY))
            const up = (ev: PointerEvent) => {
              el.removeEventListener('pointermove', move)
              el.removeEventListener('pointerup', up)
              const final = calc(ev.clientY)
              resizing.current = false
              suppressClick.current = true
              setTimeout(() => (suppressClick.current = false), 0)
              setResizeDur(null)
              if (final !== base) onResize(final)
            }
            el.addEventListener('pointermove', move)
            el.addEventListener('pointerup', up)
          }}
        >
          <span className="h-[3px] w-6 rounded-full bg-line-strong" />
        </div>
      )}
    </div>
  )
}

// ─────────── Список ───────────
function ListView({ days, items, L, settings }: { days: string[]; items: Appointment[]; L: Lookups; settings: Settings }) {
  const openModal = useUI((s) => s.openModal)
  return (
    <div className="divide-y divide-line">
      {days.map((d) => {
        const dayItems = items.filter((a) => a.date === d).sort((a, b) => a.start.localeCompare(b.start))
        if (!dayItems.length) return null
        return (
          <div key={d}>
            <div className="sticky top-16 z-10 flex items-center justify-between bg-surface-2/95 px-5 py-2 backdrop-blur">
              <span className="text-[13px] font-semibold text-ink">{cap(fmtWeekdayLong(d))}</span>
              <span className="text-xs text-muted">{nWord(dayItems.length, 'запись', 'записи', 'записей')}</span>
            </div>
            <ul className="divide-y divide-line">
              {dayItems.map((a) => {
                const v = L.vehicle.get(a.vehicleId)
                const st = APPT_STATUS[a.status]
                return (
                  <li key={a.id}>
                    <button
                      onClick={() => openModal({ type: 'appointmentView', id: a.id })}
                      className="grid w-full grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 text-left hover:bg-surface-2 md:grid-cols-[64px_minmax(0,1.2fr)_minmax(0,1fr)_120px_auto]"
                    >
                      <span className="font-mono text-sm font-medium text-ink">{a.start}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{clientTitle(L.client.get(a.clientId))}</span>
                        <span className="block truncate text-xs text-muted">{a.serviceIds.map((s) => L.service.get(s)?.name).join(', ')}</span>
                      </span>
                      <span className="hidden min-w-0 items-center gap-2 md:flex">
                        <span className="truncate text-[13px] text-ink-2">{vehicleTitle(v)}</span>
                        {v && <Plate value={v.plate} size="sm" />}
                      </span>
                      <span className="hidden text-[13px] text-muted md:block">{settings.bays.find((b) => b.id === a.bayId)?.name}</span>
                      <Badge tone={st.tone} dot>{st.label}</Badge>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      {items.length === 0 && <p className="py-16 text-center text-sm text-muted">На этой неделе записей нет</p>}
    </div>
  )
}

// ─────────── Обзвон: подтверждение записей ───────────
function CallsView({ date, matchQ, L }: { date: string; matchQ: (a: Appointment) => boolean; L: Lookups }) {
  const appointments = useData((s) => s.appointments)
  const settings = useData((s) => s.settings)
  const setStatus = useData((s) => s.setAppointmentStatus)
  const sendReminder = useData((s) => s.sendReminder)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)

  const items = appointments
    .filter((a) => a.date === date && (a.status === 'scheduled' || a.status === 'confirmed') && matchQ(a) && !isNewOnline(a))
    .sort((a, b) => a.start.localeCompare(b.start))
  const online = appointments
    .filter(isNewOnline)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const confirmed = items.filter((a) => a.status === 'confirmed').length
  const notReminded = items.filter((a) => !a.reminderSentAt && a.status === 'scheduled')
  const pct = items.length ? Math.round((confirmed / items.length) * 100) : 0

  const row = (a: Appointment, showDate = false) => {
    const c = L.client.get(a.clientId)
    const v = L.vehicle.get(a.vehicleId)
    const bay = settings.bays.find((b) => b.id === a.bayId)
    return (
      <li key={a.id} className="grid items-center gap-3 px-5 py-3 hover:bg-surface-2 lg:grid-cols-[88px_minmax(0,1.3fr)_minmax(0,1fr)_170px_auto]">
        <button onClick={() => openModal({ type: 'appointmentView', id: a.id })} className="text-left">
          <div className="font-mono text-sm font-semibold text-ink">{a.start}</div>
          <div className="text-xs text-muted">{showDate ? fmtRelDay(a.date) : bay?.name}</div>
        </button>
        <button onClick={() => openModal({ type: 'appointmentView', id: a.id })} className="min-w-0 text-left">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-ink">{clientTitle(c)}</span>
            {a.source === 'online' && <Badge tone="cyan">Онлайн</Badge>}
            {c?.status === 'vip' && <Badge tone="orange">VIP</Badge>}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 overflow-hidden text-xs whitespace-nowrap text-muted">
            <Phone className="size-3 shrink-0" /> <span className="num">{c?.phone}</span>
            {c?.tags.includes('Предпочитает WhatsApp') && <span className="truncate">· WhatsApp</span>}
          </div>
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13px] text-ink-2">{vehicleTitle(v)}</span>
            {v && <Plate value={v.plate} size="sm" />}
          </div>
          <div className="truncate text-xs text-muted">{a.serviceIds.map((s) => L.service.get(s)?.name).join(', ')}</div>
        </div>
        <div className="text-xs">
          {a.status === 'confirmed' ? (
            <Badge tone="green" dot>Подтверждена</Badge>
          ) : a.reminderSentAt ? (
            <span className="inline-flex items-center gap-1 text-ink-2">
              <BellRing className="size-3.5 text-muted" /> {a.reminderChannel === 'sms' ? 'SMS' : 'WhatsApp'} · {fmtDateTime(a.reminderSentAt)}
            </span>
          ) : (
            <Badge tone="amber">Не напомнили</Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 lg:justify-end">
          {a.status === 'scheduled' && (
            <Button size="xs" variant="secondary" icon={<Check className="size-3.5" />} onClick={() => (setStatus(a.id, 'confirmed'), toast('Запись подтверждена', `${clientTitle(c)} · ${a.start}`))}>
              Подтвердить
            </Button>
          )}
          <Menu
            width="w-48"
            trigger={({ toggle }) => (
              <Button size="xs" variant="ghost" icon={<Send className="size-3.5" />} onClick={toggle}>
                {a.reminderSentAt ? 'Ещё раз' : 'Напомнить'}
              </Button>
            )}
          >
            {(close) => (
              <>
                <MenuItem onClick={() => (close(), sendReminder(a.id, 'whatsapp'), toast('Напоминание отправлено', `WhatsApp · ${clientTitle(c)}`, 'info'))}>WhatsApp</MenuItem>
                <MenuItem onClick={() => (close(), sendReminder(a.id, 'sms'), toast('Напоминание отправлено', `SMS · ${clientTitle(c)}`, 'info'))}>SMS</MenuItem>
              </>
            )}
          </Menu>
          <Button size="xs" variant="ghost" onClick={() => openModal({ type: 'appointment', id: a.id })}>
            Перенести
          </Button>
          <Menu
            width="w-64"
            trigger={({ toggle }) => (
              <button onClick={toggle} className="rounded-md p-1.5 text-muted hover:bg-rose-500/10 hover:text-rose-600" aria-label="Отменить запись">
                <X className="size-4" />
              </button>
            )}
          >
            {(close) => (
              <>
                <div className="px-2.5 pt-1.5 pb-1 text-xs text-muted">Причина отмены</div>
                {CANCEL_REASONS.map((r) => (
                  <MenuItem key={r} danger onClick={() => (close(), setStatus(a.id, 'cancelled', r), toast('Запись отменена', `${clientTitle(c)} · ${r}`, 'info'))}>
                    {r}
                  </MenuItem>
                ))}
              </>
            )}
          </Menu>
        </div>
      </li>
    )
  }

  return (
    <div>
      {online.length > 0 && (
        <div className="border-b border-line">
          <div className="flex items-center gap-2 bg-sky-500/[.06] px-5 py-2.5 text-[13px]">
            <Globe className="size-4 text-sky-500" />
            <span className="font-semibold text-ink">Новые онлайн-записи</span>
            <span className="text-muted">— проверьте и подтвердите</span>
          </div>
          <ul className="divide-y divide-line">{online.map((a) => row(a, true))}</ul>
        </div>
      )}
      <div className="flex flex-col gap-3 border-b border-line bg-surface-2 px-5 py-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-ink first-letter:uppercase">Подтверждение записей · {fmtWeekdayLong(date)}</div>
          <div className="mt-1.5 flex items-center gap-3 text-xs text-muted">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
            </div>
            Подтверждено {confirmed} из {items.length} · напоминаний не отправлено: {notReminded.length}
          </div>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<Send className="size-3.5" />}
          disabled={!notReminded.length}
          onClick={() => {
            notReminded.forEach((a) => sendReminder(a.id, 'whatsapp'))
            toast('Напоминания отправлены', `${nWord(notReminded.length, 'клиенту', 'клиентам', 'клиентам')} в WhatsApp (демо)`)
          }}
        >
          Напомнить всем ({notReminded.length})
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted">На этот день нет записей, ожидающих подтверждения</p>
      ) : (
        <ul className="divide-y divide-line">{items.map((a) => row(a))}</ul>
      )}
      <p className="border-t border-line px-5 py-3 text-xs text-muted">
        Источник: {Object.values(APPT_SOURCE).join(', ')}. Отправка сообщений — демонстрационная, реальные SMS и WhatsApp подключаются в «Настройки → Интеграции».
      </p>
    </div>
  )
}

// ─────────── Мини-календарь ───────────
function MiniCalendar({ value, onChange, appointments }: { value: string; onChange: (d: string) => void; appointments: Appointment[] }) {
  const [month, setMonth] = useState(() => {
    const d = parseDate(value)
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const start = startOfWeek(month)
  const days = Array.from({ length: 42 }, (_, i) => toISODate(addDays(start, i)))
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    appointments.forEach((a) => isActiveAppt(a) && m.set(a.date, (m.get(a.date) ?? 0) + 1))
    return m
  }, [appointments])
  const today = todayISO()
  return (
    <div className="p-2">
      <div className="mb-2 flex items-center justify-between">
        <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded-md p-1 text-muted hover:bg-surface-3 hover:text-ink">
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-sm font-semibold text-ink capitalize">{fmtMonth(month)}</span>
        <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded-md p-1 text-muted hover:bg-surface-3 hover:text-ink">
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[10.5px] font-medium text-muted uppercase">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => (
          <div key={d} className="py-1">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {days.map((d) => {
          const inMonth = parseDate(d).getMonth() === month.getMonth()
          const n = counts.get(d) ?? 0
          return (
            <button
              key={d}
              onClick={() => onChange(d)}
              className={cn(
                'relative flex h-8.5 flex-col items-center justify-center rounded-md text-[13px] transition-colors',
                inMonth ? 'text-ink' : 'text-muted/50',
                d === value ? 'bg-ink text-canvas' : 'hover:bg-surface-3',
                d === today && d !== value && 'font-semibold text-accent-ink',
              )}
            >
              <span className="num">{parseDate(d).getDate()}</span>
              {n > 0 && <span className={cn('absolute bottom-1 h-[3px] rounded-full', d === value ? 'bg-canvas/70' : 'bg-accent/70')} style={{ width: Math.min(16, 3 + n) }} />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
