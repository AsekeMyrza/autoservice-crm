import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ArrowLeft,
  Building2,
  CalendarPlus,
  Car,
  Check,
  ClipboardList,
  Ellipsis,
  FilePlus2,
  Gift,
  Mail,
  MessageCircle,
  NotebookPen,
  Pencil,
  Phone,
  Plus,
  Send,
  Trash2,
  UserX,
  Users,
  Wrench,
} from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useClientInsights, useLookups, useOrderStats, vehicleTitle, clientTitle } from '../store/selectors'
import { Avatar, Badge, Button, Card, DL, EmptyState, Input, Plate, Segmented, Textarea } from '../components/ui/primitives'
import { Menu, MenuItem, Modal } from '../components/ui/overlays'
import { cn, diffDays, fmtDate, fmtDateLong, fmtDateTime, fmtKm, fmtMoney, fmtNum, fmtRelDay, nWord, orderTotals, todayISO } from '../lib/utils'
import { APPT_STATUS, CLIENT_STATUS, PAYMENT, WO_STATUS } from '../lib/meta'
import { CHANNEL_LABEL, SEGMENTS, TIER_TONE } from '../lib/clients'

type Tab = 'feed' | 'orders' | 'appointments' | 'messages' | 'bonus'

interface FeedItem {
  at: string
  icon: ReactNode
  tone: string
  title: ReactNode
  text?: ReactNode
  to?: string
}

