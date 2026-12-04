import { useState } from 'react'
import { UserCog, Wrench } from 'lucide-react'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { Modal } from '../ui/overlays'
import { Button, Field, Input, Segmented, Select, Textarea, Toggle } from '../ui/primitives'
import { fmtMonthKey, monthKey, shiftMonth } from '../../lib/staff'
import { EMP_STATUS, ROLES, SERVICE_CATEGORIES } from '../../lib/meta'
import { formatPhone, todayISO } from '../../lib/utils'
import type { Employee, EmployeeStatus, Role, SalaryType, Service, ServiceCategory } from '../../types'

export function ServiceForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const existing = useData((s) => s.services.find((x) => x.id === id))
  const addService = useData((s) => s.addService)
  const updateService = useData((s) => s.updateService)
  const normHourPrice = useData((s) => s.settings.normHourPrice)
  const toast = useUI((s) => s.toast)
  const [f, setF] = useState<Omit<Service, 'id'>>(
    existing ?? { code: '', name: '', category: 'ТО', price: 10000, durationMin: 60, normHours: 1, description: '', active: true },
  )
  const [error, setError] = useState('')
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))

  const submit = () => {
    if (!f.name.trim()) return setError('Укажите название услуги')
    if (id) updateService(id, f)
    else addService({ ...f, code: f.code || `NEW-${Math.floor(Math.random() * 900 + 100)}` })
    toast(id ? 'Услуга обновлена' : 'Услуга добавлена', f.name)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={<Wrench className="size-4.5" />}
      title={id ? 'Редактировать услугу' : 'Новая услуга'}
      description="Цена и норматив используются в записях и заказ-нарядах"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button variant="primary" onClick={submit}>{id ? 'Сохранить' : 'Добавить услугу'}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Название" required error={error} className="sm:col-span-3">
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} autoFocus />
        </Field>
        <Field label="Код" className="sm:col-span-1">
          <Input value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase())} className="font-mono" placeholder="TO-09" />
        </Field>
        <Field label="Категория" className="sm:col-span-2">
          <Select value={f.category} onChange={(e) => set('category', e.target.value as ServiceCategory)}>
            {SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Цена, ₸" className="sm:col-span-2" hint={`≈ ${(f.price / normHourPrice).toFixed(1)} н/ч по ставке ${normHourPrice.toLocaleString('ru-RU')} ₸`}>
          <Input type="number" value={f.price} onChange={(e) => set('price', Number(e.target.value))} className="num" />
        </Field>
        <Field label="Длительность, мин" className="sm:col-span-2">
          <Input
            type="number"
            step={15}
            value={f.durationMin}
            onChange={(e) => {
              const m = Number(e.target.value)
              setF((p) => ({ ...p, durationMin: m, normHours: Math.round((m / 60) * 10) / 10 }))
            }}
          />
        </Field>
        <Field label="Нормо-часы" className="sm:col-span-2">
          <Input type="number" step={0.1} value={f.normHours} onChange={(e) => set('normHours', Number(e.target.value))} />
        </Field>
        <Field label="Описание" className="sm:col-span-4">
          <Textarea value={f.description ?? ''} onChange={(e) => set('description', e.target.value)} placeholder="Что входит в услугу" />
        </Field>
        <div className="rounded-xl border border-line bg-surface-2 p-4 sm:col-span-4">
          <Toggle checked={f.active} onChange={(v) => set('active', v)} label="Услуга активна" description="Неактивные услуги не отображаются при записи" />
        </div>
      </div>
    </Modal>
  )
}

