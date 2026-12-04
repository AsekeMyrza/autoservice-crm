import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  Building2,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  ExternalLink,
  FilePlus2,
  Gift,
  Megaphone,
  MessageCircle,
  Pencil,
  Send,
  Settings2,
  Tag,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { useClientInsights, useLookups, clientTitle } from '../store/selectors'
import { Avatar, Badge, Button, Card, DOT, EmptyState, PageHeader, Plate, SearchInput, Segmented, Select, Th } from '../components/ui/primitives'
import { Menu, MenuItem } from '../components/ui/overlays'
import { cn, fmtDate, fmtDateTime, fmtMoney, fmtMoneyShort, fmtNum, matches, nWord, todayISO } from '../lib/utils'
import { CLIENT_STATUS } from '../lib/meta'
import { CHANNEL_LABEL, SEGMENTS, TIER_TONE, campaignStats, fmtBonus, type SegmentId } from '../lib/clients'
import type { ClientSource, ClientStatus } from '../types'

type Tab = 'base' | 'campaigns' | 'loyalty'
type SortKey = 'name' | 'visits' | 'ltv' | 'last' | 'bonus'
const PAGE = 20
const TAG_POOL = ['Постоянный', 'Оригинальные запчасти', 'Предпочитает WhatsApp', 'BMW-клуб', 'Требует звонка', 'Корпоративный']

export default function Clients() {
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'base'
  const openModal = useUI((s) => s.openModal)
  const clients = useData((s) => s.clients)
  const campaigns = useData((s) => s.campaigns)
  const insights = useClientInsights()
  const vip = clients.filter((c) => insights.get(c.id)?.segments.includes('vip')).length

  return (
    <div>
      <PageHeader
        title="Клиенты"
        subtitle={`${nWord(clients.length, 'клиент', 'клиента', 'клиентов')} · ${vip} VIP · ${nWord(campaigns.length, 'рассылка', 'рассылки', 'рассылок')}`}
        actions={
          <>
            <Segmented<Tab>
              value={tab}
              onChange={(t) => setParams(t === 'base' ? {} : { tab: t })}
              options={[
                { value: 'base', label: 'База' },
                { value: 'campaigns', label: 'Рассылки' },
                { value: 'loyalty', label: 'Лояльность' },
              ]}
            />
            <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => openModal({ type: 'client' })}>
              Добавить клиента
            </Button>
          </>
        }
      />
      {tab === 'base' && <ClientBase />}
      {tab === 'campaigns' && <CampaignsTab />}
      {tab === 'loyalty' && <LoyaltyTab />}
    </div>
  )
}

