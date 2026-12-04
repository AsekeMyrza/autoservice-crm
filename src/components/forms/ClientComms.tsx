import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { CircleAlert, Gift, Megaphone, MessageCircle, Send } from 'lucide-react'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { useClientInsights, useLookups, clientTitle } from '../../store/selectors'
import { Modal } from '../ui/overlays'
import { Avatar, Badge, Button, Field, Input, Segmented, Select, Textarea } from '../ui/primitives'
import { cn, fmtDateTime, fmtMoney, fmtNum, nWord } from '../../lib/utils'
import {
  CHANNEL_LABEL,
  SEGMENTS,
  SMS_PRICE,
  TEMPLATES,
  TEMPLATE_VARS,
  TIER_TONE,
  campaignStats,
  fmtBonus,
  renderTemplate,
  segmentLabel,
  smsParts,
  type SegmentId,
} from '../../lib/clients'
import type { Client, MessageChannel } from '../../types'

const STATUS: Record<string, { label: string; tone: 'gray' | 'green' | 'blue' | 'red' }> = {
  sent: { label: 'Отправлено', tone: 'gray' },
  delivered: { label: 'Доставлено', tone: 'blue' },
  read: { label: 'Прочитано', tone: 'green' },
  failed: { label: 'Не доставлено', tone: 'red' },
}

/** Редактор текста с переменными и предпросмотром для конкретного клиента */
function MessageEditor({
  text,
  setText,
  channel,
  preview,
}: {
  text: string
  setText: (t: string) => void
  channel: MessageChannel
  preview?: string
}) {
  return (
    <div className="space-y-2">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-28 text-[13px]" placeholder="Текст сообщения" />
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-muted">Вставить:</span>
        {TEMPLATE_VARS.map((v) => (
          <button key={v} type="button" onClick={() => setText(`${text}${text.endsWith(' ') || !text ? '' : ' '}${v}`)} className="rounded-md bg-surface-3 px-1.5 py-0.5 font-mono text-[11px] text-ink-2 hover:bg-line">
            {v}
          </button>
        ))}
      </div>
      {preview !== undefined && (
        <div className="rounded-xl border border-line bg-surface-2 p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
            <span>Так увидит клиент · {CHANNEL_LABEL[channel]}</span>
            {channel === 'sms' && <span className="num">{preview.length} симв. · {smsParts(preview)} SMS</span>}
          </div>
          <div
            className={cn(
              'max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap',
              channel === 'whatsapp' ? 'rounded-tl-sm bg-emerald-500/12 text-ink' : 'bg-surface text-ink ring-1 ring-line',
            )}
          >
            {preview || <span className="text-muted">Пустое сообщение</span>}
          </div>
        </div>
      )}
    </div>
  )
}