export default function ClientDetail() {
  const { id = '' } = useParams()
  const client = useData((s) => s.clients.find((c) => c.id === id))
  const workOrders = useData((s) => s.workOrders)
  const appointments = useData((s) => s.appointments)
  const messages = useData((s) => s.messages)
  const bonusTxs = useData((s) => s.bonusTxs)
  const notes = useData((s) => s.notes)
  const tasks = useData((s) => s.tasks)
  const employees = useData((s) => s.employees)
  const addNote = useData((s) => s.addNote)
  const addTask = useData((s) => s.addTask)
  const toggleTask = useData((s) => s.toggleTask)
  const removeTask = useData((s) => s.removeTask)
  const updateClient = useData((s) => s.updateClient)
  const deleteClient = useData((s) => s.deleteClient)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const L = useLookups()
  const insights = useClientInsights()
  const { byVehicle } = useOrderStats()
  const [tab, setTab] = useState<Tab>('feed')
  const [note, setNote] = useState('')
  const [feedLimit, setFeedLimit] = useState(25)
  const [newTask, setNewTask] = useState({ title: '', due: todayISO() })
  const [confirmDelete, setConfirmDelete] = useState(false)

  const orders = useMemo(() => workOrders.filter((o) => o.clientId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [workOrders, id])
  const appts = useMemo(() => appointments.filter((a) => a.clientId === id).sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start)), [appointments, id])
  const msgs = useMemo(() => messages.filter((m) => m.clientId === id).sort((a, b) => b.at.localeCompare(a.at)), [messages, id])
  const txs = useMemo(() => bonusTxs.filter((t) => t.clientId === id).sort((a, b) => b.at.localeCompare(a.at)), [bonusTxs, id])
  const myNotes = useMemo(() => notes.filter((n) => n.clientId === id), [notes, id])
  const myTasks = useMemo(() => tasks.filter((t) => t.clientId === id).sort((a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due)), [tasks, id])

  const feed = useMemo<FeedItem[]>(() => {
    const out: FeedItem[] = []
    for (const o of orders) {
      const t = orderTotals(o)
      out.push({
        at: o.closedAt ?? o.createdAt,
        icon: <Wrench className="size-3.5" />,
        tone: o.status === 'closed' ? 'bg-ink text-canvas' : 'bg-accent text-white',
        title: o.status === 'closed' ? `Визит · ${o.number} · ${fmtMoney(t.total)}` : `Заказ-наряд ${o.number} · ${WO_STATUS[o.status].label}`,
        text: `${vehicleTitle(L.vehicle.get(o.vehicleId))} — ${o.works.map((w) => w.name).join(', ') || o.complaint}`,
        to: `/work-orders/${o.id}`,
      })
    }
    for (const a of appts)
      out.push({
        at: a.createdAt,
        icon: <CalendarPlus className="size-3.5" />,
        tone: 'bg-sky-500 text-white',
        title: `Запись на ${fmtDate(a.date)}, ${a.start} · ${APPT_STATUS[a.status].label}`,
        text: a.serviceIds.map((s) => L.service.get(s)?.name).join(', '),
      })
    for (const m of msgs)
      out.push({
        at: m.at,
        icon: <Send className="size-3.5" />,
        tone: 'bg-emerald-500 text-white',
        title: `${m.kind === 'campaign' ? 'Рассылка' : 'Сообщение'} · ${CHANNEL_LABEL[m.channel]}`,
        text: m.text,
      })
    for (const t of txs)
      out.push({
        at: t.at,
        icon: <Gift className="size-3.5" />,
        tone: 'bg-amber-500 text-white',
        title: `${t.amount > 0 ? '+' : '−'}${fmtNum(Math.abs(t.amount))} бонусов`,
        text: t.note,
      })
    for (const n of myNotes)
      out.push({ at: n.at, icon: <NotebookPen className="size-3.5" />, tone: 'bg-violet-500 text-white', title: `Заметка · ${n.author}`, text: n.text })
    return out.sort((a, b) => b.at.localeCompare(a.at))
  }, [orders, appts, msgs, txs, myNotes, L])

  if (!client)
    return <EmptyState icon={<Users className="size-5" />} title="Клиент не найден" action={<Button onClick={() => navigate('/clients')}>К списку клиентов</Button>} />

  const ins = insights.get(id)!
  const vehicles = L.vehiclesByClient.get(id) ?? []
  const st = CLIENT_STATUS[client.status]
  const isPerson = client.type === 'individual'
  const canDelete = !orders.length && !appts.length
  const favMaster = ins.favMasterId ? L.employee.get(ins.favMasterId) : undefined
  const tierProgress = ins.nextTier ? Math.min(100, (ins.spend12m / ins.nextTier.minSpend) * 100) : 100

  return (
    <div>
      <Link to="/clients" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Клиенты
      </Link>

      <div className="mb-5 flex animate-rise flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar name={clientTitle(client)} size={60} className="text-lg ring-4 ring-surface" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[22px] font-semibold tracking-tight text-ink sm:text-2xl">{clientTitle(client)}</h1>
              <Badge tone={st.tone} dot>{st.label}</Badge>
              {isPerson ? <Badge tone={TIER_TONE[ins.tier.id]}>{ins.tier.name}</Badge> : <Badge tone="gray"><Building2 className="size-3" /> Юрлицо</Badge>}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
              {client.type === 'company' && <span>Контакт: {client.name}</span>}
              <span className="num inline-flex items-center gap-1"><Phone className="size-3.5" /> {client.phone}</span>
              {client.email && <span className="inline-flex items-center gap-1"><Mail className="size-3.5" /> {client.email}</span>}
              <span>Клиент с {fmtDateLong(client.createdAt)}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <Button icon={<MessageCircle className="size-4" />} onClick={() => openModal({ type: 'message', clientId: id })}>Написать</Button>
          <Button icon={<FilePlus2 className="size-4" />} onClick={() => openModal({ type: 'workOrder', clientId: id })}>Заказ-наряд</Button>
          <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => openModal({ type: 'appointment', clientId: id })}>Записать</Button>
          <Menu
            trigger={({ toggle }) => (
              <Button onClick={toggle} aria-label="Ещё" className="px-2.5">
                <Ellipsis className="size-4" />
              </Button>
            )}
          >
            {(close) => (
              <>
                <MenuItem icon={<Pencil />} onClick={() => (close(), openModal({ type: 'client', id }))}>Редактировать</MenuItem>
                {isPerson && <MenuItem icon={<Gift />} onClick={() => (close(), openModal({ type: 'bonus', clientId: id }))}>Начислить / списать бонусы</MenuItem>}
                <div className="my-1 h-px bg-line" />
                <MenuItem icon={canDelete ? <Trash2 /> : <UserX />} danger onClick={() => (close(), setConfirmDelete(true))}>
                  {canDelete ? 'Удалить клиента' : 'Сделать неактивным'}
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      </div>

      {ins.segments.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {SEGMENTS.filter((s) => s.id !== 'all' && ins.segments.includes(s.id)).map((s) => (
            <Link key={s.id} to={`/clients?segment=${s.id}`}>
              <Badge tone={s.tone} dot>{s.label}</Badge>
            </Link>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {[
          ['Визиты', `${ins.visits12} за год · ${ins.visits} всего`],
          ['Сумма покупок', fmtMoney(ins.ltv)],
          ['Средний чек', fmtMoney(ins.avgCheck)],
          ['Последний визит', ins.lastVisit ? (ins.daysSince === 0 ? 'Сегодня' : `${fmtDate(ins.lastVisit)} · ${ins.daysSince} дн. назад`) : '—'],
          ['Долг', ins.debt ? fmtMoney(ins.debt) : 'Нет'],
        ].map(([k, v], i) => (
          <div key={k} className={cn('animate-rise rounded-2xl border bg-surface p-4', k === 'Долг' && ins.debt ? 'border-rose-500/40' : 'border-line')} style={{ animationDelay: `${i * 40}ms` }}>
            <div className="text-[13px] text-muted">{k}</div>
            <div className={cn('num mt-1.5 truncate text-[17px] font-semibold', k === 'Долг' && ins.debt ? 'text-rose-600' : 'text-ink')}>{v}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4">
          {isPerson && (
            <div className="relative overflow-hidden rounded-2xl border border-graphite-line bg-graphite p-5 text-white">
              <div className="pointer-events-none absolute -top-16 -right-12 size-44 rounded-full bg-accent/25 blur-3xl" />
              <div className="relative flex items-start justify-between">
                <div>
                  <div className="text-xs tracking-wide text-white/50 uppercase">Бонусный счёт</div>
                  <div className="num mt-1 font-display text-[28px] leading-none font-semibold">{fmtNum(client.bonus)}</div>
                  <div className="mt-1 text-xs text-white/50">1 бонус = 1 ₸</div>
                </div>
                <Badge tone={TIER_TONE[ins.tier.id]} className="bg-white/10 text-white ring-white/20">{ins.tier.name} · {ins.tier.accrual}%</Badge>
              </div>
              <div className="relative mt-5">
                <div className="mb-1.5 flex justify-between text-xs text-white/60">
                  <span>За 12 месяцев: {fmtMoney(ins.spend12m)}</span>
                  {ins.nextTier && <span>до {ins.nextTier.name}: {fmtMoney(ins.toNext)}</span>}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${tierProgress}%` }} />
                </div>
              </div>
              <div className="relative mt-4 flex gap-2">
                <Button size="sm" variant="primary" icon={<Gift className="size-3.5" />} onClick={() => openModal({ type: 'bonus', clientId: id })}>Бонусы</Button>
                {client.bonus > 0 && (
                  <Button size="sm" className="border-white/15 bg-white/[.06] text-white hover:bg-white/[.12]" icon={<Send className="size-3.5" />} onClick={() => openModal({ type: 'message', clientId: id, templateId: 'bonus' })}>
                    Напомнить
                  </Button>
                )}
              </div>
            </div>
          )}

          <Card title="Информация" bodyClassName="px-5 pb-3">
            <DL
              items={[
                ...(client.type === 'company' ? ([['БИН', <span className="font-mono">{client.bin ?? '—'}</span>]] as [string, ReactNode][]) : []),
                ['Источник', client.source],
                ['Дата рождения', client.birthday ? fmtDateLong(client.birthday) : '—'],
                ['Скидка на работы', client.discount ? `${client.discount}%` : '—'],
                ['Уведомления', client.consentSms ? <Badge tone="green">Согласие есть</Badge> : <Badge>Отказ от рассылок</Badge>],
              ]}
            />
            {client.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-line pt-3 pb-1">
                {client.tags.map((t) => <span key={t} className="rounded-md bg-surface-3 px-2 py-1 text-xs text-ink-2">{t}</span>)}
              </div>
            )}
            {client.notes && <p className="mt-2 mb-1 rounded-lg bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800 dark:text-amber-200">{client.notes}</p>}
          </Card>

          <Card
            title={`Задачи · ${myTasks.filter((t) => !t.done).length}`}
            bodyClassName="px-3 pb-3"
          >
            <ul className="space-y-1">
              {myTasks.map((t) => {
                const overdue = !t.done && t.due < todayISO()
                const who = t.assigneeId ? employees.find((e) => e.id === t.assigneeId)?.name.split(' ')[0] : undefined
                return (
                  <li key={t.id} className="group flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                    <button
                      onClick={() => (toggleTask(t.id), !t.done && toast('Задача выполнена', t.title))}
                      className={cn('mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border', t.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line-strong hover:border-accent')}
                      aria-label="Выполнено"
                    >
                      {t.done && <Check className="size-3" strokeWidth={3} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className={cn('text-[13px]', t.done ? 'text-muted line-through' : 'text-ink')}>{t.title}</div>
                      <div className={cn('text-xs', overdue ? 'text-rose-600' : 'text-muted')}>
                        {overdue ? 'Просрочено · ' : ''}{fmtRelDay(t.due)}{who ? ` · ${who}` : ''}
                      </div>
                    </div>
                    <button onClick={() => removeTask(t.id)} className="rounded p-0.5 text-muted opacity-0 group-hover:opacity-100 hover:text-rose-600" aria-label="Удалить задачу">
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                )
              })}
              {myTasks.length === 0 && <li className="px-2 py-2 text-[13px] text-muted">Задач нет</li>}
            </ul>
            <form
              className="mt-2 flex gap-1.5 border-t border-line px-1 pt-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (!newTask.title.trim()) return
                addTask({ clientId: id, title: newTask.title.trim(), due: newTask.due, assigneeId: 'e2' })
                setNewTask({ title: '', due: todayISO() })
                toast('Задача добавлена', newTask.title)
              }}
            >
              <Input value={newTask.title} onChange={(e) => setNewTask({ ...newTask, title: e.target.value })} placeholder="Перезвонить, предложить ТО…" className="h-8.5 flex-1 text-[13px]" />
              <Input type="date" value={newTask.due} onChange={(e) => setNewTask({ ...newTask, due: e.target.value })} className="h-8.5 w-[132px] px-2 text-[13px]" />
              <Button type="submit" size="sm" className="h-8.5" aria-label="Добавить задачу"><Plus className="size-4" /></Button>
            </form>
          </Card>

          <Card
            title={`Автомобили · ${vehicles.length}`}
            actions={<Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => openModal({ type: 'vehicle', clientId: id })}>Добавить</Button>}
            bodyClassName="px-3 pb-3 space-y-2"
          >
            {vehicles.length === 0 && <p className="px-2 py-4 text-center text-sm text-muted">Нет автомобилей</p>}
            {vehicles.map((v) => {
              const vs = byVehicle.get(v.id)
              return (
                <Link key={v.id} to={`/vehicles/${v.id}`} className="block rounded-xl border border-line p-3 transition-colors hover:border-line-strong hover:bg-surface-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-ink">{vehicleTitle(v)}</span>
                    <Plate value={v.plate} size="sm" />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-muted">
                    <span>{v.year}</span>
                    <span>{fmtKm(v.mileage)}</span>
                    <span>{nWord(vs?.visits ?? 0, 'визит', 'визита', 'визитов')}</span>
                    {v.nextServiceDate && (
                      <span className={diffDays(v.nextServiceDate, todayISO()) < 0 ? 'text-rose-600' : ''}>ТО: {fmtRelDay(v.nextServiceDate)}</span>
                    )}
                  </div>
                </Link>
              )
            })}
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="text-[13px] text-muted">Чаще всего заказывает</div>
              <ul className="mt-2 space-y-1">
                {ins.favServices.length ? (
                  ins.favServices.map((s) => (
                    <li key={s.id} className="flex justify-between gap-2 text-[13px]">
                      <span className="truncate text-ink">{s.name}</span>
                      <span className="num shrink-0 text-muted">×{s.count}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-[13px] text-muted">Пока нет визитов</li>
                )}
              </ul>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="text-[13px] text-muted">Предпочитаемый мастер</div>
              {favMaster ? (
                <div className="mt-2 flex items-center gap-2.5">
                  <Avatar name={favMaster.name} size={32} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-ink">{favMaster.name}</div>
                    <div className="text-xs text-muted">чаще всего выполнял работы</div>
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-[13px] text-muted">—</div>
              )}
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="text-[13px] text-muted">Ритм визитов</div>
              <div className="mt-2 text-sm font-medium text-ink">{ins.frequencyDays ? `раз в ~${ins.frequencyDays} дн.` : 'недостаточно данных'}</div>
              {ins.nextVisitExpected && (
                <div className={cn('mt-0.5 text-xs', ins.nextVisitExpected < todayISO() ? 'text-amber-600' : 'text-muted')}>
                  {ins.nextVisitExpected < todayISO() ? 'ожидали' : 'ожидаем'} ~ {fmtDate(ins.nextVisitExpected)}
                </div>
              )}
            </div>
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3">
              <Segmented<Tab>
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'feed', label: 'Лента' },
                  { value: 'orders', label: 'Заказ-наряды', count: orders.length },
                  { value: 'appointments', label: 'Записи', count: appts.length },
                  { value: 'messages', label: 'Сообщения', count: msgs.length },
                  ...(isPerson ? [{ value: 'bonus' as Tab, label: 'Бонусы', count: txs.length }] : []),
                ]}
              />
            </div>

            {tab === 'feed' && (
              <div className="border-t border-line">
                <form
                  className="flex gap-2 border-b border-line bg-surface-2 p-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!note.trim()) return
                    addNote(id, note.trim())
                    setNote('')
                    toast('Заметка добавлена', undefined, 'info')
                  }}
                >
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Заметка о клиенте: о чём договорились, что предложить…" className="min-h-10 flex-1 py-2 text-[13px]" rows={1} />
                  <Button type="submit" variant="dark" disabled={!note.trim()} className="self-end">Добавить</Button>
                </form>
                {feed.length === 0 ? (
                  <EmptyState icon={<NotebookPen className="size-5" />} title="Активности пока нет" />
                ) : (
                  <ol className="relative px-5 py-4">
                    <span className="absolute top-4 bottom-4 left-[33px] w-px bg-line" />
                    {feed.slice(0, feedLimit).map((f, i) => {
                      const body = (
                        <>
                          <span className={cn('relative z-[1] flex size-6 shrink-0 items-center justify-center rounded-full ring-4 ring-surface', f.tone)}>{f.icon}</span>
                          <div className="min-w-0 flex-1 pb-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                              <span className="text-[13px] font-medium text-ink">{f.title}</span>
                              <span className="text-xs text-muted">{fmtDateTime(f.at)}</span>
                            </div>
                            {f.text && <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-2">{f.text}</p>}
                          </div>
                        </>
                      )
                      return (
                        <li key={i}>
                          {f.to ? (
                            <Link to={f.to} className="-mx-2 flex gap-3 rounded-lg px-2 hover:bg-surface-2">{body}</Link>
                          ) : (
                            <div className="flex gap-3">{body}</div>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                )}
                {feed.length > feedLimit && (
                  <div className="border-t border-line px-5 py-3 text-center">
                    <Button size="sm" variant="ghost" onClick={() => setFeedLimit((l) => l + 25)}>Показать ещё · {feed.length - feedLimit}</Button>
                  </div>
                )}
              </div>
            )}

            {tab === 'orders' &&
              (orders.length === 0 ? (
                <EmptyState icon={<ClipboardList className="size-5" />} title="Заказ-нарядов пока нет" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-sm">
                    <tbody className="divide-y divide-line border-t border-line">
                      {orders.map((o) => (
                        <tr key={o.id} onClick={() => navigate(`/work-orders/${o.id}`)} className="cursor-pointer hover:bg-surface-2">
                          <td className="py-3 pl-5">
                            <div className="font-mono text-[13px] font-medium text-ink">{o.number}</div>
                            <div className="text-xs text-muted">{fmtDate(o.createdAt.slice(0, 10))}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5 text-ink"><Car className="size-3.5 text-muted" /> {vehicleTitle(L.vehicle.get(o.vehicleId))}</div>
                            <div className="max-w-[300px] truncate text-xs text-muted">{o.works.map((w) => w.name).join(', ') || o.complaint}</div>
                          </td>
                          <td className="px-4 py-3"><Badge tone={WO_STATUS[o.status].tone} dot>{WO_STATUS[o.status].label}</Badge></td>
                          <td className="px-4 py-3"><Badge tone={PAYMENT[o.payment].tone}>{PAYMENT[o.payment].label}</Badge></td>
                          <td className="num py-3 pr-5 text-right font-medium whitespace-nowrap text-ink">{fmtMoney(orderTotals(o).total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}

            {tab === 'appointments' &&
              (appts.length === 0 ? (
                <EmptyState icon={<CalendarPlus className="size-5" />} title="Записей нет" />
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {appts.map((a) => (
                    <li key={a.id}>
                      <button onClick={() => openModal({ type: 'appointmentView', id: a.id })} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-surface-2">
                        <div className="w-24 shrink-0">
                          <div className="text-sm font-medium text-ink">{fmtRelDay(a.date)}</div>
                          <div className="font-mono text-xs text-muted">{a.start}</div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm text-ink">{a.serviceIds.map((s) => L.service.get(s)?.name).join(', ')}</div>
                          <div className="text-xs text-muted">{vehicleTitle(L.vehicle.get(a.vehicleId))}</div>
                        </div>
                        <Badge tone={APPT_STATUS[a.status].tone} dot>{APPT_STATUS[a.status].label}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === 'messages' &&
              (msgs.length === 0 ? (
                <EmptyState
                  icon={<MessageCircle className="size-5" />}
                  title="Сообщений не было"
                  action={<Button size="sm" icon={<Send className="size-3.5" />} onClick={() => openModal({ type: 'message', clientId: id })}>Написать</Button>}
                />
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {msgs.map((m) => (
                    <li key={m.id} className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge tone={m.channel === 'sms' ? 'gray' : m.channel === 'email' ? 'violet' : 'green'}>{CHANNEL_LABEL[m.channel]}</Badge>
                        <span className="text-muted">{m.kind === 'campaign' ? 'Рассылка' : 'Сообщение'}</span>
                        <span className={cn('ml-auto', m.status === 'failed' ? 'text-rose-600' : 'text-muted')}>
                          {{ sent: 'Отправлено', delivered: 'Доставлено', read: 'Прочитано', failed: 'Не доставлено' }[m.status]} · {fmtDateTime(m.at)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] text-ink-2">{m.text}</p>
                    </li>
                  ))}
                </ul>
              ))}

            {tab === 'bonus' &&
              (txs.length === 0 ? (
                <EmptyState icon={<Gift className="size-5" />} title="Операций по бонусам нет" />
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-line border-t border-line">
                    {txs.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pl-5 whitespace-nowrap text-ink-2">{fmtDateTime(t.at)}</td>
                        <td className="px-4 py-2.5 text-[13px] text-muted">{t.note}</td>
                        <td className={cn('num py-2.5 pr-5 text-right font-semibold', t.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink')}>
                          {t.amount > 0 ? '+' : '−'}{fmtNum(Math.abs(t.amount))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
          </Card>
        </div>
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        size="sm"
        title={canDelete ? 'Удалить клиента?' : 'Сделать клиента неактивным?'}
        description={
          canDelete
            ? 'Карточка, автомобили, заметки, задачи и бонусы будут удалены без возможности восстановления.'
            : `У клиента есть история (${nWord(orders.length, 'заказ-наряд', 'заказ-наряда', 'заказ-нарядов')}), поэтому удалить его нельзя — только скрыть из активной базы.`
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Отмена</Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmDelete(false)
                if (canDelete) {
                  deleteClient(id)
                  toast('Клиент удалён', clientTitle(client))
                  navigate('/clients')
                } else {
                  updateClient(id, { status: 'inactive' })
                  toast('Клиент переведён в неактивные', clientTitle(client), 'info')
                }
              }}
            >
              {canDelete ? 'Удалить' : 'Сделать неактивным'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">{clientTitle(client)} · {client.phone}</p>
      </Modal>
    </div>
  )
}
