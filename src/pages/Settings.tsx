import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import {
  Bell,
  Building2,
  CalendarClock,
  ClipboardList,
  Database,
  Download,
  PlugZap,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Warehouse,
  ArrowLeftRight,
  Globe,
  ExternalLink,
  Gift,
} from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { Badge, Button, Card, Field, Input, PageHeader, Toggle } from '../components/ui/primitives'
import { Modal } from '../components/ui/overlays'
import { cn, fmtMoney, todayISO, uid } from '../lib/utils'
import type { ServiceCategory, Settings as SettingsT } from '../types'
import { SERVICE_CATEGORIES } from '../lib/meta'

const TABS = [
  { id: 'general', label: 'Общие', icon: Building2 },
  { id: 'hours', label: 'График работы', icon: CalendarClock },
  { id: 'bays', label: 'Посты', icon: Warehouse },
  { id: 'booking', label: 'Онлайн-запись', icon: Globe },
  { id: 'loyalty', label: 'Лояльность', icon: Gift },
  { id: 'orders', label: 'Заказ-наряды', icon: ClipboardList },
  { id: 'notifications', label: 'Уведомления', icon: Bell },
  { id: 'integrations', label: 'Интеграции', icon: PlugZap },
  { id: 'data', label: 'Данные', icon: Database },
] as const
type Tab = (typeof TABS)[number]['id']

const DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']