// ─────────── Конструктор рассылки ───────────
export function CampaignForm({
  segment: initialSegment,
  clientIds,
  templateId,
  onClose,
}: {
  segment?: string
  clientIds?: string[]
  templateId?: string
  onClose: () => void
}) {
  const clients = useData((s) => s.clients)
  const vehicles = useData((s) => s.vehicles)
  const settings = useData((s) => s.settings)
  const createCampaign = useData((s) => s.createCampaign)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const insights = useClientInsights()

  const startTpl = TEMPLATES.find((t) => t.id === (templateId ?? (initialSegment === 'service_due' ? 'service' : initialSegment === 'lost' || initialSegment === 'at_risk' ? 'winback' : initialSegment === 'birthday' ? 'birthday' : 'winter')))!
  const [mode, setMode] = useState<'segment' | 'selected'>(clientIds?.length ? 'selected' : 'segment')
  const [segment, setSegment] = useState<SegmentId>((initialSegment as SegmentId) || 'all')
  const [channel, setChannel] = useState<MessageChannel>('whatsapp')
  const [tpl, setTpl] = useState(startTpl.id)
  const [text, setText] = useState(startTpl.text)
  const [name, setName] = useState(startTpl.id === 'custom' ? '' : startTpl.name)
  const [onlyConsent, setOnlyConsent] = useState(true)
  const [previewIdx, setPreviewIdx] = useState(0)

  const audience = useMemo(
    () => (mode === 'selected' ? clients.filter((c) => clientIds?.includes(c.id)) : clients.filter((c) => insights.get(c.id)?.segments.includes(segment))),
    [mode, clients, clientIds, insights, segment],
  )
  const excludedConsent = onlyConsent ? audience.filter((c) => !c.consentSms) : []
  const excludedEmail = channel === 'email' ? audience.filter((c) => !c.email && !excludedConsent.includes(c)) : []
  const recipients = audience.filter((c) => !excludedConsent.includes(c) && !excludedEmail.includes(c))
  const sample: Client | undefined = recipients[previewIdx % Math.max(1, recipients.length)]
  const vehicleOf = (c?: Client) => vehicles.find((v) => v.clientId === c?.id)
  const preview = renderTemplate(text, { client: sample, vehicle: vehicleOf(sample), settings })
  const avgParts = recipients.length
    ? Math.round(recipients.reduce((s, c) => s + smsParts(renderTemplate(text, { client: c, vehicle: vehicleOf(c), settings })), 0) / recipients.length * 10) / 10
    : 0

  const send = () => {
    if (!recipients.length || !text.trim()) return
    const label = mode === 'selected' ? `Выбранные клиенты (${recipients.length})` : segmentLabel(segment)
    createCampaign(
      { name: name.trim() || `Рассылка от ${new Date().toLocaleDateString('ru-RU')}`, segment: mode === 'selected' ? 'selected' : segment, segmentLabel: label, channel, text },
      recipients.map((c) => ({ clientId: c.id, text: renderTemplate(text, { client: c, vehicle: vehicleOf(c), settings }) })),
    )
    toast('Рассылка отправлена (демо)', `${nWord(recipients.length, 'получатель', 'получателя', 'получателей')} · ${CHANNEL_LABEL[channel]}`)
    onClose()
    navigate('/clients?tab=campaigns')
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      icon={<Megaphone className="size-4.5" />}
      title="Новая рассылка"
      description="Сегмент или выбранные клиенты, канал, шаблон с подстановками"
      footer={
        <>
          <span className="mr-auto text-sm text-muted">
            {nWord(recipients.length, 'получатель', 'получателя', 'получателей')}
            {channel === 'sms' && recipients.length > 0 && <> · ≈ {fmtMoney(recipients.length * avgParts * SMS_PRICE)} по тарифу</>}
          </span>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button variant="primary" icon={<Send className="size-4" />} disabled={!recipients.length || !text.trim()} onClick={send}>
            Отправить
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-4">
          <Field label="Название рассылки">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Например, «Подготовка к зиме»" />
          </Field>
          <div>
            <div className="mb-1.5 text-[13px] font-medium text-ink-2">Аудитория</div>
            {clientIds?.length ? (
              <Segmented
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'selected', label: `Выбранные (${clientIds.length})` },
                  { value: 'segment', label: 'Сегмент' },
                ]}
              />
            ) : null}
            {mode === 'segment' && (
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {SEGMENTS.map((s) => {
                  const n = clients.filter((c) => insights.get(c.id)?.segments.includes(s.id)).length
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSegment(s.id)}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors',
                        segment === s.id ? 'border-accent bg-accent/[.06] text-ink' : 'border-line text-ink-2 hover:border-line-strong',
                      )}
                    >
                      <span className="truncate">{s.label}</span>
                      <span className="num text-xs text-muted">{n}</span>
                    </button>
                  )
                })}
              </div>
            )}
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-[13px] text-ink-2">
              <input type="checkbox" checked={onlyConsent} onChange={(e) => setOnlyConsent(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
              Только с согласием на рассылки
            </label>
            {(excludedConsent.length > 0 || excludedEmail.length > 0) && (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
                <CircleAlert className="mt-px size-3.5 shrink-0" />
                Исключено: {excludedConsent.length > 0 && `${excludedConsent.length} без согласия`}
                {excludedConsent.length > 0 && excludedEmail.length > 0 && ', '}
                {excludedEmail.length > 0 && `${excludedEmail.length} без email`}
              </p>
            )}
          </div>
          <div>
            <div className="mb-1.5 text-[13px] font-medium text-ink-2">Канал</div>
            <Segmented<MessageChannel>
              value={channel}
              onChange={setChannel}
              options={[
                { value: 'whatsapp', label: 'WhatsApp' },
                { value: 'sms', label: 'SMS' },
                { value: 'email', label: 'Email' },
              ]}
            />
          </div>
          {recipients.length > 0 && (
            <div className="rounded-xl border border-line p-3">
              <div className="mb-2 text-xs text-muted">Получатели</div>
              <div className="flex flex-wrap gap-1">
                {recipients.slice(0, 12).map((c) => (
                  <span key={c.id} className="rounded-md bg-surface-3 px-2 py-0.5 text-xs text-ink-2">{clientTitle(c)}</span>
                ))}
                {recipients.length > 12 && <span className="px-1 text-xs text-muted">и ещё {recipients.length - 12}</span>}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <Field label="Шаблон">
            <Select
              value={tpl}
              onChange={(e) => {
                const t = TEMPLATES.find((x) => x.id === e.target.value)!
                setTpl(t.id)
                if (t.id !== 'custom') {
                  setText(t.text)
                  setName(t.name)
                }
              }}
            >
              {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
          <MessageEditor text={text} setText={setText} channel={channel} preview={preview} />
          {recipients.length > 1 && (
            <button type="button" onClick={() => setPreviewIdx((i) => i + 1)} className="text-xs font-medium text-accent-ink hover:underline">
              Показать для другого получателя ({clientTitle(sample)})
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

// ─────────── Результаты рассылки ───────────
export function CampaignView({ id, onClose }: { id: string; onClose: () => void }) {
  const c = useData((s) => s.campaigns.find((x) => x.id === id))
  const messages = useData((s) => s.messages)
  const appointments = useData((s) => s.appointments)
  const navigate = useNavigate()
  const L = useLookups()
  if (!c) return null
  const st = campaignStats(c, messages, appointments)
  const msgs = messages.filter((m) => m.campaignId === c.id)
  const pct = (a: number) => (st.total ? `${Math.round((a / st.total) * 100)}%` : '—')
  return (
    <Modal open onClose={onClose} size="lg" icon={<Megaphone className="size-4.5" />} title={c.name} description={`${CHANNEL_LABEL[c.channel]} · ${fmtDateTime(c.sentAt)} · ${c.segmentLabel}`}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['Отправлено', String(st.total)],
            ['Доставлено', pct(st.delivered)],
            ['Прочитано', c.channel === 'sms' ? '—' : pct(st.read)],
            ['Записались', String(st.booked)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-surface-2 p-3">
              <div className="text-xs text-muted">{k}</div>
              <div className="num mt-0.5 text-lg font-semibold text-ink">{v}</div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-line bg-surface-2 p-3 text-[13px] whitespace-pre-wrap text-ink-2">{c.text}</div>
        <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {msgs.map((m) => {
            const client = L.client.get(m.clientId)
            return (
              <li key={m.id}>
                <button onClick={() => (onClose(), navigate(`/clients/${m.clientId}`))} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
                  <Avatar name={clientTitle(client)} size={26} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{clientTitle(client)}</span>
                  {st.bookedIds.has(m.clientId) && <Badge tone="orange">Записался</Badge>}
                  <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Modal>
  )
}

// ─────────── Сообщение одному клиенту ───────────
export function MessageForm({ clientId, templateId, onClose }: { clientId: string; templateId?: string; onClose: () => void }) {
  const client = useData((s) => s.clients.find((c) => c.id === clientId))
  const vehicles = useData((s) => s.vehicles)
  const settings = useData((s) => s.settings)
  const sendMessages = useData((s) => s.sendMessages)
  const toast = useUI((s) => s.toast)
  const vehicle = vehicles.find((v) => v.clientId === clientId)
  const start = TEMPLATES.find((t) => t.id === (templateId ?? 'custom'))!
  const [tpl, setTpl] = useState(start.id)
  const [channel, setChannel] = useState<MessageChannel>('whatsapp')
  const [text, setText] = useState(start.text || `Здравствуйте, {имя}! `)
  if (!client) return null
  const rendered = renderTemplate(text, { client, vehicle, settings })
  const blocked = channel === 'email' && !client.email
  return (
    <Modal
      open
      onClose={onClose}
      icon={<MessageCircle className="size-4.5" />}
      title={`Сообщение: ${clientTitle(client)}`}
      description={`${client.phone}${client.email ? ` · ${client.email}` : ''}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button
            variant="primary"
            icon={<Send className="size-4" />}
            disabled={!rendered.trim() || blocked}
            onClick={() => {
              sendMessages([{ clientId, text: rendered }], channel)
              toast('Сообщение отправлено (демо)', `${CHANNEL_LABEL[channel]} · ${clientTitle(client)}`)
              onClose()
            }}
          >
            Отправить
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!client.consentSms && (
          <p className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[13px] text-amber-700 dark:text-amber-300">
            <CircleAlert className="size-4 shrink-0" /> Клиент не давал согласия на рекламные рассылки — отправляйте только сервисные сообщения.
          </p>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <Segmented<MessageChannel>
            value={channel}
            onChange={setChannel}
            options={[
              { value: 'whatsapp', label: 'WhatsApp' },
              { value: 'sms', label: 'SMS' },
              { value: 'email', label: 'Email' },
            ]}
          />
          <Select
            value={tpl}
            onChange={(e) => {
              const t = TEMPLATES.find((x) => x.id === e.target.value)!
              setTpl(t.id)
              if (t.text) setText(t.text)
            }}
            className="h-9 w-auto min-w-48 flex-1"
          >
            {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </div>
        {blocked && <p className="text-[13px] text-rose-600">У клиента не указан email</p>}
        <MessageEditor text={text} setText={setText} channel={channel} preview={rendered} />
      </div>
    </Modal>
  )
}

// ─────────── Ручное начисление / списание бонусов ───────────
export function BonusForm({ clientId, onClose }: { clientId: string; onClose: () => void }) {
  const client = useData((s) => s.clients.find((c) => c.id === clientId))
  const adjustBonus = useData((s) => s.adjustBonus)
  const toast = useUI((s) => s.toast)
  const insights = useClientInsights()
  const [mode, setMode] = useState<'add' | 'remove'>('add')
  const [amount, setAmount] = useState(5000)
  const [reason, setReason] = useState('Компенсация за ожидание')
  if (!client) return null
  const ins = insights.get(clientId)
  const tooMuch = mode === 'remove' && amount > client.bonus
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      icon={<Gift className="size-4.5" />}
      title="Бонусы клиента"
      description={clientTitle(client)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button
            variant="primary"
            disabled={amount <= 0 || tooMuch || !reason.trim()}
            onClick={() => {
              adjustBonus(clientId, mode === 'add' ? amount : -amount, reason.includes('день рождения') ? 'gift' : 'manual', reason)
              toast(mode === 'add' ? 'Бонусы начислены' : 'Бонусы списаны', `${mode === 'add' ? '+' : '−'}${fmtNum(amount)} · ${clientTitle(client)}`)
              onClose()
            }}
          >
            {mode === 'add' ? 'Начислить' : 'Списать'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl bg-surface-2 p-3">
          <div>
            <div className="text-xs text-muted">Баланс</div>
            <div className="num font-display text-xl font-semibold text-ink">{fmtBonus(client.bonus)}</div>
          </div>
          {ins && <Badge tone={TIER_TONE[ins.tier.id]}>{ins.tier.name} · {ins.tier.accrual}%</Badge>}
        </div>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'add', label: 'Начислить' },
            { value: 'remove', label: 'Списать' },
          ]}
        />
        <Field label="Количество бонусов" error={tooMuch ? 'Больше, чем на счёте' : undefined}>
          <Input type="number" min={0} step={500} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="num" />
        </Field>
        <Field label="Причина">
          <Select value={reason} onChange={(e) => setReason(e.target.value)}>
            {['Компенсация за ожидание', 'Подарок на день рождения', 'Акция «Приведи друга»', 'Ошибка начисления', 'Списание по просьбе клиента'].map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}
