import type {
  AppointmentSource,
  AppointmentStatus,
  ClientStatus,
  EmployeeStatus,
  PaymentStatus,
  Role,
  ServiceCategory,
  WorkOrderStatus,
} from '../types'

export type Tone = 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'orange' | 'cyan' | 'ink'

interface Meta {
  label: string
  tone: Tone
}

export const WO_STATUS: Record<WorkOrderStatus, Meta> = {
  new: { label: 'Новый', tone: 'gray' },
  diagnostics: { label: 'Диагностика', tone: 'cyan' },
  approval: { label: 'Согласование', tone: 'violet' },
  in_progress: { label: 'В работе', tone: 'blue' },
  waiting_parts: { label: 'Ждём запчасти', tone: 'amber' },
  ready: { label: 'Готов к выдаче', tone: 'green' },
  closed: { label: 'Закрыт', tone: 'ink' },
  cancelled: { label: 'Отменён', tone: 'red' },
}
export const WO_FLOW: WorkOrderStatus[] = [
  'new',
  'diagnostics',
  'approval',
  'in_progress',
  'waiting_parts',
  'ready',
  'closed',
]
export const WO_ACTIVE: WorkOrderStatus[] = ['new', 'diagnostics', 'approval', 'in_progress', 'waiting_parts', 'ready']

export const APPT_STATUS: Record<AppointmentStatus, Meta> = {
  scheduled: { label: 'Записан', tone: 'gray' },
  confirmed: { label: 'Подтверждён', tone: 'blue' },
  arrived: { label: 'Приехал', tone: 'violet' },
  in_progress: { label: 'В работе', tone: 'orange' },
  done: { label: 'Выполнено', tone: 'green' },
  cancelled: { label: 'Отменён', tone: 'red' },
  no_show: { label: 'Не приехал', tone: 'amber' },
}

export const APPT_SOURCE: Record<AppointmentSource, string> = {
  phone: 'Звонок',
  online: 'Онлайн-запись',
  walk_in: 'Без записи',
  whatsapp: 'WhatsApp',
  bmwtown: 'BMW Town',
}

export const PAYMENT: Record<PaymentStatus, Meta> = {
  unpaid: { label: 'Не оплачен', tone: 'red' },
  partial: { label: 'Частично', tone: 'amber' },
  paid: { label: 'Оплачен', tone: 'green' },
}

export const CLIENT_STATUS: Record<ClientStatus, Meta> = {
  active: { label: 'Активный', tone: 'green' },
  vip: { label: 'VIP', tone: 'orange' },
  inactive: { label: 'Неактивный', tone: 'gray' },
}

export const ROLES: Record<Role, Meta & { description: string }> = {
  owner: { label: 'Владелец', tone: 'ink', description: 'Полный доступ, финансы и отчёты' },
  admin: { label: 'Администратор', tone: 'violet', description: 'Записи, клиенты, касса' },
  receiver: { label: 'Мастер-приёмщик', tone: 'blue', description: 'Приём авто, заказ-наряды, согласование' },
  mechanic: { label: 'Механик', tone: 'orange', description: 'Выполнение работ по заказ-нарядам' },
  diagnostician: { label: 'Диагност', tone: 'cyan', description: 'Диагностика и кодирование' },
  electrician: { label: 'Автоэлектрик', tone: 'amber', description: 'Электрооборудование' },
  bodyman: { label: 'Кузовщик', tone: 'red', description: 'Кузовной ремонт и детейлинг' },
  storekeeper: { label: 'Кладовщик', tone: 'green', description: 'Склад и закупка запчастей' },
}

export const EMP_STATUS: Record<EmployeeStatus, Meta> = {
  active: { label: 'Работает', tone: 'green' },
  vacation: { label: 'В отпуске', tone: 'amber' },
  sick: { label: 'Больничный', tone: 'red' },
  dismissed: { label: 'Уволен', tone: 'gray' },
}

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'ТО',
  'Диагностика',
  'Двигатель',
  'Ходовая',
  'Тормоза',
  'Трансмиссия',
  'Электрика',
  'Кондиционер',
  'Шиномонтаж',
  'Кузов',
]

export const PERMISSIONS: { key: string; label: string; roles: Role[] }[] = [
  { key: 'dashboard', label: 'Дашборд и финансовые показатели', roles: ['owner', 'admin'] },
  { key: 'clients', label: 'Клиенты и автомобили', roles: ['owner', 'admin', 'receiver'] },
  { key: 'appointments', label: 'Запись клиентов', roles: ['owner', 'admin', 'receiver'] },
  { key: 'orders.create', label: 'Создание заказ-нарядов', roles: ['owner', 'admin', 'receiver'] },
  { key: 'orders.work', label: 'Работы по заказ-нарядам', roles: ['owner', 'receiver', 'mechanic', 'diagnostician', 'electrician', 'bodyman'] },
  { key: 'orders.discount', label: 'Скидки и изменение цен', roles: ['owner', 'admin'] },
  { key: 'payments', label: 'Приём оплаты', roles: ['owner', 'admin', 'receiver'] },
  { key: 'parts', label: 'Склад и запчасти', roles: ['owner', 'storekeeper', 'receiver'] },
  { key: 'services', label: 'Каталог услуг и цены', roles: ['owner', 'admin'] },
  { key: 'staff', label: 'Сотрудники и зарплаты', roles: ['owner'] },
  { key: 'settings', label: 'Настройки автосервиса', roles: ['owner', 'admin'] },
]