export default function Settings() {
  const settings = useData((s) => s.settings)
  const updateSettings = useData((s) => s.updateSettings)
  const toast = useUI((s) => s.toast)
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'general'
  const [draft, setDraft] = useState<SettingsT>(settings)
  const strip = (s: SettingsT) => JSON.stringify({ ...s, integrations: undefined })
  const dirty = strip(draft) !== strip(settings)

  const save = () => {
    updateSettings({ ...draft, integrations: settings.integrations })
    toast('Настройки сохранены')
  }
  const setCompany = (k: keyof SettingsT['company'], v: string) => setDraft((d) => ({ ...d, company: { ...d.company, [k]: v } }))

  return (
    <div>
      <PageHeader
        title="Настройки"
        subtitle="Параметры автосервиса, график, посты, уведомления и интеграции"
        actions={
          <>
            {dirty && <span className="text-[13px] text-amber-600 dark:text-amber-400">Есть несохранённые изменения</span>}
            <Button variant="ghost" disabled={!dirty} onClick={() => setDraft(settings)}>
              Отменить
            </Button>
            <Button variant="primary" icon={<Save className="size-4" />} disabled={!dirty} onClick={save}>
              Сохранить
            </Button>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <nav className="flex animate-rise gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setParams({ tab: t.id })}
              className={cn(
                'flex h-9.5 shrink-0 items-center gap-2.5 rounded-lg px-3 text-[13.5px] font-medium transition-colors',
                tab === t.id ? 'bg-surface text-ink shadow-xs ring-1 ring-line' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
              )}
            >
              <t.icon className={cn('size-4', tab === t.id ? 'text-accent' : 'text-muted')} />
              {t.label}
            </button>
          ))}
        </nav>

        <div key={tab} className="animate-rise space-y-4">
          {tab === 'general' && (
            <Card title="Профиль автосервиса" description="Отображается в документах и уведомлениях клиентам" bodyClassName="px-5 pb-5 grid gap-4 sm:grid-cols-2">
              <Field label="Название"><Input value={draft.company.name} onChange={(e) => setCompany('name', e.target.value)} /></Field>
              <Field label="Юридическое лицо"><Input value={draft.company.legalName} onChange={(e) => setCompany('legalName', e.target.value)} /></Field>
              <Field label="БИН"><Input value={draft.company.bin} onChange={(e) => setCompany('bin', e.target.value)} className="font-mono" /></Field>
              <Field label="Город"><Input value={draft.company.city} onChange={(e) => setCompany('city', e.target.value)} /></Field>
              <Field label="Адрес" className="sm:col-span-2"><Input value={draft.company.address} onChange={(e) => setCompany('address', e.target.value)} /></Field>
              <Field label="Телефон"><Input value={draft.company.phone} onChange={(e) => setCompany('phone', e.target.value)} /></Field>
              <Field label="Email"><Input value={draft.company.email} onChange={(e) => setCompany('email', e.target.value)} /></Field>
              <Field label="Сайт"><Input value={draft.company.website} onChange={(e) => setCompany('website', e.target.value)} /></Field>
              <Field label="Валюта"><Input value="KZT — казахстанский тенге (₸)" disabled /></Field>
              <div className="pt-2 text-[13px] font-semibold text-ink sm:col-span-2">Банковские реквизиты для счетов</div>
              <Field label="Банк"><Input value={draft.company.bank} onChange={(e) => setCompany('bank', e.target.value)} /></Field>
              <Field label="ИИК (IBAN)"><Input value={draft.company.iik} onChange={(e) => setCompany('iik', e.target.value)} className="font-mono" /></Field>
              <Field label="БИК"><Input value={draft.company.bik} onChange={(e) => setCompany('bik', e.target.value)} className="font-mono" /></Field>
              <Field label="Кбе"><Input value={draft.company.kbe} onChange={(e) => setCompany('kbe', e.target.value)} /></Field>
              <Field label="Руководитель (для подписи)" className="sm:col-span-2"><Input value={draft.company.director} onChange={(e) => setCompany('director', e.target.value)} /></Field>
            </Card>
          )}

          {tab === 'hours' && (
            <Card title="График работы" description="Используется в календаре записей и онлайн-записи" bodyClassName="divide-y divide-line border-t border-line">
              {draft.workHours.map((d, i) => (
                <div key={d.day} className="flex flex-wrap items-center gap-4 px-5 py-3">
                  <div className="w-36">
                    <Toggle
                      checked={d.enabled}
                      onChange={(v) => setDraft((s) => ({ ...s, workHours: s.workHours.map((w, j) => (j === i ? { ...w, enabled: v } : w)) }))}
                      label={DAYS[i]}
                    />
                  </div>
                  {d.enabled ? (
                    <div className="flex items-center gap-2">
                      <Input type="time" value={d.open} onChange={(e) => setDraft((s) => ({ ...s, workHours: s.workHours.map((w, j) => (j === i ? { ...w, open: e.target.value } : w)) }))} className="h-9 w-28" />
                      <span className="text-muted">—</span>
                      <Input type="time" value={d.close} onChange={(e) => setDraft((s) => ({ ...s, workHours: s.workHours.map((w, j) => (j === i ? { ...w, close: e.target.value } : w)) }))} className="h-9 w-28" />
                    </div>
                  ) : (
                    <Badge tone="gray">Выходной</Badge>
                  )}
                </div>
              ))}
            </Card>
          )}

          {tab === 'bays' && (
            <Card
              title="Посты и подъёмники"
              description="Колонки календаря записей. Специализация используется для автоподбора поста и в онлайн-записи."
              actions={
                <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setDraft((s) => ({ ...s, bays: [...s.bays, { id: uid('b'), name: `Пост ${s.bays.length + 1}`, type: 'Универсальный', active: true }] }))}>
                  Добавить пост
                </Button>
              }
              bodyClassName="divide-y divide-line border-t border-line"
            >
              {draft.bays.map((b, i) => (
                <div key={b.id} className="px-5 py-3">
                <div className="grid items-center gap-3 sm:grid-cols-[40px_160px_minmax(0,1fr)_auto_auto]">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-surface-3 font-mono text-sm font-semibold text-ink-2">{i + 1}</span>
                  <Input value={b.name} onChange={(e) => setDraft((s) => ({ ...s, bays: s.bays.map((x) => (x.id === b.id ? { ...x, name: e.target.value } : x)) }))} className="h-9" />
                  <Input value={b.type} onChange={(e) => setDraft((s) => ({ ...s, bays: s.bays.map((x) => (x.id === b.id ? { ...x, type: e.target.value } : x)) }))} className="h-9" />
                  <Toggle checked={b.active} onChange={(v) => setDraft((s) => ({ ...s, bays: s.bays.map((x) => (x.id === b.id ? { ...x, active: v } : x)) }))} />
                  <button onClick={() => setDraft((s) => ({ ...s, bays: s.bays.filter((x) => x.id !== b.id) }))} className="rounded-md p-1.5 text-muted hover:text-rose-600" aria-label="Удалить">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1 sm:pl-[52px]">
                  {SERVICE_CATEGORIES.map((c) => {
                    const on = b.categories?.includes(c) ?? false
                    const toggle = (cat: ServiceCategory) =>
                      setDraft((s) => ({
                        ...s,
                        bays: s.bays.map((x) =>
                          x.id === b.id ? { ...x, categories: on ? (x.categories ?? []).filter((y) => y !== cat) : [...(x.categories ?? []), cat] } : x,
                        ),
                      }))
                    return (
                      <button
                        key={c}
                        onClick={() => toggle(c)}
                        className={cn(
                          'h-6.5 rounded-md border px-2 text-xs font-medium transition-colors',
                          on ? 'border-accent/40 bg-accent/10 text-accent-ink' : 'border-line text-muted hover:text-ink',
                        )}
                      >
                        {c}
                      </button>
                    )
                  })}
                </div>
                </div>
              ))}
            </Card>
          )}

          {tab === 'booking' && (
            <Card
              title="Онлайн-запись"
              description="Страница, где клиенты сами выбирают услуги и свободное время. Её можно разместить на сайте, в 2GIS и Instagram, а позже — в BMW Town."
              actions={
                <a href="/booking" target="_blank" rel="noreferrer">
                  <Button size="sm" icon={<ExternalLink className="size-3.5" />}>Открыть страницу</Button>
                </a>
              }
              bodyClassName="px-5 pb-5 space-y-5"
            >
              <Toggle
                checked={draft.onlineBooking.enabled}
                onChange={(v) => setDraft((s) => ({ ...s, onlineBooking: { ...s.onlineBooking, enabled: v } }))}
                label="Принимать онлайн-записи"
                description="Если выключено, страница покажет телефон для записи"
              />
              <Toggle
                checked={draft.onlineBooking.autoConfirm}
                onChange={(v) => setDraft((s) => ({ ...s, onlineBooking: { ...s.onlineBooking, autoConfirm: v } }))}
                label="Подтверждать автоматически"
                description="Иначе запись попадает в «Записи → Обзвон» и ждёт подтверждения администратором"
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Минимум до визита, часов" hint="Нельзя записаться на ближайшие N часов">
                  <Input type="number" min={0} value={draft.onlineBooking.minLeadHours} onChange={(e) => setDraft((s) => ({ ...s, onlineBooking: { ...s.onlineBooking, minLeadHours: Number(e.target.value) } }))} />
                </Field>
                <Field label="Горизонт записи, дней">
                  <Input type="number" min={1} max={60} value={draft.onlineBooking.maxDaysAhead} onChange={(e) => setDraft((s) => ({ ...s, onlineBooking: { ...s.onlineBooking, maxDaysAhead: Number(e.target.value) } }))} />
                </Field>
              </div>
              <div className="rounded-xl bg-surface-2 p-4 text-[13px] text-ink-2">
                Ссылка для клиентов: <span className="font-mono text-ink">{draft.company.website}/booking</span>. Свободные окна считаются по графику, занятости и специализации постов.
              </div>
            </Card>
          )}

          {tab === 'loyalty' && (
            <Card
              title="Программа лояльности"
              description="Бонусы начисляются физлицам при закрытии заказ-наряда — процент от суммы работ после скидки. Уровень считается по сумме покупок за 12 месяцев."
              bodyClassName="px-5 pb-5 space-y-5"
            >
              <Toggle
                checked={draft.loyalty.enabled}
                onChange={(v) => setDraft((s) => ({ ...s, loyalty: { ...s.loyalty, enabled: v } }))}
                label="Программа включена"
                description="Если выключить, бонусы перестанут начисляться и списываться"
              />
              <div className="overflow-hidden rounded-xl border border-line">
                <table className="w-full text-sm">
                  <thead className="bg-surface-2 text-[11.5px] tracking-wide text-muted uppercase">
                    <tr>
                      <th className="h-9 pl-4 text-left font-medium">Уровень</th>
                      <th className="px-3 text-left font-medium">Покупки за 12 мес., от ₸</th>
                      <th className="pr-4 text-left font-medium">Бонусы с работ, %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {draft.loyalty.tiers.map((t, i) => {
                      const upd = (patch: Partial<typeof t>) =>
                        setDraft((s) => ({ ...s, loyalty: { ...s.loyalty, tiers: s.loyalty.tiers.map((x, j) => (j === i ? { ...x, ...patch } : x)) } }))
                      return (
                        <tr key={t.id}>
                          <td className="py-2 pl-4"><Input value={t.name} onChange={(e) => upd({ name: e.target.value })} className="h-8.5 w-36" /></td>
                          <td className="px-3 py-2"><Input type="number" value={t.minSpend} disabled={i === 0} onChange={(e) => upd({ minSpend: Number(e.target.value) })} className="num h-8.5 w-40" /></td>
                          <td className="py-2 pr-4"><Input type="number" min={0} max={30} value={t.accrual} onChange={(e) => upd({ accrual: Number(e.target.value) })} className="num h-8.5 w-24" /></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Оплата бонусами, % от заказ-наряда" hint="Максимальная доля, которую можно оплатить бонусами">
                  <Input type="number" min={0} max={100} value={draft.loyalty.maxRedeemPercent} onChange={(e) => setDraft((s) => ({ ...s, loyalty: { ...s.loyalty, maxRedeemPercent: Number(e.target.value) } }))} />
                </Field>
                <Field label="Подарок на день рождения, бонусов">
                  <Input type="number" min={0} step={500} value={draft.loyalty.birthdayBonus} onChange={(e) => setDraft((s) => ({ ...s, loyalty: { ...s.loyalty, birthdayBonus: Number(e.target.value) } }))} />
                </Field>
              </div>
            </Card>
          )}

          {tab === 'orders' && (
            <Card title="Заказ-наряды и цены" bodyClassName="px-5 pb-5 grid gap-4 sm:grid-cols-2">
              <Field label="Префикс номера" hint={`Пример: ${draft.orderPrefix}-001234`}>
                <Input value={draft.orderPrefix} onChange={(e) => setDraft((s) => ({ ...s, orderPrefix: e.target.value }))} className="font-mono" />
              </Field>
              <Field label="Стоимость нормо-часа, ₸" hint={fmtMoney(draft.normHourPrice)}>
                <Input type="number" value={draft.normHourPrice} onChange={(e) => setDraft((s) => ({ ...s, normHourPrice: Number(e.target.value) }))} />
              </Field>
              <div className="rounded-xl border border-line bg-surface-2 p-4 sm:col-span-2">
                <Toggle checked={draft.vatEnabled} onChange={(v) => setDraft((s) => ({ ...s, vatEnabled: v }))} label="Плательщик НДС" description="Выделять НДС в заказ-нарядах и счетах" />
              </div>
              {draft.vatEnabled && (
                <Field label="Ставка НДС, %">
                  <Input type="number" value={draft.vatRate} onChange={(e) => setDraft((s) => ({ ...s, vatRate: Number(e.target.value) }))} />
                </Field>
              )}
            </Card>
          )}

          {tab === 'notifications' && (
            <Card title="Уведомления клиентам" description="Каналы будут работать после подключения интеграций" bodyClassName="px-5 pb-5 space-y-5">
              {(
                [
                  ['smsReminder', 'SMS-напоминание о записи', 'Отправляется клиенту перед визитом'],
                  ['whatsappReminder', 'WhatsApp-напоминание', 'Через WhatsApp Business API'],
                  ['serviceReminder', 'Напоминание о плановом ТО', 'По дате и пробегу из карточки автомобиля'],
                  ['reviewRequest', 'Запрос отзыва после визита', 'Ссылка на 2GIS и Google Maps'],
                  ['emailReports', 'Ежедневный отчёт владельцу', 'Выручка, загрузка, закрытые заказы — на email'],
                ] as const
              ).map(([k, label, desc]) => (
                <Toggle
                  key={k}
                  checked={draft.notifications[k]}
                  onChange={(v) => setDraft((s) => ({ ...s, notifications: { ...s.notifications, [k]: v } }))}
                  label={label}
                  description={desc}
                />
              ))}
              <Field label="За сколько часов напоминать о записи" className="max-w-xs">
                <Input type="number" value={draft.notifications.reminderHours} onChange={(e) => setDraft((s) => ({ ...s, notifications: { ...s.notifications, reminderHours: Number(e.target.value) } }))} />
              </Field>
            </Card>
          )}

          {tab === 'integrations' && <Integrations />}
          {tab === 'data' && <DataTab />}
        </div>
      </div>
    </div>
  )
}

function Integrations() {
  const integrations = useData((s) => s.settings.integrations)
  const updateSettings = useData((s) => s.updateSettings)
  const toast = useUI((s) => s.toast)
  const bmw = integrations.find((i) => i.id === 'bmwtown')
  const others = integrations.filter((i) => i.id !== 'bmwtown')

  const STATUS: Record<string, ReactNode> = {
    connected: <Badge tone="green" dot>Подключено</Badge>,
    available: <Badge tone="gray">Доступно</Badge>,
    planned: <Badge tone="violet">Запланировано</Badge>,
  }

  return (
    <>
      {bmw && (
        <div className="relative overflow-hidden rounded-2xl border border-graphite-line bg-graphite p-6 text-white">
          <div className="blueprint pointer-events-none absolute inset-0 opacity-[.06] invert" />
          <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-sky-500/20 blur-3xl" />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-start">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/[.06] font-mono text-sm font-semibold tracking-wider">
              BMW
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-lg font-semibold">BMW Town</h3>
                <Badge tone="violet">Следующий этап</Badge>
              </div>
              <p className="mt-1.5 max-w-2xl text-sm text-white/60">{bmw.description}. Модель данных CRM уже совместима: клиенты, автомобили (VIN, кузов), записи и заказ-наряды имеют стабильные идентификаторы для синхронизации.</p>
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {[
                  ['Клиенты и авто', 'Двусторонняя синхронизация карточек по VIN и телефону'],
                  ['Онлайн-запись', 'Записи из BMW Town попадают в календарь с источником «BMW Town»'],
                  ['История сервиса', 'Выполненные работы видны владельцу в BMW Town'],
                ].map(([t, d]) => (
                  <div key={t} className="rounded-xl border border-white/10 bg-white/[.04] p-3">
                    <div className="flex items-center gap-1.5 text-[13px] font-medium"><ArrowLeftRight className="size-3.5 text-accent" /> {t}</div>
                    <p className="mt-1 text-xs text-white/50">{d}</p>
                  </div>
                ))}
              </div>
            </div>
            <Button variant="primary" onClick={() => toast('Интеграция запланирована', 'Подключение BMW Town — следующий этап разработки', 'info')}>
              Подготовить подключение
            </Button>
          </div>
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {others.map((i) => (
          <div key={i.id} className="flex items-start gap-4 rounded-2xl border border-line bg-surface p-5">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-3 font-mono text-xs font-semibold text-ink-2">
              {i.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ink">{i.name}</span>
                {STATUS[i.status]}
              </div>
              <p className="mt-1 text-[13px] text-muted">{i.description}</p>
              {i.status !== 'planned' && (
                <Button
                  size="sm"
                  variant={i.status === 'connected' ? 'ghost' : 'secondary'}
                  className="mt-3"
                  onClick={() => {
                    const next = i.status === 'connected' ? 'available' : 'connected'
                    updateSettings({ integrations: integrations.map((x) => (x.id === i.id ? { ...x, status: next } : x)) })
                    toast(next === 'connected' ? `${i.name} подключён (демо)` : `${i.name} отключён`, undefined, 'info')
                  }}
                >
                  {i.status === 'connected' ? 'Отключить' : 'Подключить'}
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function DataTab() {
  const state = useData()
  const toast = useUI((s) => s.toast)
  const [confirm, setConfirm] = useState(false)

  const exportJson = () => {
    const { clients, vehicles, employees, services, appointments, workOrders, settings } = state
    const blob = new Blob([JSON.stringify({ clients, vehicles, employees, services, appointments, workOrders, settings }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `autoservice-crm-${todayISO()}.json`
    a.click()
    toast('Экспорт готов', 'JSON со всеми данными CRM')
  }

  const counts: [string, number][] = [
    ['Клиенты', state.clients.length],
    ['Автомобили', state.vehicles.length],
    ['Записи', state.appointments.length],
    ['Заказ-наряды', state.workOrders.length],
    ['Услуги', state.services.length],
    ['Сотрудники', state.employees.length],
  ]

  return (
    <>
      <Card title="Данные прототипа" description="Сейчас данные хранятся только в этом браузере (localStorage). На следующем этапе подключается backend и база данных." bodyClassName="px-5 pb-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {counts.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-surface-2 p-3">
              <div className="text-xs text-muted">{k}</div>
              <div className="num mt-0.5 text-lg font-semibold text-ink">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button icon={<Download className="size-4" />} onClick={exportJson}>
            Экспорт JSON
          </Button>
          <Button variant="danger" icon={<RotateCcw className="size-4" />} onClick={() => setConfirm(true)}>
            Сбросить демо-данные
          </Button>
        </div>
      </Card>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        size="sm"
        title="Сбросить демо-данные?"
        description="Все изменения, сделанные в прототипе, будут удалены и заменены исходными тестовыми данными."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Отмена</Button>
            <Button
              variant="danger"
              onClick={() => {
                state.resetDemo()
                setConfirm(false)
                toast('Демо-данные восстановлены')
                setTimeout(() => window.location.reload(), 400)
              }}
            >
              Сбросить
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-2">Действие нельзя отменить.</p>
      </Modal>
    </>
  )
}
