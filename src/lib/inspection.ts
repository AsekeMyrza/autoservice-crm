/** Справочники акта приёмки автомобиля */
import type { DamageType } from '../types'

export const CAR_ZONES: { id: string; label: string }[] = [
  { id: 'bumper_f', label: 'Передний бампер' },
  { id: 'hood', label: 'Капот' },
  { id: 'windshield', label: 'Лобовое стекло' },
  { id: 'roof', label: 'Крыша' },
  { id: 'rear_window', label: 'Заднее стекло' },
  { id: 'trunk', label: 'Крышка багажника' },
  { id: 'bumper_r', label: 'Задний бампер' },
  { id: 'fender_fl', label: 'Переднее левое крыло' },
  { id: 'fender_fr', label: 'Переднее правое крыло' },
  { id: 'door_fl', label: 'Передняя левая дверь' },
  { id: 'door_fr', label: 'Передняя правая дверь' },
  { id: 'door_rl', label: 'Задняя левая дверь' },
  { id: 'door_rr', label: 'Задняя правая дверь' },
  { id: 'fender_rl', label: 'Заднее левое крыло' },
  { id: 'fender_rr', label: 'Заднее правое крыло' },
  { id: 'wheel_fl', label: 'Колесо переднее левое' },
  { id: 'wheel_fr', label: 'Колесо переднее правое' },
  { id: 'wheel_rl', label: 'Колесо заднее левое' },
  { id: 'wheel_rr', label: 'Колесо заднее правое' },
  { id: 'mirror_l', label: 'Левое зеркало' },
  { id: 'mirror_r', label: 'Правое зеркало' },
]
export const zoneLabel = (id: string) => CAR_ZONES.find((z) => z.id === id)?.label ?? id

export const DAMAGE: Record<DamageType, { label: string; short: string; color: string }> = {
  scratch: { label: 'Царапина', short: 'Ц', color: '#e11d48' },
  dent: { label: 'Вмятина', short: 'В', color: '#7c3aed' },
  chip: { label: 'Скол', short: 'С', color: '#d97706' },
  crack: { label: 'Трещина', short: 'Т', color: '#0891b2' },
}

export const CAR_ITEMS = [
  'Запасное колесо',
  'Домкрат',
  'Аптечка',
  'Огнетушитель',
  'Знак аварийной остановки',
  'Коврики',
  'Видеорегистратор',
  'Второй ключ',
  'Документы на авто',
]

export const FUEL_LABELS = ['Пусто', '¼', '½', '¾', 'Полный']
