/**
 * Доменная модель AutoService Ecosystem.
 * Эти типы — контракт между UI и будущим API/БД (и интеграцией с BMW Town).
 * Даты: `YYYY-MM-DD` для календарных дат, ISO-строка для моментов времени.
 */

export type ID = string

// ─────────── Клиенты ───────────
export type ClientType = 'individual' | 'company'
export type ClientStatus = 'active' | 'vip' | 'inactive'
export type ClientSource =
  | 'Instagram'
  | '2GIS'
  | 'Рекомендация'
  | 'Сайт'
  | 'Повторный'
  | 'Проезжали мимо'
  | 'BMW Town'

export interface Client {
  id: ID
  type: ClientType
  name: string // ФИО (для юрлица — контактное лицо)
  company?: string
  bin?: string // БИН/ИИН
  phone: string
  email?: string
  birthday?: string
  source: ClientSource
  status: ClientStatus
  tags: string[]
  discount: number // %
  bonus: number // бонусный баланс, ₸
  notes?: string
  consentSms: boolean
  createdAt: string
}

// ─────────── Автомобили ───────────
export type Fuel = 'Бензин' | 'Дизель' | 'Гибрид' | 'Электро'
export type Transmission = 'АКПП' | 'МКПП' | 'Робот' | 'Вариатор'

export interface Vehicle {
  id: ID
  clientId: ID
  make: string
  model: string
  body?: string // код кузова, напр. G05
  year: number
  vin: string
  plate: string // госномер, напр. «777 ABZ 02»
  color: string
  mileage: number
  engine: string
  fuel: Fuel
  transmission: Transmission
  nextServiceKm?: number
  nextServiceDate?: string
  notes?: string
  createdAt: string
}

// ─────────── Сотрудники ───────────
export type Role =
  | 'owner'
  | 'admin'
  | 'receiver'
  | 'mechanic'
  | 'diagnostician'
  | 'electrician'
  | 'bodyman'
  | 'storekeeper'
export type EmployeeStatus = 'active' | 'vacation' | 'sick' | 'dismissed'
export type SalaryType = 'fixed' | 'percent' | 'mixed'

export interface Employee {
  id: ID
  name: string
  role: Role
  phone: string
  email: string
  skills: string[]
  status: EmployeeStatus
  hiredAt: string
  salaryType: SalaryType
  salaryFixed?: number
  percent?: number
  /** База процента: собственные работы (механик) или выручка по принятым заказ-нарядам (приёмщик) */
  percentBase?: 'works' | 'orders'
  rating: number
}

// ─────────── График и зарплата ───────────
export type ShiftType = 'day' | 'morning' | 'evening' | 'off' | 'vacation' | 'sick'
/** График: сотрудник → дата (YYYY-MM-DD) → смена; отсутствие записи = выходной */
export type Schedule = Record<ID, Record<string, ShiftType>>

export type PayAdjustKind = 'bonus' | 'penalty' | 'advance'
export interface PayAdjustment {
  id: ID
  employeeId: ID
  month: string // YYYY-MM
  kind: PayAdjustKind
  amount: number
  note?: string
  at: string
}

// ─────────── Услуги ───────────
export type ServiceCategory =
  | 'ТО'
  | 'Диагностика'
  | 'Двигатель'
  | 'Ходовая'
  | 'Тормоза'
  | 'Трансмиссия'
  | 'Электрика'
  | 'Кондиционер'
  | 'Шиномонтаж'
  | 'Кузов'

export interface Service {
  id: ID
  code: string
  name: string
  category: ServiceCategory
  price: number // ₸
  durationMin: number
  normHours: number
  description?: string
  active: boolean
}

// ─────────── Записи ───────────
export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'arrived'
  | 'in_progress'
  | 'done'
  | 'cancelled'
  | 'no_show'
export type AppointmentSource = 'phone' | 'online' | 'walk_in' | 'whatsapp' | 'bmwtown'
export type ReminderChannel = 'whatsapp' | 'sms'

export interface AppointmentEvent {
  at: string
  text: string
}

export interface Appointment {
  id: ID
  clientId: ID
  vehicleId: ID
  date: string // YYYY-MM-DD
  start: string // HH:mm
  durationMin: number
  serviceIds: ID[]
  employeeId?: ID
  bayId: ID
  status: AppointmentStatus
  source: AppointmentSource
  comment?: string
  workOrderId?: ID
  createdAt: string
  confirmedAt?: string
  reminderSentAt?: string
  reminderChannel?: ReminderChannel
  cancelReason?: string
  history?: AppointmentEvent[]
}

// ─────────── Заказ-наряды ───────────
export type WorkOrderStatus =
  | 'new'
  | 'diagnostics'
  | 'approval'
  | 'in_progress'
  | 'waiting_parts'
  | 'ready'
  | 'closed'
  | 'cancelled'
export type PaymentStatus = 'unpaid' | 'partial' | 'paid'
/** Решение клиента по строке сметы; без значения — предложено / согласовано по умолчанию */
export type LineStatus = 'approved' | 'declined'

export interface WorkLine {
  id: ID
  serviceId?: ID
  name: string
  qty: number
  price: number
  employeeId?: ID
  status?: LineStatus
}

export interface PartLine {
  id: ID
  name: string
  article?: string
  brand?: string
  qty: number
  price: number
  stockItemId?: ID // позиция склада — для резерва и списания
  cost?: number // закупочная цена за единицу
  unit?: string
  status?: LineStatus
}

