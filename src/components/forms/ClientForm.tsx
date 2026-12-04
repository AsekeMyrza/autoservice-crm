import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Building2, CircleAlert, User, UserPlus } from 'lucide-react'
import { clientTitle } from '../../store/selectors'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { Modal } from '../ui/overlays'
import { Button, Field, Input, Select, Textarea, Toggle, Segmented } from '../ui/primitives'
import { cn, formatPhone } from '../../lib/utils'
import { CLIENT_STATUS } from '../../lib/meta'
import { MAKES } from './VehicleForm'
import type { Client, ClientSource, ClientStatus, ClientType } from '../../types'

const SOURCES: ClientSource[] = ['Повторный', 'Рекомендация', 'Instagram', '2GIS', 'Сайт', 'BMW Town', 'Проезжали мимо']
const TAG_POOL = ['Постоянный', 'Оригинальные запчасти', 'Предпочитает WhatsApp', 'BMW-клуб', 'Требует звонка', 'Корпоративный']

export function ClientForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const existing = useData((s) => s.clients.find((c) => c.id === id))
  const addClient = useData((s) => s.addClient)
  const updateClient = useData((s) => s.updateClient)
  const addVehicle = useData((s) => s.addVehicle)
  const clients = useData((s) => s.clients)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()

  const [f, setF] = useState<Omit<Client, 'id' | 'createdAt'>>(
    existing ?? {
      type: 'individual',
      name: '',
      phone: '+7 ',
      email: '',
      source: 'Повторный',
      status: 'active',
      tags: [],
      discount: 0,
      bonus: 0,
      notes: '',
      consentSms: true,
    },
  )
  const [withCar, setWithCar] = useState(!id)
  const [car, setCar] = useState({ make: 'BMW', model: '', year: String(new Date().getFullYear() - 3), plate: '', vin: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))
  // Защита от дублей: клиент с таким же телефоном уже есть в базе
  const digits = (p: string) => p.replace(/\D/g, '').replace(/^8/, '7')
  const dup = digits(f.phone).length === 11 ? clients.find((c) => c.id !== id && digits(c.phone) === digits(f.phone)) : undefined

  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Укажите имя клиента'
    if (f.phone.replace(/\D/g, '').length < 11) e.phone = 'Телефон в формате +7 7XX XXX XX XX'
    if (f.type === 'company' && !f.company?.trim()) e.company = 'Укажите название компании'
    if (withCar && !id && !car.model.trim()) e.model = 'Укажите модель'
    if (withCar && !id && !car.plate.trim()) e.plate = 'Укажите госномер'
    setErrors(e)
    if (Object.keys(e).length) return

    const data = { ...f, phone: formatPhone(f.phone) }
    if (id) {
      updateClient(id, data)
      toast('Изменения сохранены', data.name)
      onClose()
      return
    }
    const c = addClient(data)
    if (withCar) {
      addVehicle({
        clientId: c.id,
        make: car.make,
        model: car.model,
        year: Number(car.year) || new Date().getFullYear(),
        vin: car.vin.toUpperCase(),
        plate: car.plate.toUpperCase(),
        color: '—',
        mileage: 0,
        engine: '—',
        fuel: 'Бензин',
        transmission: 'АКПП',
      })
    }
    toast('Клиент добавлен', withCar ? `${c.name} · ${car.make} ${car.model}` : c.name)
    onClose()
    navigate(`/clients/${c.id}`)
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={<UserPlus className="size-4.5" />}
      title={id ? 'Редактировать клиента' : 'Новый клиент'}
      description={id ? existing?.name : 'Карточка клиента и, при необходимости, его автомобиль'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={submit}>
            {id ? 'Сохранить' : dup ? 'Всё равно создать' : 'Добавить клиента'}
          </Button>
        </>
      }
    >
      <datalist id="makes">
        {MAKES.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <div className="space-y-5">
        <Segmented<ClientType>
          value={f.type}
          onChange={(v) => set('type', v)}
          options={[
            { value: 'individual', label: <><User className="size-3.5" /> Физическое лицо</> },
            { value: 'company', label: <><Building2 className="size-3.5" /> Юридическое лицо</> },
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {f.type === 'company' && (
            <>
              <Field label="Компания" required error={errors.company}>
                <Input value={f.company ?? ''} onChange={(e) => set('company', e.target.value)} placeholder="ТОО «…»" />
              </Field>
              <Field label="БИН">
                <Input value={f.bin ?? ''} onChange={(e) => set('bin', e.target.value)} placeholder="12 цифр" maxLength={12} />
              </Field>
            </>
          )}
          <Field label={f.type === 'company' ? 'Контактное лицо' : 'ФИО'} required error={errors.name}>
            <Input value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Имя Фамилия" autoFocus />
          </Field>
          <Field label="Телефон" required error={errors.phone}>
            <Input value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+7 7XX XXX XX XX" inputMode="tel" />
          </Field>
          {dup && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800 sm:col-span-2 dark:text-amber-200">
              <CircleAlert className="size-4 shrink-0" />
              <span className="flex-1">
                С этим телефоном уже есть клиент: <b>{clientTitle(dup)}</b>
              </span>
              <button type="button" onClick={() => (onClose(), navigate(`/clients/${dup.id}`))} className="font-medium underline underline-offset-2">
                Открыть карточку
              </button>
            </div>
          )}
          <Field label="Email">
            <Input value={f.email ?? ''} onChange={(e) => set('email', e.target.value)} placeholder="mail@example.kz" type="email" />
          </Field>
          {f.type === 'individual' && (
            <Field label="Дата рождения" hint="Для поздравлений и бонусов">
              <Input type="date" value={f.birthday ?? ''} onChange={(e) => set('birthday', e.target.value)} />
            </Field>
          )}
          <Field label="Источник">
            <Select value={f.source} onChange={(e) => set('source', e.target.value as ClientSource)}>
              {SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="Статус">
            <Select value={f.status} onChange={(e) => set('status', e.target.value as ClientStatus)}>
              {Object.entries(CLIENT_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Скидка на работы, %">
            <Input type="number" min={0} max={50} value={f.discount} onChange={(e) => set('discount', Number(e.target.value))} />
          </Field>
        </div>

        <div>
          <div className="mb-1.5 text-[13px] font-medium text-ink-2">Теги</div>
          <div className="flex flex-wrap gap-1.5">
            {TAG_POOL.map((t) => {
              const on = f.tags.includes(t)
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => set('tags', on ? f.tags.filter((x) => x !== t) : [...f.tags, t])}
                  className={cn(
                    'h-7 rounded-full border px-3 text-xs font-medium transition-colors',
                    on ? 'border-accent bg-accent/10 text-accent-ink' : 'border-line text-muted hover:border-line-strong hover:text-ink',
                  )}
                >
                  {t}
                </button>
              )
            })}
          </div>
        </div>

        <Field label="Заметка">
          <Textarea value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Предпочтения клиента, договорённости…" />
        </Field>

        <div className="rounded-xl border border-line bg-surface-2 p-4">
          <Toggle
            checked={f.consentSms}
            onChange={(v) => set('consentSms', v)}
            label="Согласие на уведомления"
            description="SMS и WhatsApp-напоминания о записи и ТО"
          />
        </div>

        {!id && (
          <div className="rounded-xl border border-dashed border-line-strong p-4">
            <Toggle checked={withCar} onChange={setWithCar} label="Сразу добавить автомобиль" description="Остальные данные можно заполнить позже в карточке авто" />
            {withCar && (
              <div className="mt-4 grid animate-rise gap-3 sm:grid-cols-6">
                <Field label="Марка" className="sm:col-span-2">
                  <Input value={car.make} onChange={(e) => setCar({ ...car, make: e.target.value })} list="makes" />
                </Field>
                <Field label="Модель" required error={errors.model} className="sm:col-span-3">
                  <Input value={car.model} onChange={(e) => setCar({ ...car, model: e.target.value })} placeholder="X5 xDrive40i" />
                </Field>
                <Field label="Год" className="sm:col-span-1">
                  <Input value={car.year} onChange={(e) => setCar({ ...car, year: e.target.value })} inputMode="numeric" />
                </Field>
                <Field label="Госномер" required error={errors.plate} className="sm:col-span-2">
                  <Input value={car.plate} onChange={(e) => setCar({ ...car, plate: e.target.value })} placeholder="777 ABC 02" className="font-mono uppercase" />
                </Field>
                <Field label="VIN" className="sm:col-span-4">
                  <Input value={car.vin} onChange={(e) => setCar({ ...car, vin: e.target.value })} maxLength={17} placeholder="17 символов" className="font-mono uppercase" />
                </Field>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
