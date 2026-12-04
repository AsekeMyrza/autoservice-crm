import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Car } from 'lucide-react'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { Modal } from '../ui/overlays'
import { Combobox } from '../ui/Combobox'
import { Button, Field, Input, Select, Textarea } from '../ui/primitives'
import { clientTitle } from '../../store/selectors'
import type { Fuel, Transmission, Vehicle } from '../../types'

export const MAKES = ['BMW', 'Mercedes-Benz', 'Toyota', 'Lexus', 'Hyundai', 'Kia', 'Volkswagen', 'Chevrolet', 'Porsche', 'Land Rover', 'Audi', 'Nissan', 'MINI']
const FUELS: Fuel[] = ['Бензин', 'Дизель', 'Гибрид', 'Электро']
const TRANS: Transmission[] = ['АКПП', 'МКПП', 'Робот', 'Вариатор']

export function VehicleForm({ id, clientId, onClose }: { id?: string; clientId?: string; onClose: () => void }) {
  const existing = useData((s) => s.vehicles.find((v) => v.id === id))
  const clients = useData((s) => s.clients)
  const addVehicle = useData((s) => s.addVehicle)
  const updateVehicle = useData((s) => s.updateVehicle)
  const toast = useUI((s) => s.toast)
  const openModal = useUI((s) => s.openModal)
  const navigate = useNavigate()

  const [f, setF] = useState<Omit<Vehicle, 'id' | 'createdAt'>>(
    existing ?? {
      clientId: clientId ?? '',
      make: 'BMW',
      model: '',
      body: '',
      year: new Date().getFullYear() - 3,
      vin: '',
      plate: '',
      color: '',
      mileage: 0,
      engine: '',
      fuel: 'Бензин',
      transmission: 'АКПП',
    },
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))

  const clientOptions = useMemo(
    () =>
      clients.map((c) => ({
        value: c.id,
        label: clientTitle(c),
        sub: c.phone,
        keywords: [c.name, c.phone],
      })),
    [clients],
  )

  const submit = () => {
    const e: Record<string, string> = {}
    if (!f.clientId) e.clientId = 'Выберите владельца'
    if (!f.model.trim()) e.model = 'Укажите модель'
    if (!f.plate.trim()) e.plate = 'Укажите госномер'
    if (f.vin && f.vin.length !== 17) e.vin = 'VIN должен содержать 17 символов'
    setErrors(e)
    if (Object.keys(e).length) return
    const data = { ...f, vin: f.vin.toUpperCase(), plate: f.plate.toUpperCase().replace(/\s+/g, ' ').trim() }
    if (id) {
      updateVehicle(id, data)
      toast('Автомобиль обновлён', `${data.make} ${data.model}`)
      onClose()
    } else {
      const v = addVehicle(data)
      toast('Автомобиль добавлен', `${v.make} ${v.model} · ${v.plate}`)
      onClose()
      navigate(`/vehicles/${v.id}`)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      icon={<Car className="size-4.5" />}
      title={id ? 'Редактировать автомобиль' : 'Новый автомобиль'}
      description="Данные автомобиля используются в записях и заказ-нарядах"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Отмена
          </Button>
          <Button variant="primary" onClick={submit}>
            {id ? 'Сохранить' : 'Добавить автомобиль'}
          </Button>
        </>
      }
    >
      <datalist id="makes">
        {MAKES.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <div className="grid gap-4 sm:grid-cols-6">
        <Field label="Владелец" required error={errors.clientId} className="sm:col-span-6">
          <Combobox
            options={clientOptions}
            value={f.clientId}
            onChange={(v) => set('clientId', v)}
            placeholder="Найдите клиента по имени или телефону"
            footer={(close) => (
              <button
                type="button"
                onClick={() => (close(), openModal({ type: 'client' }))}
                className="w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium text-accent-ink hover:bg-surface-3"
              >
                + Новый клиент
              </button>
            )}
          />
        </Field>
        <Field label="Марка" className="sm:col-span-2">
          <Input value={f.make} onChange={(e) => set('make', e.target.value)} list="makes" />
        </Field>
        <Field label="Модель" required error={errors.model} className="sm:col-span-2">
          <Input value={f.model} onChange={(e) => set('model', e.target.value)} placeholder="530i xDrive" />
        </Field>
        <Field label="Кузов" className="sm:col-span-1">
          <Input value={f.body ?? ''} onChange={(e) => set('body', e.target.value)} placeholder="G30" className="font-mono" />
        </Field>
        <Field label="Год" className="sm:col-span-1">
          <Input type="number" value={f.year} onChange={(e) => set('year', Number(e.target.value))} />
        </Field>
        <Field label="Госномер" required error={errors.plate} className="sm:col-span-2">
          <Input value={f.plate} onChange={(e) => set('plate', e.target.value)} placeholder="777 ABC 02" className="font-mono uppercase" />
        </Field>
        <Field label="VIN" error={errors.vin} hint={`${f.vin.length}/17`} className="sm:col-span-4">
          <Input value={f.vin} onChange={(e) => set('vin', e.target.value.toUpperCase())} maxLength={17} className="font-mono uppercase" placeholder="WBA…" />
        </Field>
        <Field label="Двигатель" className="sm:col-span-2">
          <Input value={f.engine} onChange={(e) => set('engine', e.target.value)} placeholder="2.0 B48 · 252 л.с." />
        </Field>
        <Field label="Топливо" className="sm:col-span-2">
          <Select value={f.fuel} onChange={(e) => set('fuel', e.target.value as Fuel)}>
            {FUELS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </Field>
        <Field label="КПП" className="sm:col-span-2">
          <Select value={f.transmission} onChange={(e) => set('transmission', e.target.value as Transmission)}>
            {TRANS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
        </Field>
        <Field label="Цвет" className="sm:col-span-2">
          <Input value={f.color} onChange={(e) => set('color', e.target.value)} placeholder="Чёрный" />
        </Field>
        <Field label="Пробег, км" className="sm:col-span-2">
          <Input type="number" value={f.mileage} onChange={(e) => set('mileage', Number(e.target.value))} />
        </Field>
        <Field label="Следующее ТО" className="sm:col-span-2">
          <Input type="date" value={f.nextServiceDate ?? ''} onChange={(e) => set('nextServiceDate', e.target.value)} />
        </Field>
        <Field label="Заметка" className="sm:col-span-6">
          <Textarea value={f.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Особенности автомобиля, доп. оборудование…" />
        </Field>
      </div>
    </Modal>
  )
}