// ─────────── Приёмка автомобиля ───────────
export type DamageType = 'scratch' | 'dent' | 'chip' | 'crack'
export interface Damage {
  zone: string
  type: DamageType
}
export interface Inspection {
  fuel: number // 0 … 4 (пусто … полный бак)
  damages: Damage[]
  items: string[] // вещи и комплектация в автомобиле
  notes?: string
  signedAt?: string // клиент подписал акт приёмки
}

export interface WorkOrderEvent {
  at: string
  text: string
}

export interface WorkOrder {
  id: ID
  number: string
  clientId: ID
  vehicleId: ID
  appointmentId?: ID
  status: WorkOrderStatus
  createdAt: string
  plannedAt?: string
  closedAt?: string
  mileage: number
  complaint: string
  recommendations?: string
  receiverId?: ID
  mechanicId?: ID
  bayId?: ID
  works: WorkLine[]
  parts: PartLine[]
  discount: number // %
  payment: PaymentStatus
  paid: number
  history: WorkOrderEvent[]
  inspection?: Inspection
  estimateSentAt?: string
  writtenOff?: boolean // запчасти списаны со склада
}

// ─────────── Склад и закупки ───────────
export type PartCategory =
  | 'Масла и жидкости'
  | 'Фильтры'
  | 'Тормоза'
  | 'Подвеска'
  | 'Двигатель'
  | 'Трансмиссия'
  | 'Электрика'
  | 'Расходники'

export interface StockItem {
  id: ID
  sku: string
  name: string
  brand: string
  category: PartCategory
  unit: 'шт' | 'л' | 'компл'
  qty: number // физически на складе
  minQty: number
  cost: number // закупка, ₸
  price: number // продажа, ₸
  location: string // ячейка хранения
  supplierId?: ID
}

export interface Supplier {
  id: ID
  name: string
  phone: string
  deliveryDays: number
  note?: string
}

export type PurchaseStatus = 'draft' | 'ordered' | 'received' | 'cancelled'
export interface PurchaseLine {
  stockItemId: ID
  qty: number
  cost: number
}
export interface PurchaseOrder {
  id: ID
  number: string
  supplierId: ID
  status: PurchaseStatus
  createdAt: string
  expectedAt: string // YYYY-MM-DD
  receivedAt?: string
  lines: PurchaseLine[]
  workOrderId?: ID
  note?: string
}

export type StockMoveKind = 'receipt' | 'writeoff' | 'adjust'
export interface StockMove {
  id: ID
  at: string
  stockItemId: ID
  qty: number // + приход, − расход
  kind: StockMoveKind
  workOrderId?: ID
  purchaseOrderId?: ID
  note?: string
}

// ─────────── Лояльность и коммуникации ───────────
export type BonusKind = 'accrual' | 'redeem' | 'manual' | 'gift' | 'expire'

/** Операция по бонусному счёту клиента (+ начисление, − списание) */
export interface BonusTx {
  id: ID
  clientId: ID
  at: string
  amount: number
  kind: BonusKind
  workOrderId?: ID
  note?: string
}

export interface ClientNote {
  id: ID
  clientId: ID
  at: string
  author: string
  text: string
}

export interface ClientTask {
  id: ID
  clientId: ID
  title: string
  due: string // YYYY-MM-DD
  done: boolean
  assigneeId?: ID
  createdAt: string
}

export type MessageChannel = 'whatsapp' | 'sms' | 'email'
export type MessageStatus = 'sent' | 'delivered' | 'read' | 'failed'

export interface Message {
  id: ID
  clientId: ID
  at: string
  channel: MessageChannel
  text: string
  kind: 'campaign' | 'manual'
  campaignId?: ID
  status: MessageStatus
}

export interface Campaign {
  id: ID
  name: string
  segment: string
  segmentLabel: string
  channel: MessageChannel
  text: string // шаблон с переменными
  sentAt: string
  recipients: number
}

export interface LoyaltyTier {
  id: string
  name: string
  minSpend: number // сумма покупок за 12 месяцев, ₸
  accrual: number // % бонусов от суммы работ
}

// ─────────── Настройки ───────────
export interface Bay {
  id: ID
  name: string
  type: string
  active: boolean
  /** Специализация поста — используется для автоподбора поста и онлайн-записи */
  categories?: ServiceCategory[]
}

export interface WorkDay {
  day: number // 1 = Пн … 7 = Вс
  enabled: boolean
  open: string
  close: string
}

export interface Integration {
  id: string
  name: string
  description: string
  status: 'connected' | 'available' | 'planned'
}

export interface Settings {
  company: {
    name: string
    legalName: string
    bin: string
    city: string
    address: string
    phone: string
    email: string
    website: string
    bank: string
    iik: string // ИИК (IBAN)
    bik: string
    kbe: string
    director: string
  }
  workHours: WorkDay[]
  bays: Bay[]
  orderPrefix: string
  normHourPrice: number
  vatEnabled: boolean
  vatRate: number
  currency: 'KZT'
  notifications: {
    smsReminder: boolean
    whatsappReminder: boolean
    reminderHours: number
    serviceReminder: boolean
    reviewRequest: boolean
    emailReports: boolean
  }
  integrations: Integration[]
  loyalty: {
    enabled: boolean
    tiers: LoyaltyTier[]
    maxRedeemPercent: number // бонусами можно оплатить до N% заказ-наряда
    birthdayBonus: number
  }
  onlineBooking: {
    enabled: boolean
    autoConfirm: boolean
    minLeadHours: number // не раньше чем через N часов
    maxDaysAhead: number // горизонт записи, дней
  }
}