// ─────────── База клиентов ───────────
function ClientBase() {
  const clients = useData((s) => s.clients)
  const updateClient = useData((s) => s.updateClient)
  const openModal = useUI((s) => s.openModal)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const L = useLookups()
  const insights = useClientInsights()

  const [segment, setSegment] = useState<SegmentId>((params.get('segment') as SegmentId) || 'all')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<ClientStatus | 'all'>('all')
  const [type, setType] = useState<'all' | 'individual' | 'company'>('all')
  const [source, setSource] = useState<ClientSource | 'all'>('all')
  const [tier, setTier] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'last', dir: 'desc' })
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const counts = useMemo(() => {
    const m = new Map<SegmentId, number>()
    for (const c of clients) for (const s of insights.get(c.id)?.segments ?? []) m.set(s, (m.get(s) ?? 0) + 1)
    return m
  }, [clients, insights])

  const rows = useMemo(() => {
    const list = clients.filter((c) => {
      const ins = insights.get(c.id)
      if (!ins?.segments.includes(segment)) return false
      if (status !== 'all' && c.status !== status) return false
      if (type !== 'all' && c.type !== type) return false
      if (source !== 'all' && c.source !== source) return false
      if (tier !== 'all' && (c.type === 'company' || ins.tier.id !== tier)) return false
      const vs = L.vehiclesByClient.get(c.id) ?? []
      return matches(q, c.name, c.company, c.phone, c.email, ...vs.map((v) => v.plate), ...vs.map((v) => `${v.make} ${v.model}`))
    })
    const val = (id: string, k: SortKey): number | string => {
      const s = insights.get(id)
      if (k === 'visits') return s?.visits ?? 0
      if (k === 'ltv') return s?.ltv ?? 0
      if (k === 'bonus') return L.client.get(id)?.bonus ?? 0
      return s?.lastVisit ?? ''
    }
    return list.sort((a, b) => {
      const m = sort.dir === 'asc' ? 1 : -1
      if (sort.key === 'name') return clientTitle(a).localeCompare(clientTitle(b), 'ru') * m
      const va = val(a.id, sort.key)
      const vb = val(b.id, sort.key)
      return (va > vb ? 1 : va < vb ? -1 : 0) * m
    })
  }, [clients, insights, segment, status, type, source, tier, q, sort, L])

  useEffect(() => {
    setPage(0)
  }, [segment, status, type, source, tier, q])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const pageRows = rows.slice(page * PAGE, page * PAGE + PAGE)
  const totalLtv = rows.reduce((s, c) => s + (insights.get(c.id)?.ltv ?? 0), 0)
  const sortBy = (key: SortKey) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }))
  const allOnPage = pageRows.length > 0 && pageRows.every((c) => selected.has(c.id))
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const exportCsv = (ids?: Set<string>) => {
    const list = ids ? rows.filter((c) => ids.has(c.id)) : rows
    const header = ['Клиент', 'Компания', 'Телефон', 'Email', 'Статус', 'Уровень', 'Бонусы', 'Визиты', 'Сумма покупок', 'Последний визит']
    const lines = list.map((c) => {
      const s = insights.get(c.id)
      return [c.name, c.company ?? '', c.phone, c.email ?? '', CLIENT_STATUS[c.status].label, c.type === 'company' ? '—' : s?.tier.name, c.bonus, s?.visits ?? 0, s?.ltv ?? 0, s?.lastVisit ?? '']
        .map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`)
        .join(';')
    })
    const blob = new Blob(['﻿' + [header.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `clients-${todayISO()}.csv`
    a.click()
    toast('Экспорт готов', `${nWord(list.length, 'клиент', 'клиента', 'клиентов')} в CSV`)
  }

  const seg = SEGMENTS.find((s) => s.id === segment)!

  return (
    <>
      {/* Сегменты */}
      <div className="-mx-4 mb-4 animate-rise overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex min-w-max gap-2">
          {SEGMENTS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSegment(s.id)}
              title={s.hint}
              className={cn(
                'w-[148px] rounded-xl border p-3 text-left transition-all',
                segment === s.id ? 'border-ink bg-ink text-canvas shadow-[0_8px_20px_-10px_rgba(0,0,0,.4)]' : 'border-line bg-surface hover:border-line-strong',
              )}
            >
              <div className="flex items-center gap-1.5">
                <span className={cn('size-2 rounded-full', DOT[s.tone])} />
                <span className={cn('truncate text-[12.5px] font-medium', segment === s.id ? 'text-canvas/80' : 'text-ink-2')}>{s.label}</span>
              </div>
              <div className="num mt-1.5 font-display text-xl font-semibold">{counts.get(s.id) ?? 0}</div>
            </button>
          ))}
        </div>
      </div>

      <Card className="animate-rise overflow-hidden" style={{ animationDelay: '60ms' }}>
        <div className="space-y-3 border-b border-line p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto min-w-0">
              <div className="text-[15px] font-semibold text-ink">{seg.label} · {rows.length}</div>
              <div className="text-[13px] text-muted">{seg.hint}</div>
            </div>
            <Button size="sm" icon={<Megaphone className="size-3.5" />} onClick={() => openModal({ type: 'campaign', segment })}>
              Рассылка по сегменту
            </Button>
            <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => exportCsv()}>
              CSV
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <SearchInput value={q} onChange={setQ} placeholder="Имя, телефон, госномер…" className="w-full sm:w-64" />
            <Select value={status} onChange={(e) => setStatus(e.target.value as ClientStatus | 'all')} className="h-9 w-auto min-w-32">
              <option value="all">Любой статус</option>
              {Object.entries(CLIENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </Select>
            <Select value={tier} onChange={(e) => setTier(e.target.value)} className="h-9 w-auto min-w-32">
              <option value="all">Любой уровень</option>
              {['base', 'silver', 'gold', 'platinum'].map((t) => <option key={t} value={t}>{t === 'base' ? 'Базовый' : t[0].toUpperCase() + t.slice(1)}</option>)}
            </Select>
            <Select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="h-9 w-auto min-w-28">
              <option value="all">Все типы</option>
              <option value="individual">Физлица</option>
              <option value="company">Юрлица</option>
            </Select>
            <Select value={source} onChange={(e) => setSource(e.target.value as typeof source)} className="h-9 w-auto min-w-36">
              <option value="all">Любой источник</option>
              {['Повторный', 'Рекомендация', 'Instagram', '2GIS', 'Сайт', 'BMW Town', 'Проезжали мимо'].map((s) => <option key={s}>{s}</option>)}
            </Select>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex animate-rise flex-wrap items-center gap-2 border-b border-line bg-accent/[.06] px-4 py-2.5">
            <span className="mr-2 text-sm font-medium text-ink">Выбрано: {selected.size}</span>
            <Button size="sm" variant="primary" icon={<Send className="size-3.5" />} onClick={() => openModal({ type: 'campaign', clientIds: [...selected] })}>
              Написать
            </Button>
            <Menu
              align="left"
              trigger={({ toggle: t }) => (
                <Button size="sm" icon={<Tag className="size-3.5" />} onClick={t}>
                  Добавить тег
                </Button>
              )}
            >
              {(close) =>
                TAG_POOL.map((tag) => (
                  <MenuItem
                    key={tag}
                    onClick={() => {
                      close()
                      selected.forEach((id) => {
                        const c = L.client.get(id)
                        if (c && !c.tags.includes(tag)) updateClient(id, { tags: [...c.tags, tag] })
                      })
                      toast('Тег добавлен', `«${tag}» · ${nWord(selected.size, 'клиент', 'клиента', 'клиентов')}`)
                    }}
                  >
                    {tag}
                  </MenuItem>
                ))
              }
            </Menu>
            <Button size="sm" icon={<Download className="size-3.5" />} onClick={() => exportCsv(selected)}>
              Экспорт
            </Button>
            <button onClick={() => setSelected(new Set())} className="ml-auto inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
              <X className="size-3.5" /> Снять выделение
            </button>
          </div>
        )}

        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" />}
            title="В сегменте нет клиентов"
            description="Измените фильтры или выберите другой сегмент"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="bg-surface-2">
                <tr>
                  <th className="w-10 pl-4">
                    <input
                      type="checkbox"
                      aria-label="Выбрать всех на странице"
                      checked={allOnPage}
                      onChange={() =>
                        setSelected((s) => {
                          const n = new Set(s)
                          pageRows.forEach((c) => (allOnPage ? n.delete(c.id) : n.add(c.id)))
                          return n
                        })
                      }
                      className="size-4 accent-[var(--color-accent)]"
                    />
                  </th>
                  <Th onClick={() => sortBy('name')} active={sort.key === 'name'} dir={sort.dir} className="pl-2">Клиент</Th>
                  <Th>Контакты</Th>
                  <Th>Автомобили</Th>
                  <Th onClick={() => sortBy('bonus')} active={sort.key === 'bonus'} dir={sort.dir}>Уровень · бонусы</Th>
                  <Th onClick={() => sortBy('visits')} active={sort.key === 'visits'} dir={sort.dir} className="text-right">Визиты</Th>
                  <Th onClick={() => sortBy('ltv')} active={sort.key === 'ltv'} dir={sort.dir} className="text-right">Сумма покупок</Th>
                  <Th onClick={() => sortBy('last')} active={sort.key === 'last'} dir={sort.dir}>Последний визит</Th>
                  <Th>Статус</Th>
                  <Th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pageRows.map((c) => {
                  const s = insights.get(c.id)!
                  const vs = L.vehiclesByClient.get(c.id) ?? []
                  const st = CLIENT_STATUS[c.status]
                  const sel = selected.has(c.id)
                  return (
                    <tr key={c.id} onClick={() => navigate(`/clients/${c.id}`)} className={cn('group cursor-pointer transition-colors hover:bg-surface-2', sel && 'bg-accent/[.04]')}>
                      <td className="pl-4" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={sel} onChange={() => toggle(c.id)} aria-label="Выбрать" className="size-4 accent-[var(--color-accent)]" />
                      </td>
                      <td className="py-3 pr-3 pl-2">
                        <div className="flex items-center gap-3">
                          <Avatar name={clientTitle(c)} size={34} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium text-ink">
                              {c.type === 'company' && <Building2 className="size-3.5 text-muted" />}
                              <span className="truncate">{clientTitle(c)}</span>
                              {s.segments.includes('new') && <Badge tone="cyan">Новый</Badge>}
                              {s.debt > 0 && <Badge tone="red">Долг</Badge>}
                            </div>
                            <div className="truncate text-xs text-muted">{c.type === 'company' ? c.name : c.tags.slice(0, 2).join(' · ') || c.source}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="num whitespace-nowrap text-ink">{c.phone}</div>
                        <div className="max-w-[180px] truncate text-xs text-muted">{c.email ?? '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {vs.slice(0, 2).map((v) => <Plate key={v.id} value={v.plate} size="sm" />)}
                          {vs.length > 2 && <span className="text-xs text-muted">+{vs.length - 2}</span>}
                          {vs.length === 0 && <span className="text-xs text-muted">—</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {c.type === 'company' ? (
                          <span className="text-xs text-muted">Договор</span>
                        ) : (
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <Badge tone={TIER_TONE[s.tier.id]}>{s.tier.name}</Badge>
                            <span className="num text-[13px] text-ink-2">{fmtBonus(c.bonus)}</span>
                          </div>
                        )}
                      </td>
                      <td className="num px-4 py-3 text-right text-ink">{s.visits}</td>
                      <td className="num px-4 py-3 text-right font-medium whitespace-nowrap text-ink">{s.ltv ? fmtMoney(s.ltv) : '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {s.lastVisit ? (
                          <>
                            <div className="text-ink-2">{fmtDate(s.lastVisit)}</div>
                            <div className={cn('text-xs', (s.daysSince ?? 0) >= 180 ? 'text-rose-600' : (s.daysSince ?? 0) >= 90 ? 'text-amber-600' : 'text-muted')}>
                              {s.daysSince === 0 ? 'сегодня' : `${s.daysSince} дн. назад`}
                            </div>
                          </>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={st.tone} dot>{st.label}</Badge>
                      </td>
                      <td className="py-3 pr-4" onClick={(e) => e.stopPropagation()}>
                        <Menu
                          trigger={({ toggle: t }) => (
                            <button onClick={t} className="rounded-md p-1.5 text-muted opacity-60 group-hover:opacity-100 hover:bg-surface-3 hover:text-ink" aria-label="Действия">
                              <Ellipsis className="size-4" />
                            </button>
                          )}
                        >
                          {(close) => (
                            <>
                              <MenuItem icon={<ExternalLink />} onClick={() => (close(), navigate(`/clients/${c.id}`))}>Открыть карточку</MenuItem>
                              <MenuItem icon={<MessageCircle />} onClick={() => (close(), openModal({ type: 'message', clientId: c.id }))}>Написать</MenuItem>
                              <MenuItem icon={<CalendarPlus />} onClick={() => (close(), openModal({ type: 'appointment', clientId: c.id }))}>Записать</MenuItem>
                              <MenuItem icon={<FilePlus2 />} onClick={() => (close(), openModal({ type: 'workOrder', clientId: c.id }))}>Заказ-наряд</MenuItem>
                              {c.type === 'individual' && (
                                <MenuItem icon={<Gift />} onClick={() => (close(), openModal({ type: 'bonus', clientId: c.id }))}>Бонусы</MenuItem>
                              )}
                              <MenuItem icon={<Pencil />} onClick={() => (close(), openModal({ type: 'client', id: c.id }))}>Редактировать</MenuItem>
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2 px-5 py-3 text-[13px] text-muted">
          <span>
            {rows.length ? `${page * PAGE + 1}–${Math.min(rows.length, (page + 1) * PAGE)} из ${rows.length}` : '0'} · сумма покупок:{' '}
            <b className="num font-semibold text-ink">{fmtMoneyShort(totalLtv)}</b>
          </span>
          {pages > 1 && (
            <div className="flex items-center gap-1">
              <button disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded-md border border-line p-1 hover:bg-surface-3 disabled:opacity-40" aria-label="Назад">
                <ChevronLeft className="size-4" />
              </button>
              <span className="num px-2 text-ink">{page + 1} / {pages}</span>
              <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded-md border border-line p-1 hover:bg-surface-3 disabled:opacity-40" aria-label="Вперёд">
                <ChevronRight className="size-4" />
              </button>
            </div>
          )}
        </div>
      </Card>
    </>
  )
}

// ─────────── Рассылки ───────────
function CampaignsTab() {
  const campaigns = useData((s) => s.campaigns)
  const messages = useData((s) => s.messages)
  const appointments = useData((s) => s.appointments)
  const openModal = useUI((s) => s.openModal)

  const rows = useMemo(
    () =>
      [...campaigns]
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
        .map((c) => ({ c, st: campaignStats(c, messages, appointments) })),
    [campaigns, messages, appointments],
  )
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const sent30 = messages.filter((m) => m.at >= since).length
  const delivered = rows.reduce((s, r) => s + r.st.delivered, 0)
  const total = rows.reduce((s, r) => s + r.st.total, 0)
  const read = rows.reduce((s, r) => s + r.st.read, 0)
  const booked = rows.reduce((s, r) => s + r.st.booked, 0)
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

  return (
    <div className="space-y-4">
      <div className="grid animate-rise grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Сообщений за 30 дней', fmtNum(sent30)],
          ['Доставлено', `${pct(delivered, total)}%`],
          ['Прочитано (WhatsApp, email)', `${pct(read, total)}%`],
          ['Записались после рассылок', fmtNum(booked)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1.5 font-display text-xl font-semibold text-ink">{v}</div>
          </div>
        ))}
      </div>
      <Card
        className="animate-rise overflow-hidden"
        style={{ animationDelay: '60ms' }}
        title="История рассылок"
        description="Отправка демонстрационная: статусы доставки смоделированы. «Записались» — онлайн-запись или запись через WhatsApp в течение 14 дней после отправки."
        actions={
          <Button variant="primary" size="sm" icon={<Megaphone className="size-3.5" />} onClick={() => openModal({ type: 'campaign' })}>
            Новая рассылка
          </Button>
        }
      >
        {rows.length === 0 ? (
          <EmptyState icon={<Megaphone className="size-5" />} title="Рассылок пока нет" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-y border-line bg-surface-2">
                <tr>
                  <Th className="pl-5">Рассылка</Th>
                  <Th>Канал</Th>
                  <Th>Дата</Th>
                  <Th className="text-right">Получатели</Th>
                  <Th>Доставлено</Th>
                  <Th className="text-right">Прочитано</Th>
                  <Th className="pr-5 text-right">Записались</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ c, st }) => (
                  <tr key={c.id} onClick={() => openModal({ type: 'campaignView', id: c.id })} className="cursor-pointer hover:bg-surface-2">
                    <td className="py-3 pl-5">
                      <div className="font-medium text-ink">{c.name}</div>
                      <div className="text-xs text-muted">Сегмент: {c.segmentLabel}</div>
                    </td>
                    <td className="px-4 py-3"><Badge tone={c.channel === 'sms' ? 'gray' : c.channel === 'email' ? 'violet' : 'green'}>{CHANNEL_LABEL[c.channel]}</Badge></td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink-2">{fmtDateTime(c.sentAt)}</td>
                    <td className="num px-4 py-3 text-right text-ink">{st.total}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-3">
                          <div className="h-full rounded-full bg-series-1" style={{ width: `${pct(st.delivered, st.total)}%` }} />
                        </div>
                        <span className="num text-xs text-ink-2">{pct(st.delivered, st.total)}%</span>
                      </div>
                    </td>
                    <td className="num px-4 py-3 text-right text-ink-2">{c.channel === 'sms' ? '—' : `${pct(st.read, st.total)}%`}</td>
                    <td className="num py-3 pr-5 text-right font-semibold text-ink">{st.booked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

// ─────────── Лояльность ───────────
function LoyaltyTab() {
  const clients = useData((s) => s.clients)
  const bonusTxs = useData((s) => s.bonusTxs)
  const settings = useData((s) => s.settings)
  const openModal = useUI((s) => s.openModal)
  const insights = useClientInsights()
  const L = useLookups()

  const individuals = clients.filter((c) => c.type === 'individual')
  const tiers = [...settings.loyalty.tiers].sort((a, b) => a.minSpend - b.minSpend)
  const byTier = tiers.map((t) => ({ t, n: individuals.filter((c) => insights.get(c.id)?.tier.id === t.id).length }))
  const since = new Date(Date.now() - 90 * 86_400_000).toISOString()
  const recent = bonusTxs.filter((t) => t.at >= since)
  const issued = recent.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0)
  const redeemed = -recent.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0)
  const onAccounts = individuals.reduce((s, c) => s + c.bonus, 0)
  const top = [...individuals].sort((a, b) => b.bonus - a.bonus).slice(0, 8)
  const holders = individuals.filter((c) => c.bonus >= 10_000 && c.consentSms).map((c) => c.id)
  const KIND: Record<string, string> = { accrual: 'Начисление', redeem: 'Списание', manual: 'Корректировка', gift: 'Подарок', expire: 'Сгорание' }

  return (
    <div className="space-y-4">
      <div className="grid animate-rise grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Участников программы', fmtNum(individuals.length)],
          ['Бонусов на счетах', fmtBonus(onAccounts)],
          ['Начислено за 90 дней', fmtBonus(issued)],
          ['Списано за 90 дней', fmtBonus(redeemed)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-line bg-surface p-4">
            <div className="text-[13px] text-muted">{k}</div>
            <div className="num mt-1.5 font-display text-xl font-semibold text-ink">{v}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card
          className="animate-rise"
          title="Уровни программы"
          description={`1 бонус = 1 ₸ · бонусами можно оплатить до ${settings.loyalty.maxRedeemPercent}% заказ-наряда · подарок на ДР ${fmtBonus(settings.loyalty.birthdayBonus)}`}
          actions={
            <Link to="/settings?tab=loyalty">
              <Button size="sm" variant="ghost" icon={<Settings2 className="size-3.5" />}>Правила</Button>
            </Link>
          }
          bodyClassName="px-5 pb-5"
        >
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {byTier.map(({ t, n }) => (
              <div key={t.id} className="rounded-xl border border-line p-4">
                <Badge tone={TIER_TONE[t.id]}>{t.name}</Badge>
                <div className="num mt-3 font-display text-2xl font-semibold text-ink">{n}</div>
                <div className="text-xs text-muted">{nWord(n, 'клиент', 'клиента', 'клиентов')}</div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-series-1" style={{ width: `${individuals.length ? (n / individuals.length) * 100 : 0}%` }} />
                </div>
                <div className="mt-3 space-y-0.5 text-xs text-ink-2">
                  <div>от {fmtMoneyShort(t.minSpend)} за 12 мес.</div>
                  <div className="font-medium text-ink">{t.accrual}% бонусами с работ</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card
          className="animate-rise"
          title="Больше всего бонусов"
          actions={
            holders.length > 0 && (
              <Button size="sm" icon={<Send className="size-3.5" />} onClick={() => openModal({ type: 'campaign', clientIds: holders, templateId: 'bonus' })}>
                Напомнить ({holders.length})
              </Button>
            )
          }
          bodyClassName="px-2 pb-2"
        >
          {top.map((c) => (
            <Link key={c.id} to={`/clients/${c.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-surface-2">
              <Avatar name={c.name} size={28} />
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{c.name}</span>
              <Badge tone={TIER_TONE[insights.get(c.id)!.tier.id]}>{insights.get(c.id)!.tier.name}</Badge>
              <span className="num w-24 text-right text-[13px] font-semibold text-ink">{fmtBonus(c.bonus)}</span>
            </Link>
          ))}
        </Card>
      </div>

      <Card className="animate-rise overflow-hidden" title="Последние операции" description="Начисления за заказ-наряды, оплата бонусами, подарки и ручные корректировки">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <tbody className="divide-y divide-line border-t border-line">
              {[...bonusTxs]
                .sort((a, b) => b.at.localeCompare(a.at))
                .slice(0, 15)
                .map((t) => (
                  <tr key={t.id} className="hover:bg-surface-2">
                    <td className="py-2.5 pl-5 whitespace-nowrap text-ink-2">{fmtDateTime(t.at)}</td>
                    <td className="px-4 py-2.5">
                      <Link to={`/clients/${t.clientId}`} className="text-ink hover:text-accent-ink">{L.client.get(t.clientId)?.name ?? '—'}</Link>
                    </td>
                    <td className="px-4 py-2.5"><Badge tone={t.amount > 0 ? 'green' : 'gray'}>{KIND[t.kind]}</Badge></td>
                    <td className="px-4 py-2.5 text-xs text-muted">{t.note}</td>
                    <td className={cn('num py-2.5 pr-5 text-right font-semibold whitespace-nowrap', t.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-ink')}>
                      {t.amount > 0 ? '+' : '−'}{fmtNum(Math.abs(t.amount))}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