export function EmployeeForm({ id, onClose }: { id?: string; onClose: () => void }) {
  const existing = useData((s) => s.employees.find((x) => x.id === id))
  const addEmployee = useData((s) => s.addEmployee)
  const updateEmployee = useData((s) => s.updateEmployee)
  const toast = useUI((s) => s.toast)
  const [f, setF] = useState<Omit<Employee, 'id'>>(
    existing ?? {
      name: '',
      role: 'mechanic',
      phone: '+7 ',
      email: '',
      skills: [],
      status: 'active',
      hiredAt: todayISO(),
      salaryType: 'percent',
      percent: 35,
      salaryFixed: 0,
      rating: 5,
    },
  )
  const [skills, setSkills] = useState(f.skills.join(', '))
  const [error, setError] = useState('')
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))

  const submit = () => {
    if (!f.name.trim()) return setError('Укажите ФИО')
    const data = { ...f, phone: formatPhone(f.phone), skills: skills.split(',').map((s) => s.trim()).filter(Boolean) }
    if (id) updateEmployee(id, data)
    else addEmployee(data)
    toast(id ? 'Данные сотрудника обновлены' : 'Сотрудник добавлен', f.name)
    onClose()
  }

  return (
    <Modal
      open
      onClose={onClose}
      icon={<UserCog className="size-4.5" />}
      title={id ? 'Редактировать сотрудника' : 'Новый сотрудник'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button variant="primary" onClick={submit}>{id ? 'Сохранить' : 'Добавить сотрудника'}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="ФИО" required error={error} className="sm:col-span-2">
          <Input value={f.name} onChange={(e) => set('name', e.target.value)} autoFocus />
        </Field>
        <Field label="Роль">
          <Select value={f.role} onChange={(e) => set('role', e.target.value as Role)}>
            {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </Field>
        <Field label="Статус">
          <Select value={f.status} onChange={(e) => set('status', e.target.value as EmployeeStatus)}>
            {Object.entries(EMP_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
        </Field>
        <Field label="Телефон">
          <Input value={f.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" />
        </Field>
        <Field label="Email">
          <Input value={f.email} onChange={(e) => set('email', e.target.value)} type="email" />
        </Field>
        <Field label="Схема оплаты">
          <Select value={f.salaryType} onChange={(e) => set('salaryType', e.target.value as SalaryType)}>
            <option value="fixed">Оклад</option>
            <option value="percent">Процент от работ</option>
            <option value="mixed">Оклад + процент</option>
          </Select>
        </Field>
        <Field label="Дата приёма">
          <Input type="date" value={f.hiredAt} onChange={(e) => set('hiredAt', e.target.value)} />
        </Field>
        {f.salaryType !== 'percent' && (
          <Field label="Оклад, ₸">
            <Input type="number" value={f.salaryFixed ?? 0} onChange={(e) => set('salaryFixed', Number(e.target.value))} />
          </Field>
        )}
        {f.salaryType !== 'fixed' && (
          <>
            <Field label="Процент, %">
              <Input type="number" value={f.percent ?? 0} onChange={(e) => set('percent', Number(e.target.value))} />
            </Field>
            <Field label="База процента">
              <Select value={f.percentBase ?? 'works'} onChange={(e) => set('percentBase', e.target.value as 'works' | 'orders')}>
                <option value="works">Собственные работы</option>
                <option value="orders">Работы в принятых ЗН</option>
              </Select>
            </Field>
          </>
        )}
        <Field label="Навыки" hint="Через запятую: BMW, Ходовая, Диагностика" className="sm:col-span-2">
          <Input value={skills} onChange={(e) => setSkills(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

/** Премия, штраф или аванс сотруднику */
export function PayAdjustForm({
  employeeId,
  month: initialMonth,
  kind: initialKind,
  onClose,
}: {
  employeeId: string
  month?: string
  kind?: 'bonus' | 'penalty' | 'advance'
  onClose: () => void
}) {
  const emp = useData((s) => s.employees.find((e) => e.id === employeeId))
  const addPayAdjustment = useData((s) => s.addPayAdjustment)
  const paid = useData((s) => s.payrollPaid)
  const toast = useUI((s) => s.toast)
  const cur = monthKey(todayISO())
  const [kind, setKind] = useState(initialKind ?? 'bonus')
  const [month, setMonth] = useState(initialMonth ?? cur)
  const [amount, setAmount] = useState(kind === 'advance' ? 100_000 : 10_000)
  const NOTES = {
    bonus: ['План по нормо-часам выполнен', 'Отличный отзыв клиента', 'Сложный ремонт', 'Наставничество'],
    penalty: ['Опоздание на смену', 'Повторный ремонт по гарантии', 'Нарушение техники безопасности', 'Жалоба клиента'],
    advance: ['Аванс за первую половину месяца', 'Внеплановый аванс'],
  }
  const [note, setNote] = useState(NOTES[kind][0])
  if (!emp) return null
  const isPaid = !!paid[month]?.[employeeId]
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      icon={<UserCog className="size-4.5" />}
      title="Начисление сотруднику"
      description={emp.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Отмена</Button>
          <Button
            variant="primary"
            disabled={amount <= 0 || isPaid}
            onClick={() => {
              addPayAdjustment({ employeeId, month, kind, amount, note })
              toast({ bonus: 'Премия начислена', penalty: 'Штраф учтён', advance: 'Аванс выдан (демо)' }[kind], `${emp.name} · ${amount.toLocaleString('ru-RU')} ₸`)
              onClose()
            }}
          >
            Сохранить
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          value={kind}
          onChange={(k) => {
            setKind(k)
            setNote(NOTES[k][0])
            setAmount(k === 'advance' ? 100_000 : 10_000)
          }}
          options={[
            { value: 'bonus', label: 'Премия' },
            { value: 'penalty', label: 'Штраф' },
            { value: 'advance', label: 'Аванс' },
          ]}
        />
        <Field label="Месяц расчёта" error={isPaid ? 'Зарплата за этот месяц уже выплачена' : undefined}>
          <Select value={month} onChange={(e) => setMonth(e.target.value)}>
            {[shiftMonth(cur, -1), cur, shiftMonth(cur, 1)].map((m) => <option key={m} value={m}>{fmtMonthKey(m)}</option>)}
          </Select>
        </Field>
        <Field label="Сумма, ₸">
          <Input type="number" min={0} step={1000} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="num" />
        </Field>
        <Field label="Основание">
          <Select value={note} onChange={(e) => setNote(e.target.value)}>
            {NOTES[kind].map((n) => <option key={n}>{n}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  )
}
