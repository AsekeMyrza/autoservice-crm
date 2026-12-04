/**
 * Генератор демонстрационных данных.
 * Детерминированный (seed-PRNG), все даты строятся относительно «сегодня»,
 * поэтому календарь и дашборд всегда выглядят как работающая CRM.
 * На этапе подключения backend этот модуль заменяется API-слоем.
 */
import type {
  Appointment,
  AppointmentSource,
  AppointmentStatus,
  Bay,
  BonusTx,
  Campaign,
  Client,
  ClientNote,
  ClientTask,
  ClientSource,
  Employee,
  DamageType,
  Fuel,
  Inspection,
  Message,
  PartCategory,
  PayAdjustment,
  Schedule,
  ShiftType,
  PurchaseOrder,
  PartLine,
  Service,
  ServiceCategory,
  Settings,
  StockItem,
  StockMove,
  Supplier,
  Transmission,
  Vehicle,
  WorkOrder,
  WorkOrderStatus,
} from '../types'
import { addDays, addDaysISO, diffDays, isoWeekday, localDay, minToTime, orderTotals, timeToMin, toISODate } from '../lib/utils'
import { APPT_SOURCE } from '../lib/meta'
import { DEFAULT_TIERS, TEMPLATES, accrualFor, computeInsights, renderTemplate, tierFor } from '../lib/clients'
import { PART_CATEGORIES } from '../lib/inventory'
import { CAR_ITEMS, CAR_ZONES } from '../lib/inspection'
import { TECH_ROLES, monthKey, shiftMonth } from '../lib/staff'

export interface DemoData {
  clients: Client[]
  vehicles: Vehicle[]
  employees: Employee[]
  services: Service[]
  appointments: Appointment[]
  workOrders: WorkOrder[]
  bonusTxs: BonusTx[]
  notes: ClientNote[]
  tasks: ClientTask[]
  messages: Message[]
  campaigns: Campaign[]
  stock: StockItem[]
  suppliers: Supplier[]
  purchaseOrders: PurchaseOrder[]
  stockMoves: StockMove[]
  schedule: Schedule
  payAdjustments: PayAdjustment[]
  payrollPaid: Record<string, Record<string, string>> // месяц → сотрудник → дата выплаты
  settings: Settings
  seedDate: string
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ─────────── Справочники ───────────
export const DEFAULT_BAYS: Bay[] = [
  { id: 'b1', name: 'Пост 1', type: 'Подъёмник · ТО и двигатель', active: true, categories: ['ТО', 'Двигатель', 'Трансмиссия'] },
  { id: 'b2', name: 'Пост 2', type: 'Подъёмник · Ходовая и тормоза', active: true, categories: ['Ходовая', 'Тормоза', 'ТО'] },
  { id: 'b3', name: 'Пост 3', type: 'Диагностика и электрика', active: true, categories: ['Диагностика', 'Электрика', 'Кондиционер'] },
  { id: 'b4', name: 'Пост 4', type: 'Развал-схождение и шины', active: true, categories: ['Шиномонтаж', 'Ходовая'] },
  { id: 'b5', name: 'Пост 5', type: 'Детейлинг и кузов', active: true, categories: ['Кузов'] },
]

const BAY_CATEGORIES: Record<string, ServiceCategory[]> = {
  b1: ['ТО', 'ТО', 'ТО', 'Двигатель', 'Трансмиссия'],
  b2: ['Ходовая', 'Тормоза', 'Тормоза', 'ТО'],
  b3: ['Диагностика', 'Диагностика', 'Электрика', 'Кондиционер'],
  b4: ['Шиномонтаж', 'Шиномонтаж', 'Ходовая'],
  b5: ['Кузов'],
}
const BAY_MECHANIC: Record<string, string> = { b1: 'e5', b2: 'e6', b3: 'e8', b4: 'e7', b5: 'e11' }
const BAY_ROLES: Record<string, string[]> = { b1: ['mechanic'], b2: ['mechanic'], b3: ['diagnostician', 'electrician', 'mechanic'], b4: ['mechanic'], b5: ['bodyman'] }

type S = [code: string, name: string, cat: ServiceCategory, price: number, min: number, desc?: string]
const SERVICE_ROWS: S[] = [
  ['TO-01', 'ТО-1: замена масла и масляного фильтра', 'ТО', 18000, 60, 'Слив масла, замена фильтра, проверка уровней жидкостей'],
  ['TO-02', 'Замена масла в двигателе', 'ТО', 8000, 30],
  ['TO-03', 'Замена воздушного фильтра', 'ТО', 4000, 15],
  ['TO-04', 'Замена салонного фильтра', 'ТО', 5000, 20],
  ['TO-05', 'Замена топливного фильтра', 'ТО', 12000, 45],
  ['TO-06', 'Замена свечей зажигания', 'ТО', 16000, 60],
  ['TO-07', 'Комплексное ТО BMW (CBS)', 'ТО', 45000, 150, 'Масло, фильтры, проверка по регламенту BMW, сброс CBS'],
  ['TO-08', 'Сброс сервисного интервала', 'ТО', 5000, 15],
  ['DG-01', 'Компьютерная диагностика', 'Диагностика', 15000, 45, 'Считывание ошибок всех блоков, отчёт клиенту'],
  ['DG-02', 'Диагностика ходовой части', 'Диагностика', 8000, 30],
  ['DG-03', 'Диагностика перед покупкой', 'Диагностика', 35000, 120, 'Полный осмотр, ЛКП, эндоскопия, тест-драйв'],
  ['DG-04', 'Кодирование и программирование блоков BMW', 'Диагностика', 30000, 60],
  ['DG-05', 'Эндоскопия цилиндров', 'Диагностика', 20000, 45],
  ['EN-01', 'Замена цепи ГРМ', 'Двигатель', 120000, 480],
  ['EN-02', 'Замена прокладки клапанной крышки', 'Двигатель', 35000, 150],
  ['EN-03', 'Замена помпы', 'Двигатель', 40000, 180],
  ['EN-04', 'Замена термостата', 'Двигатель', 30000, 120],
  ['EN-05', 'Промывка инжектора', 'Двигатель', 25000, 90],
  ['SU-01', 'Замена передних амортизаторов', 'Ходовая', 30000, 150],
  ['SU-02', 'Замена рычагов передней подвески', 'Ходовая', 28000, 120],
  ['SU-03', 'Замена ступичного подшипника', 'Ходовая', 22000, 90],
  ['SU-04', 'Развал-схождение 3D', 'Ходовая', 15000, 60],
  ['SU-05', 'Замена сайлентблоков', 'Ходовая', 20000, 120],
  ['BR-01', 'Замена передних тормозных колодок', 'Тормоза', 10000, 45],
  ['BR-02', 'Замена задних тормозных колодок', 'Тормоза', 10000, 45],
  ['BR-03', 'Замена тормозных дисков (ось)', 'Тормоза', 18000, 90],
  ['BR-04', 'Замена тормозной жидкости', 'Тормоза', 12000, 45],
  ['TR-01', 'Аппаратная замена масла в АКПП', 'Трансмиссия', 35000, 120],
  ['TR-02', 'Замена масла в раздаточной коробке', 'Трансмиссия', 12000, 45],
  ['TR-03', 'Адаптация АКПП', 'Трансмиссия', 15000, 30],
  ['EL-01', 'Замена аккумулятора с регистрацией', 'Электрика', 8000, 30],
  ['EL-02', 'Диагностика электрооборудования', 'Электрика', 15000, 60],
  ['EL-03', 'Установка дополнительного оборудования', 'Электрика', 25000, 120],
  ['AC-01', 'Заправка кондиционера', 'Кондиционер', 15000, 45],
  ['AC-02', 'Антибактериальная обработка кондиционера', 'Кондиционер', 10000, 30],
  ['TS-01', 'Шиномонтаж R17–R19 (комплект)', 'Шиномонтаж', 16000, 45],
  ['TS-02', 'Шиномонтаж R20–R22 (комплект)', 'Шиномонтаж', 22000, 60],
  ['TS-03', 'Балансировка колёс (4 шт.)', 'Шиномонтаж', 8000, 30],
  ['TS-04', 'Сезонное хранение шин', 'Шиномонтаж', 30000, 15],
  ['BD-01', 'Полировка кузова', 'Кузов', 60000, 300],
  ['BD-02', 'Локальный кузовной ремонт', 'Кузов', 45000, 240],
  ['BD-03', 'Керамическое покрытие', 'Кузов', 180000, 420],
]

type P = [name: string, article: string, brand: string, price: number, qty?: [number, number]]
const PARTS: Record<string, P[]> = {
  'TO-01': [
    ['Масло моторное 5W-30 LL-04, 1 л', '83212365946', 'BMW', 6500, [6, 8]],
    ['Фильтр масляный', '11428575211', 'MANN', 8900],
  ],
  'TO-02': [['Масло моторное 5W-30 LL-04, 1 л', '83212365946', 'BMW', 6500, [6, 8]]],
  'TO-03': [['Фильтр воздушный', '13718577170', 'MANN', 14500]],
  'TO-04': [['Фильтр салонный угольный (к-т)', '64119382886', 'MANN', 16800]],
  'TO-05': [['Фильтр топливный', '13328584874', 'Bosch', 21000]],
  'TO-06': [['Свеча зажигания', '12120040551', 'Bosch', 7900, [4, 6]]],
  'TO-07': [
    ['Масло моторное 5W-30 LL-04, 1 л', '83212365946', 'BMW', 6500, [6, 8]],
    ['Фильтр масляный', '11428575211', 'MANN', 8900],
    ['Фильтр воздушный', '13718577170', 'MANN', 14500],
    ['Фильтр салонный угольный (к-т)', '64119382886', 'MANN', 16800],
  ],
  'BR-01': [
    ['Колодки тормозные передние', '34106888459', 'Brembo', 52000],
    ['Датчик износа колодок', '34356890780', 'BMW', 7400],
  ],
  'BR-02': [['Колодки тормозные задние', '34216888825', 'Textar', 41000]],
  'BR-03': [['Диск тормозной', '34106860912', 'Zimmermann', 68000, [2, 2]]],
  'BR-04': [['Тормозная жидкость DOT4 LV, 1 л', '83132405977', 'BMW', 7200, [1, 2]]],
  'EN-01': [['Комплект цепи ГРМ', '11318648731', 'Febi', 185000]],
  'EN-02': [['Прокладка клапанной крышки', '11128647185', 'Elring', 38000]],
  'EN-03': [['Помпа электрическая', '11518635089', 'Pierburg', 215000]],
  'EN-04': [['Термостат', '11538635689', 'Behr', 62000]],
  'SU-01': [['Амортизатор передний', '31316873851', 'Sachs', 74000, [2, 2]]],
  'SU-02': [['Рычаг передний нижний', '31126861162', 'Lemförder', 58000, [2, 2]]],
  'SU-03': [['Подшипник ступицы', '31206876844', 'SKF', 64000]],
  'SU-05': [['Сайлентблок', '31106869308', 'Lemförder', 12500, [2, 4]]],
  'TR-01': [
    ['Масло АКПП ZF Lifeguard 8, 1 л', '83222289720', 'ZF', 9500, [7, 9]],
    ['Поддон АКПП с фильтром', '24118612901', 'ZF', 96000],
  ],
  'TR-02': [['Масло раздаточной коробки, 1 л', '83222409710', 'BMW', 14800]],
  'EL-01': [['Аккумулятор AGM 95 Ач', '61216806755', 'Varta', 98000]],
  'AC-01': [['Хладагент R1234yf, 0,5 кг', 'R1234YF-05', 'Honeywell', 24000]],
}

// Расходники и запчасти для других марок (кроме позиций из PARTS)
const EXTRA_STOCK: [name: string, sku: string, brand: string, cat: PartCategory, price: number][] = [
  ['Масло моторное 0W-20, 1 л', '08880-83265', 'Toyota', 'Масла и жидкости', 4800],
  ['Масло моторное 5W-30 C3, 1 л', 'MO-530C3', 'Mobil 1', 'Масла и жидкости', 5200],
  ['Фильтр масляный', '90915-YZZD1', 'Toyota', 'Фильтры', 3500],
  ['Фильтр масляный', '26300-35505', 'Hyundai/Kia', 'Фильтры', 3200],
  ['Антифриз G12++, 1 л', 'G-012-A8F-M1', 'VAG', 'Масла и жидкости', 5600],
  ['Свеча зажигания иридиевая', 'ILKAR7B11', 'NGK', 'Двигатель', 6200],
  ['Щётки стеклоочистителя (к-т)', '3397007187', 'Bosch', 'Расходники', 14500],
  ['Лампа H7 Night Breaker', '64210NL', 'Osram', 'Электрика', 4900],
  ['Колодки тормозные передние (к-т)', '04465-33471', 'Toyota', 'Тормоза', 28000],
  ['Омыватель зимний −30°, 4 л', 'WW-30-4', 'Liqui Moly', 'Расходники', 3900],
  ['Очиститель кондиционера', 'LM-7577', 'Liqui Moly', 'Расходники', 6500],
  ['Аккумулятор 75 Ач', '575412068', 'Varta', 'Электрика', 62000],
]
const UPSELL = ['BR-03', 'SU-01', 'TR-01', 'AC-01', 'EN-02', 'SU-05', 'BR-04']
const DAMAGE_TYPES: DamageType[] = ['scratch', 'scratch', 'chip', 'dent', 'crack']

const COMPLAINTS: Record<ServiceCategory, string[]> = {
  ТО: ['Плановое ТО по пробегу', 'Горит индикатор сервисного обслуживания', 'Плановое ТО, клиент просит проверить уровни жидкостей'],
  Диагностика: ['Горит Check Engine', 'Ошибка трансмиссии на панели', 'Диагностика перед покупкой автомобиля', 'Неровная работа двигателя на холостых'],
  Двигатель: ['Течь масла под клапанной крышкой', 'Перегрев двигателя в пробках', 'Шум цепи при холодном пуске'],
  Ходовая: ['Стук в передней подвеске на неровностях', 'Гул со стороны колеса на скорости', 'Увод автомобиля вправо'],
  Тормоза: ['Скрип тормозов', 'Вибрация руля при торможении', 'Горит индикатор износа колодок'],
  Трансмиссия: ['Пинки при переключении АКПП', 'Плановая замена масла в АКПП'],
  Электрика: ['Разряжается аккумулятор за ночь', 'Не работает подогрев сидений', 'Установка видеорегистратора'],
  Кондиционер: ['Кондиционер дует тёплым воздухом', 'Неприятный запах из дефлекторов'],
  Шиномонтаж: ['Сезонная замена шин', 'Вибрация руля на скорости 100+'],
  Кузов: ['Полировка перед продажей', 'Скол на капоте', 'Защитное покрытие на новый автомобиль'],
}

const RECOMMENDATIONS = [
  'Рекомендуется замена передних тормозных дисков через 5–7 тыс. км.',
  'Замена тормозной жидкости при следующем ТО.',
  'Запотевание сальника коленвала — наблюдать.',
  'Износ шин задней оси ~70%, рекомендована замена к весне.',
  'Рекомендована замена щёток стеклоочистителя.',
  'Аккумулятор — остаточная ёмкость 68%, проверить через 3 месяца.',
  '',
  '',
]

interface VT {
  make: string
  model: string
  body: string
  engine: string
  fuel: Fuel
  tr: Transmission
  years: [number, number]
  vin: string
  w: number
  premium: boolean
}
const VT_ROWS: VT[] = [
  { make: 'BMW', model: 'X5 xDrive40i', body: 'G05', engine: '3.0 B58 · 340 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2019, 2024], vin: 'WBA', w: 6, premium: true },
  { make: 'BMW', model: 'X5 xDrive30d', body: 'F15', engine: '3.0 N57 · 249 л.с.', fuel: 'Дизель', tr: 'АКПП', years: [2015, 2018], vin: 'WBA', w: 3, premium: true },
  { make: 'BMW', model: '530i xDrive', body: 'G30', engine: '2.0 B48 · 252 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2018, 2023], vin: 'WBA', w: 4, premium: true },
  { make: 'BMW', model: '520d', body: 'G30', engine: '2.0 B47 · 190 л.с.', fuel: 'Дизель', tr: 'АКПП', years: [2017, 2022], vin: 'WBA', w: 2, premium: true },
  { make: 'BMW', model: '320i', body: 'G20', engine: '2.0 B48 · 184 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2019, 2024], vin: 'WBA', w: 3, premium: true },
  { make: 'BMW', model: '330i xDrive', body: 'G20', engine: '2.0 B48 · 258 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2020, 2024], vin: 'WBA', w: 2, premium: true },
  { make: 'BMW', model: 'X3 xDrive20d', body: 'G01', engine: '2.0 B47 · 190 л.с.', fuel: 'Дизель', tr: 'АКПП', years: [2018, 2023], vin: 'WBA', w: 3, premium: true },
  { make: 'BMW', model: 'X6 xDrive40i', body: 'G06', engine: '3.0 B58 · 340 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2020, 2024], vin: 'WBA', w: 2, premium: true },
  { make: 'BMW', model: '740Li xDrive', body: 'G12', engine: '3.0 B58 · 340 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2019, 2022], vin: 'WBA', w: 1, premium: true },
  { make: 'BMW', model: 'X7 xDrive40i', body: 'G07', engine: '3.0 B58 · 340 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2020, 2024], vin: 'WBA', w: 2, premium: true },
  { make: 'BMW', model: 'M5 Competition', body: 'F90', engine: '4.4 S63 · 625 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2019, 2023], vin: 'WBS', w: 1, premium: true },
  { make: 'BMW', model: 'iX3', body: 'G08', engine: 'Электро · 286 л.с.', fuel: 'Электро', tr: 'АКПП', years: [2021, 2024], vin: 'WBY', w: 1, premium: true },
  { make: 'Mercedes-Benz', model: 'E 200', body: 'W213', engine: '2.0 M264 · 197 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2017, 2022], vin: 'WDD', w: 2, premium: true },
  { make: 'Mercedes-Benz', model: 'GLE 350d', body: 'V167', engine: '2.9 OM656 · 272 л.с.', fuel: 'Дизель', tr: 'АКПП', years: [2019, 2023], vin: 'W1N', w: 1, premium: true },
  { make: 'Toyota', model: 'Camry', body: 'XV70', engine: '2.5 A25A · 200 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2018, 2024], vin: 'JTN', w: 4, premium: false },
  { make: 'Toyota', model: 'Land Cruiser 300', body: 'J300', engine: '3.5 V35A · 415 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2021, 2024], vin: 'JTM', w: 2, premium: true },
  { make: 'Toyota', model: 'RAV4', body: 'XA50', engine: '2.0 M20A · 149 л.с.', fuel: 'Бензин', tr: 'Вариатор', years: [2019, 2023], vin: 'JTM', w: 2, premium: false },
  { make: 'Lexus', model: 'LX 600', body: 'J310', engine: '3.5 V35A · 415 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2022, 2024], vin: 'JTJ', w: 1, premium: true },
  { make: 'Lexus', model: 'RX 350', body: 'AL20', engine: '3.5 2GR · 300 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2016, 2021], vin: 'JTJ', w: 1, premium: true },
  { make: 'Hyundai', model: 'Tucson', body: 'NX4', engine: '2.0 MPi · 150 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2021, 2024], vin: 'KMH', w: 2, premium: false },
  { make: 'Kia', model: 'Sportage', body: 'NQ5', engine: '2.0 MPi · 150 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2022, 2024], vin: 'XWE', w: 2, premium: false },
  { make: 'Kia', model: 'K5', body: 'DL3', engine: '2.5 GDi · 194 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2020, 2024], vin: 'XWE', w: 1, premium: false },
  { make: 'Volkswagen', model: 'Tiguan', body: 'AD1', engine: '2.0 TSI · 180 л.с.', fuel: 'Бензин', tr: 'Робот', years: [2018, 2022], vin: 'XW8', w: 1, premium: false },
  { make: 'Chevrolet', model: 'Cobalt', body: 'T250', engine: '1.5 L2C · 106 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2016, 2023], vin: 'XWB', w: 2, premium: false },
  { make: 'Porsche', model: 'Cayenne', body: 'E3', engine: '3.0 V6 · 340 л.с.', fuel: 'Бензин', tr: 'АКПП', years: [2018, 2023], vin: 'WP1', w: 1, premium: true },
  { make: 'Land Rover', model: 'Range Rover Sport', body: 'L494', engine: '3.0 SDV6 · 249 л.с.', fuel: 'Дизель', tr: 'АКПП', years: [2016, 2020], vin: 'SAL', w: 1, premium: true },
]

const PEOPLE: [string, string][] = [
  ['Ерлан Сапаров', 'e.saparov'],
  ['Айгерим Нурланова', 'aigerim.n'],
  ['Дмитрий Ковалёв', 'd.kovalev'],
  ['Асель Жумабаева', 'asel.zh'],
  ['Тимур Ахметов', 'timur.akhmetov'],
  ['Мадина Касымова', 'madina.k'],
  ['Сергей Ли', 'sergey.li'],
  ['Данияр Абдрахманов', 'daniyar.a'],
  ['Алия Сейткали', 'aliya.s'],
  ['Руслан Ибраев', 'r.ibrayev'],
  ['Ольга Ким', 'olga.kim'],
  ['Нурсултан Беков', 'n.bekov'],
  ['Жанна Оспанова', 'zh.ospanova'],
  ['Арман Тулегенов', 'arman.t'],
  ['Виктор Пак', 'v.pak'],
  ['Айдана Мухамеджанова', 'aidana.m'],
  ['Бауыржан Есенов', 'b.yessenov'],
  ['Екатерина Смирнова', 'e.smirnova'],
  ['Канат Омаров', 'kanat.omarov'],
  ['Динара Искакова', 'd.iskakova'],
  ['Максим Цой', 'max.tsoy'],
  ['Гульнара Шарипова', 'g.sharipova'],
  ['Азамат Кенжебаев', 'azamat.k'],
  ['Илья Морозов', 'i.morozov'],
  ['Салтанат Байжанова', 'saltanat.b'],
  ['Ержан Калиев', 'erzhan.k'],
  ['Анна Головина', 'a.golovina'],
  ['Марат Жаксылыков', 'marat.zh'],
  ['Камила Рахимова', 'kamila.r'],
  ['Олжас Нургалиев', 'olzhas.n'],
  ['Татьяна Волкова', 't.volkova'],
  ['Санжар Утеген', 'sanzhar.u'],
  ['Карина Ахмедова', 'karina.a'],
  ['Алмас Турсунов', 'almas.t'],
  ['Наталья Егорова', 'n.egorova'],
  ['Бекзат Сулейменов', 'bekzat.s'],
  ['Лаура Ермекова', 'laura.e'],
  ['Андрей Шевченко', 'a.shevchenko'],
  ['Асем Кайратовна', 'asem.k'],
  ['Нурлан Исмаилов', 'n.ismailov'],
]

// Пулы для генерации остальной базы клиентов
const M_FIRST: [string, string][] = [
  ['Ерлан', 'erlan'], ['Тимур', 'timur'], ['Дмитрий', 'dmitry'], ['Данияр', 'daniyar'], ['Руслан', 'ruslan'], ['Нурсултан', 'nursultan'],
  ['Арман', 'arman'], ['Виктор', 'viktor'], ['Бауыржан', 'baurzhan'], ['Канат', 'kanat'], ['Максим', 'maxim'], ['Азамат', 'azamat'],
  ['Илья', 'ilya'], ['Ержан', 'erzhan'], ['Марат', 'marat'], ['Олжас', 'olzhas'], ['Санжар', 'sanzhar'], ['Алмас', 'almas'],
  ['Бекзат', 'bekzat'], ['Андрей', 'andrey'], ['Нурлан', 'nurlan'], ['Айдос', 'aidos'], ['Евгений', 'evgeny'], ['Ильяс', 'ilyas'],
  ['Даурен', 'dauren'], ['Артур', 'artur'], ['Константин', 'konstantin'], ['Мирас', 'miras'], ['Самат', 'samat'], ['Роман', 'roman'],
]
const F_FIRST: [string, string][] = [
  ['Айгерим', 'aigerim'], ['Асель', 'asel'], ['Мадина', 'madina'], ['Алия', 'aliya'], ['Ольга', 'olga'], ['Жанна', 'zhanna'],
  ['Айдана', 'aidana'], ['Екатерина', 'ekaterina'], ['Динара', 'dinara'], ['Гульнара', 'gulnara'], ['Салтанат', 'saltanat'], ['Анна', 'anna'],
  ['Камила', 'kamila'], ['Татьяна', 'tatiana'], ['Карина', 'karina'], ['Наталья', 'natalia'], ['Лаура', 'laura'], ['Дана', 'dana'], ['Ирина', 'irina'],
]
const SURNAMES: [m: string, f: string, lat: string][] = [
  ['Сапаров', 'Сапарова', 'saparov'], ['Ахметов', 'Ахметова', 'akhmetov'], ['Ковалёв', 'Ковалёва', 'kovalev'], ['Жумабаев', 'Жумабаева', 'zhumabaev'],
  ['Касымов', 'Касымова', 'kasymov'], ['Абдрахманов', 'Абдрахманова', 'abdrakhmanov'], ['Ибраев', 'Ибраева', 'ibrayev'], ['Беков', 'Бекова', 'bekov'],
  ['Оспанов', 'Оспанова', 'ospanov'], ['Тулегенов', 'Тулегенова', 'tulegenov'], ['Есенов', 'Есенова', 'yessenov'], ['Смирнов', 'Смирнова', 'smirnov'],
  ['Омаров', 'Омарова', 'omarov'], ['Искаков', 'Искакова', 'iskakov'], ['Шарипов', 'Шарипова', 'sharipov'], ['Кенжебаев', 'Кенжебаева', 'kenzhebaev'],
  ['Морозов', 'Морозова', 'morozov'], ['Калиев', 'Калиева', 'kaliev'], ['Нургалиев', 'Нургалиева', 'nurgaliev'], ['Волков', 'Волкова', 'volkov'],
  ['Турсунов', 'Турсунова', 'tursunov'], ['Егоров', 'Егорова', 'egorov'], ['Сулейменов', 'Сулейменова', 'suleimenov'], ['Исмаилов', 'Исмаилова', 'ismailov'],
  ['Байжанов', 'Байжанова', 'baizhanov'], ['Рахимов', 'Рахимова', 'rakhimov'], ['Темирханов', 'Темирханова', 'temirkhanov'], ['Серикбаев', 'Серикбаева', 'serikbaev'],
  ['Попов', 'Попова', 'popov'], ['Кузнецов', 'Кузнецова', 'kuznetsov'], ['Ли', 'Ли', 'li'], ['Ким', 'Ким', 'kim'], ['Пак', 'Пак', 'pak'], ['Цой', 'Цой', 'tsoy'], ['Тен', 'Тен', 'ten'],
]
const GENERATED_PEOPLE = 260

const COMPANIES: [company: string, contact: string, handle: string][] = [
  ['ТОО «КазЛогистик»', 'Галым Ауэзов', 'fleet@kazlogistic.kz'],
  ['ТОО «Алатау Девелопмент»', 'Мария Огай', 'office@alatau-dev.kz'],
  ['АО «Степь Энерго»', 'Ринат Жусупов', 'transport@stepenergo.kz'],
  ['ТОО «Premium Rent KZ»', 'Аскар Бектуров', 'cars@premiumrent.kz'],
  ['ТОО «Медикал Сервис»', 'Елена Тен', 'admin@medservice.kz'],
]

const NOTES = [
  'Предпочитает оригинальные запчасти BMW.',
  'Согласовывать работы только по WhatsApp.',
  'Забирает автомобиль после 19:00.',
  'Просит сохранять старые запчасти.',
  'Корпоративный договор, оплата по счёту.',
]

export function buildDemoData(now: Date = new Date()): DemoData {
  const rnd = mulberry32(20261201)
  const ri = (a: number, b: number) => Math.floor(rnd() * (b - a + 1)) + a
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)]
  const chance = (p: number) => rnd() < p
  const weighted = <T extends { w: number }>(arr: T[]) => {
    const total = arr.reduce((s, x) => s + x.w, 0)
    let t = rnd() * total
    for (const x of arr) {
      t -= x.w
      if (t <= 0) return x
    }
    return arr[arr.length - 1]
  }

  const T0 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const day = (offset: number) => toISODate(addDays(T0, offset))
  const at = (offset: number, minutes: number) => {
    const d = addDays(T0, offset)
    d.setHours(0, minutes, 0, 0)
    return d.toISOString()
  }
  const weekday = (offset: number) => ((addDays(T0, offset).getDay() + 6) % 7) + 1
  const phone = () =>
    `+7 7${pick(['01', '02', '05', '07', '08', '47', '71', '75', '77'])} ${ri(100, 999)} ${ri(10, 99)} ${ri(10, 99)}`

  // ─────────── Услуги ───────────
  const services: Service[] = SERVICE_ROWS.map(([code, name, category, price, durationMin, description], i) => ({
    id: `s${String(i + 1).padStart(2, '0')}`,
    code,
    name,
    category,
    price,
    durationMin,
    normHours: Math.round((durationMin / 60) * 10) / 10,
    description,
    active: !(code === 'TS-04' || code === 'EN-05'),
  }))
  const byCat = (cat: ServiceCategory) => services.filter((s) => s.category === cat && s.active)

  // ─────────── Склад и поставщики ───────────
  const suppliers: Supplier[] = [
    { id: 'sp1', name: 'BMW Parts Almaty', phone: '+7 727 390 10 10', deliveryDays: 3, note: 'Оригинальные запчасти BMW' },
    { id: 'sp2', name: 'Exist.kz', phone: '+7 727 222 33 44', deliveryDays: 2 },
    { id: 'sp3', name: 'Emex', phone: '+7 727 311 55 66', deliveryDays: 5 },
    { id: 'sp4', name: 'Автодок KZ', phone: '+7 727 344 77 88', deliveryDays: 1, note: 'Расходники, доставка на следующий день' },
  ]
  const catOf = (code: string, name: string): PartCategory =>
    /Масло|жидкость|Хладагент|Антифриз/.test(name)
      ? 'Масла и жидкости'
      : name.includes('Фильтр')
        ? 'Фильтры'
        : code.startsWith('BR')
          ? 'Тормоза'
          : code.startsWith('SU')
            ? 'Подвеска'
            : code.startsWith('TR')
              ? 'Трансмиссия'
              : code.startsWith('EL')
                ? 'Электрика'
                : code.startsWith('AC')
                  ? 'Расходники'
                  : 'Двигатель'
  const unitOf = (name: string): StockItem['unit'] => (/, 1 л$/.test(name) ? 'л' : /к-т|комплект/.test(name) ? 'компл' : 'шт')
  const stock: StockItem[] = []
  const addStock = (name: string, sku: string, brand: string, category: PartCategory, price: number, supplierId: string) => {
    if (stock.some((x) => x.sku === sku)) return
    const unit = unitOf(name)
    stock.push({
      id: `st${stock.length + 1}`,
      sku,
      name,
      brand,
      category,
      unit,
      qty: unit === 'л' ? ri(30, 90) : ri(6, 24),
      minQty: unit === 'л' ? 20 : ri(2, 5),
      cost: Math.round((price * 0.62) / 100) * 100,
      price,
      location: `${'ABCD'[PART_CATEGORIES.indexOf(category) % 4]}-${String(ri(1, 12)).padStart(2, '0')}-${ri(1, 5)}`,
      supplierId,
    })
  }
  for (const [code, rows] of Object.entries(PARTS))
    for (const [name, article, brand, price] of rows) addStock(name, article, brand, catOf(code, name), price, brand === 'BMW' ? 'sp1' : pick(['sp2', 'sp3']))
  for (const [name, sku, brand, cat, price] of EXTRA_STOCK) addStock(name, sku, brand, cat, price, 'sp4')
  // дефицит для демонстрации: часть позиций закончилась или на исходе
  stock.filter((x) => x.unit !== 'л').slice(3, 5).forEach((x) => (x.qty = 0))
  stock.filter((x) => x.unit !== 'л').slice(8, 10).forEach((x) => (x.qty = Math.max(1, x.minQty - 1)))
  const stockBySku = new Map(stock.map((x) => [x.sku, x]))

  // ─────────── Акт приёмки ───────────
  const makeInspection = (createdAt: string): Inspection => {
    const n = chance(0.35) ? 0 : ri(1, 3)
    const zones = [...CAR_ZONES].sort(() => rnd() - 0.5).slice(0, n)
    return {
      fuel: ri(1, 4),
      damages: zones.map((z) => ({ zone: z.id, type: pick(DAMAGE_TYPES) })),
      items: CAR_ITEMS.filter(() => chance(0.4)),
      signedAt: new Date(new Date(createdAt).getTime() + 8 * 60000).toISOString(),
    }
  }

  // ─────────── Сотрудники ───────────
  const employees: Employee[] = [
    { id: 'e1', name: 'Ерболат Нуржанов', role: 'owner', phone: phone(), email: 'erbolat@autoservice.kz', skills: ['Управление', 'Финансы'], status: 'active', hiredAt: '2019-03-01', salaryType: 'fixed', salaryFixed: 0, rating: 5 },
    { id: 'e2', name: 'Динара Сейтказы', role: 'admin', phone: phone(), email: 'dinara@autoservice.kz', skills: ['Запись клиентов', 'Касса', '1С'], status: 'active', hiredAt: '2021-06-15', salaryType: 'fixed', salaryFixed: 350000, rating: 4.9 },
    { id: 'e3', name: 'Артём Белов', role: 'receiver', phone: phone(), email: 'belov@autoservice.kz', skills: ['BMW', 'Приёмка', 'Согласование'], status: 'active', hiredAt: '2020-02-10', salaryType: 'mixed', salaryFixed: 250000, percent: 5, percentBase: 'orders', rating: 4.8 },
    { id: 'e4', name: 'Айжан Толегенова', role: 'receiver', phone: phone(), email: 'aizhan@autoservice.kz', skills: ['Приёмка', 'Корпоративные клиенты'], status: 'active', hiredAt: '2022-09-01', salaryType: 'mixed', salaryFixed: 230000, percent: 5, percentBase: 'orders', rating: 4.7 },
    { id: 'e5', name: 'Серик Мамыров', role: 'mechanic', phone: phone(), email: 'serik@autoservice.kz', skills: ['BMW', 'Двигатель', 'ТО'], status: 'active', hiredAt: '2019-05-20', salaryType: 'percent', percent: 40, percentBase: 'works', rating: 4.9 },
    { id: 'e6', name: 'Алексей Гринев', role: 'mechanic', phone: phone(), email: 'grinev@autoservice.kz', skills: ['Ходовая', 'Тормоза', 'ТО'], status: 'active', hiredAt: '2020-11-03', salaryType: 'percent', percent: 40, percentBase: 'works', rating: 4.6 },
    { id: 'e7', name: 'Жандос Аманов', role: 'mechanic', phone: phone(), email: 'zhandos@autoservice.kz', skills: ['Шиномонтаж', 'Развал-схождение', 'Трансмиссия'], status: 'active', hiredAt: '2023-03-14', salaryType: 'percent', percent: 35, percentBase: 'works', rating: 4.5 },
    { id: 'e8', name: 'Ринат Хасанов', role: 'diagnostician', phone: phone(), email: 'rinat@autoservice.kz', skills: ['ISTA / BMW', 'Кодирование', 'Launch X431'], status: 'active', hiredAt: '2021-01-18', salaryType: 'mixed', salaryFixed: 200000, percent: 25, percentBase: 'works', rating: 4.9 },
    { id: 'e9', name: 'Павел Нестеров', role: 'electrician', phone: phone(), email: 'nesterov@autoservice.kz', skills: ['Электрика', 'Доп. оборудование'], status: 'vacation', hiredAt: '2022-04-04', salaryType: 'percent', percent: 40, percentBase: 'works', rating: 4.7 },
    { id: 'e10', name: 'Мейрам Абилов', role: 'storekeeper', phone: phone(), email: 'meiram@autoservice.kz', skills: ['Закупка', 'Склад', 'Проценка'], status: 'active', hiredAt: '2022-07-11', salaryType: 'fixed', salaryFixed: 300000, rating: 4.6 },
    { id: 'e11', name: 'Галым Оразов', role: 'bodyman', phone: phone(), email: 'galym@autoservice.kz', skills: ['Полировка', 'Керамика', 'Локальный ремонт'], status: 'active', hiredAt: '2024-02-01', salaryType: 'percent', percent: 25, percentBase: 'works', rating: 4.4 },
  ]

  // ─────────── График смен: прошлый, текущий и следующий месяц ───────────
  const schedule: Schedule = {}
  const sStart = toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1))
  const sEnd = toISODate(new Date(now.getFullYear(), now.getMonth() + 2, 0))
  const sDates: string[] = []
  for (let d = sStart; d <= sEnd; d = addDaysISO(d, 1)) sDates.push(d)
  // механики 2/2 со сдвигом — каждый день в смене трое
  const OFFSETS: Record<string, number> = { e5: 0, e6: 2, e7: 1, e8: 3, e9: 0 }
  for (const e of employees) {
    const m: Record<string, ShiftType> = {}
    sDates.forEach((d, i) => {
      const wd = isoWeekday(d)
      if (wd === 7) return
      if (e.id in OFFSETS) {
        if ((i + OFFSETS[e.id]) % 4 < 2) m[d] = 'day'
      } else if (e.id === 'e3' || e.id === 'e4') {
        if (wd <= 5) m[d] = 'day'
        else if (Math.floor(i / 7) % 2 === (e.id === 'e3' ? 0 : 1)) m[d] = 'morning' // субботы через одну
      } else if (e.id === 'e11') m[d] = 'day' // кузовщик — шестидневка
      else if (wd <= 5) m[d] = e.id === 'e1' ? 'morning' : 'day'
    })
    schedule[e.id] = m
  }
  for (let k = -6; k <= 8; k++) schedule.e9[day(k)] = 'vacation'
  schedule.e6[day(-12)] = 'sick'
  schedule.e6[day(-11)] = 'sick'
  const techs = employees.filter((e) => TECH_ROLES.includes(e.role))
  /** Исполнитель на посту в этот день: закреплённый мастер или любой механик в смене */
  const mechFor = (bayId: string, offset: number) => {
    const d = day(offset)
    const preferred = BAY_MECHANIC[bayId]
    if (d < sStart || d > sEnd) return preferred
    const working = (id: string) => ['day', 'morning', 'evening'].includes(schedule[id]?.[d] ?? 'off')
    if (working(preferred)) return preferred
    // подменяем только мастером подходящей специализации
    const roles = BAY_ROLES[bayId] ?? ['mechanic']
    const alt = techs.filter((t) => working(t.id) && roles.includes(t.role)).sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role))
    return alt.length ? alt[Math.abs(offset) % Math.max(1, alt.filter((t) => t.role === alt[0].role).length)].id : preferred
  }

  // ─────────── Клиенты и автомобили ───────────
  const clients: Client[] = []
  const vehicles: Vehicle[] = []
  const LETTERS = 'ABCEHKMOPTXYZ'
  const VIN_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'
  const COLORS = ['Чёрный', 'Белый', 'Серый металлик', 'Синий', 'Серебристый', 'Тёмно-синий', 'Графит', 'Бордовый']
  const TAGS = ['Постоянный', 'Оригинальные запчасти', 'Предпочитает WhatsApp', 'BMW-клуб', 'Требует звонка', 'Ночная выдача']
  const sources: { v: ClientSource; w: number }[] = [
    { v: 'Повторный', w: 5 },
    { v: 'Рекомендация', w: 5 },
    { v: 'Instagram', w: 4 },
    { v: '2GIS', w: 4 },
    { v: 'Сайт', w: 2 },
    { v: 'BMW Town', w: 3 },
    { v: 'Проезжали мимо', w: 1 },
  ]
  const thisYear = now.getFullYear()

  const addVehicle = (clientId: string, createdOffset: number) => {
    const t = weighted(VT_ROWS)
    const year = ri(t.years[0], Math.min(t.years[1], thisYear))
    const age = Math.max(thisYear - year, 0)
    const mileage = Math.max(1200, age * ri(13, 22) * 1000 + ri(0, 9000) - (t.fuel === 'Электро' ? age * 5000 : 0))
    let vin = t.vin
    while (vin.length < 17) vin += VIN_CHARS[ri(0, VIN_CHARS.length - 1)]
    const region = pick(['02', '02', '02', '02', '02', '01', '05', '13'])
    const v: Vehicle = {
      id: `v${vehicles.length + 1}`,
      clientId,
      make: t.make,
      model: t.model,
      body: t.body,
      year,
      vin,
      plate: `${ri(100, 999)} ${LETTERS[ri(0, 12)]}${LETTERS[ri(0, 12)]}${LETTERS[ri(0, 12)]} ${region}`,
      color: pick(COLORS),
      mileage,
      engine: t.engine,
      fuel: t.fuel,
      transmission: t.tr,
      nextServiceKm: Math.ceil((mileage + ri(800, 9000)) / 1000) * 1000,
      nextServiceDate: day(ri(-25, 160)),
      createdAt: day(createdOffset),
    }
    vehicles.push(v)
    return v
  }

  // Кураторский список + сгенерированная база (уникальные ФИО)
  const people: [string, string][] = [...PEOPLE]
  const usedNames = new Set(people.map(([n]) => n))
  while (people.length < PEOPLE.length + GENERATED_PEOPLE) {
    const male = chance(0.62)
    const [first, firstLat] = pick(male ? M_FIRST : F_FIRST)
    const [sm, sf, lat] = pick(SURNAMES)
    const name = `${first} ${male ? sm : sf}`
    if (usedNames.has(name)) continue
    usedNames.add(name)
    people.push([name, `${firstLat}.${lat}${chance(0.3) ? ri(1, 99) : ''}`])
  }

  people.forEach(([name, handle], i) => {
    const recent = (i >= PEOPLE.length - 4 && i < PEOPLE.length) || (i >= PEOPLE.length && chance(0.04))
    const createdOffset = recent ? -ri(4, 25) : -ri(40, 1100)
    const roll = rnd()
    const status = roll < 0.16 ? 'vip' : roll < 0.26 ? 'inactive' : 'active'
    const c: Client = {
      id: `c${i + 1}`,
      type: 'individual',
      name,
      phone: phone(),
      email: chance(0.65) ? `${handle}@${pick(['mail.ru', 'gmail.com', 'inbox.kz', 'icloud.com'])}` : undefined,
      birthday: chance(0.5) ? `${ri(1968, 2001)}-${String(ri(1, 12)).padStart(2, '0')}-${String(ri(1, 28)).padStart(2, '0')}` : undefined,
      source: weighted(sources.map((s) => ({ ...s }))).v,
      status,
      tags: chance(0.55) ? Array.from(new Set([pick(TAGS), ...(chance(0.3) ? [pick(TAGS)] : [])])) : [],
      discount: status === 'vip' ? 10 : chance(0.2) ? 5 : 0,
      bonus: status === 'inactive' ? 0 : ri(0, 30) * 1000,
      notes: chance(0.25) ? pick(NOTES) : undefined,
      consentSms: chance(0.85),
      createdAt: day(createdOffset),
    }
    clients.push(c)
    addVehicle(c.id, createdOffset)
    if (chance(0.22)) addVehicle(c.id, createdOffset + ri(10, 30))
  })

  COMPANIES.forEach(([company, contact, email], i) => {
    const createdOffset = -ri(120, 900)
    const c: Client = {
      id: `c${people.length + i + 1}`,
      type: 'company',
      name: contact,
      company,
      bin: `${ri(10, 23)}0${ri(1, 9)}40${ri(100000, 999999)}`,
      phone: phone(),
      email,
      source: pick(['Рекомендация', 'Сайт', 'BMW Town'] as ClientSource[]),
      status: i < 2 ? 'vip' : 'active',
      tags: ['Корпоративный'],
      discount: i < 2 ? 12 : 7,
      bonus: 0,
      notes: 'Корпоративный договор, оплата по счёту.',
      consentSms: true,
      createdAt: day(createdOffset),
    }
    clients.push(c)
    const n = ri(2, 4)
    for (let k = 0; k < n; k++) addVehicle(c.id, createdOffset + k * 15)
  })

  // «Частые» клиенты приезжают чаще
  const vehiclePool = vehicles.flatMap((v) => {
    const c = clients.find((x) => x.id === v.clientId)!
    const w = c.status === 'vip' ? 4 : c.status === 'inactive' ? 0 : c.type === 'company' ? 3 : 2
    return Array.from({ length: w }, () => v)
  })
  // Для давней истории — все клиенты, в т.ч. «уснувшие» (их последние визиты остаются в прошлом)
  const oldPool = vehicles.flatMap((v) => {
    const c = clients.find((x) => x.id === v.clientId)!
    const w = c.status === 'inactive' ? 3 : c.type === 'company' ? 2 : 1
    return Array.from({ length: w }, () => v)
  })
  // «Уснувшие» клиенты перестали ездить 3–11 месяцев назад (сегменты «под угрозой» и «ушедшие»)
  const churn = new Map<string, number>()
  clients.filter((c) => c.status === 'inactive').forEach((c, i) => churn.set(c.id, i % 2 ? -ri(190, 330) : -ri(95, 170)))
  const clientMap = new Map(clients.map((c) => [c.id, c]))
  /** Автомобиль клиента, который уже был в базе на эту дату и ещё не «ушёл» */
  const pickV = (pool: Vehicle[], offset: number) => {
    const d = day(offset)
    const ok = (v: Vehicle) => {
      const ch = churn.get(v.clientId)
      return clientMap.get(v.clientId)!.createdAt <= d && (ch === undefined || offset <= ch)
    }
    let v = pick(pool)
    for (let i = 0; i < 20 && !ok(v); i++) v = pick(pool)
    for (let i = 0; i < 20 && !ok(v); i++) v = pick(vehiclePool)
    return v
  }

  // «Сейчас» для статусов сегодняшних записей (зажато в рабочие часы, чтобы демо выглядело живым)
  const nowMin = Math.min(Math.max(now.getHours() * 60 + now.getMinutes(), 11 * 60 + 30), 16 * 60)

  // ─────────── Заказ-наряды ───────────
  const workOrders: WorkOrder[] = []
  const fits = (s: Service, v: Vehicle) => v.make === 'BMW' || !s.name.includes('BMW')
  const pickServicesFor = (cats: ServiceCategory[], max: number, v: Vehicle) => {
    const from = (cat: ServiceCategory) => {
      const list = byCat(cat).filter((s) => fits(s, v))
      return list.length ? list : byCat('Диагностика').filter((s) => fits(s, v))
    }
    const first = pick(from(pick(cats)))
    const list = [first]
    if (max > 1 && chance(0.4)) {
      const extra = pick(from(pick(cats)))
      if (!list.includes(extra)) list.push(extra)
    }
    if (max > 2 && chance(0.15)) {
      const extra = pick(services.filter((s) => s.active && s.price < 20000))
      if (!list.includes(extra)) list.push(extra)
    }
    return list
  }

  const buildParts = (svcs: Service[], premium: boolean): PartLine[] => {
    const lines: PartLine[] = []
    for (const s of svcs) {
      for (const [name, article, brand, price, qty] of PARTS[s.code] ?? []) {
        if (lines.some((l) => l.article === article)) continue
        const p = premium ? price : Math.round((price * 0.55) / 100) * 100
        const item = stockBySku.get(article)
        lines.push({
          id: `pl${lines.length}${ri(100, 999)}`,
          name,
          article,
          brand: premium ? brand : pick(['Toyota', 'Hyundai/Kia', 'Bosch', 'Mann', 'NGK', 'Febi']),
          qty: qty ? ri(qty[0], qty[1]) : 1,
          price: p,
          stockItemId: item?.id,
          cost: Math.round((p * 0.62) / 100) * 100,
          unit: item?.unit,
        })
      }
    }
    return lines
  }

  const isPremium = (v: Vehicle) => VT_ROWS.find((t) => t.model === v.model)?.premium ?? false

  const createOrder = (o: {
    v: Vehicle
    offset: number
    startMin: number
    svcs: Service[]
    status: WorkOrderStatus
    bayId: string
    mechanicId: string
    appointmentId?: string
  }) => {
    const c = clients.find((x) => x.id === o.v.clientId)!
    const createdAt = at(o.offset, o.startMin)
    const history = [{ at: createdAt, text: 'Заказ-наряд создан' }]
    const closed = o.status === 'closed'
    const closedOffset = closed ? Math.min(0, o.offset + (chance(0.75) ? 0 : ri(1, 2))) : undefined
    const closeMin = closedOffset === 0 ? Math.min(o.startMin + 200, Math.max(nowMin - 5, o.startMin + 30)) : o.startMin + 200
    if (o.status !== 'new') history.push({ at: at(o.offset, o.startMin + 10), text: 'Автомобиль принят, начата диагностика' })
    if (['in_progress', 'waiting_parts', 'ready', 'closed'].includes(o.status))
      history.push({ at: at(o.offset, o.startMin + 40), text: 'Работы согласованы с клиентом' })
    if (o.status === 'waiting_parts') history.push({ at: at(o.offset, o.startMin + 60), text: 'Заказаны запчасти у поставщика' })
    if (o.status === 'ready' || closed) history.push({ at: at(closedOffset ?? o.offset, closed ? closeMin - 20 : o.startMin + 180), text: 'Работы выполнены, автомобиль готов' })
    if (closed) history.push({ at: at(closedOffset!, closeMin), text: 'Автомобиль выдан клиенту, заказ закрыт' })

    const premium = isPremium(o.v)
    const parts = o.status === 'diagnostics' || o.status === 'new' ? [] : buildParts(o.svcs, premium)
    const works = o.svcs.map((s, i) => ({
      id: `wl${i}${ri(100, 999)}`,
      serviceId: s.id,
      name: s.name,
      qty: 1,
      price: s.price,
      employeeId: o.mechanicId,
    }))
    const wo: WorkOrder = {
      id: `wo${workOrders.length + 1}`,
      number: '',
      clientId: c.id,
      vehicleId: o.v.id,
      appointmentId: o.appointmentId,
      status: o.status,
      createdAt,
      plannedAt: day(o.offset + (o.status === 'waiting_parts' ? ri(1, 3) : 0)),
      closedAt: closed ? at(closedOffset!, closeMin) : undefined,
      mileage: Math.max(800, o.v.mileage + o.offset * ri(30, 55)),
      complaint: pick(COMPLAINTS[o.svcs[0].category]),
      recommendations: closed || o.status === 'ready' ? pick(RECOMMENDATIONS) : undefined,
      receiverId: pick(['e3', 'e4']),
      mechanicId: o.mechanicId,
      bayId: o.bayId,
      works,
      parts,
      discount: c.discount,
      payment: 'unpaid',
      paid: 0,
      history,
    }
    if (closed) {
      // недоплаты встречаются только в свежих заказах — старые давно закрыты
      wo.payment = chance(o.offset >= -30 ? 0.05 : 0.002) ? 'partial' : 'paid'
    } else if (o.status === 'ready') {
      wo.payment = chance(0.4) ? 'partial' : 'unpaid'
    }
    const works$ = works.reduce((s, l) => s + l.price * l.qty, 0)
    const total = works$ + parts.reduce((s, l) => s + l.price * l.qty, 0) - Math.round((works$ * wo.discount) / 100)
    wo.paid = wo.payment === 'paid' ? total : wo.payment === 'partial' ? Math.round(total * 0.5 / 1000) * 1000 : 0
    // Приёмка, списание и отказ клиента от части рекомендованных работ
    if (!closed || o.offset >= -14) wo.inspection = makeInspection(createdAt)
    if (closed) wo.writtenOff = true
    if (closed && o.offset >= -200 && c.type === 'individual' && chance(0.12)) {
      const upCode = pick(UPSELL)
      const up = services.find((x) => x.code === upCode)!
      if (!wo.works.some((w) => w.serviceId === up.id))
        wo.works.push({ id: `wl9${ri(100, 999)}`, serviceId: up.id, name: up.name, qty: 1, price: up.price, employeeId: o.mechanicId, status: 'declined' })
    }
    workOrders.push(wo)
    return wo
  }

  // Давняя история (год назад … 71 день назад) — реже, без записей
  for (let off = -365; off <= -71; off++) {
    const wd = weekday(off)
    if (wd === 7) continue
    const n = wd === 6 ? ri(0, 2) : ri(1, 3)
    for (let k = 0; k < n; k++) {
      const bayId = pick(DEFAULT_BAYS).id
      const v = pickV(oldPool, off)
      createOrder({
        v,
        offset: off,
        startMin: ri(9 * 2, 17 * 2) * 30,
        svcs: pickServicesFor(BAY_CATEGORIES[bayId], 3, v),
        status: chance(0.03) ? 'cancelled' : 'closed',
        bayId,
        mechanicId: mechFor(bayId, off),
      })
    }
  }

  // История: закрытые заказ-наряды за прошлые ~2 месяца
  const BAYS = DEFAULT_BAYS.map((b) => b.id)
  for (let off = -70; off <= -11; off++) {
    const wd = weekday(off)
    if (wd === 7) continue
    const n = wd === 6 ? ri(3, 6) : ri(6, 11)
    for (let k = 0; k < n; k++) {
      const bayId = pick(BAYS)
      const v = pickV(vehiclePool, off)
      createOrder({
        v,
        offset: off,
        startMin: ri(9 * 2, 17 * 2) * 30,
        svcs: pickServicesFor(BAY_CATEGORIES[bayId], 3, v),
        status: chance(0.03) ? 'cancelled' : 'closed',
        bayId,
        mechanicId: mechFor(bayId, off),
      })
    }
  }

  // ─────────── Записи (−10 … +14 дней) ───────────
  const appointments: Appointment[] = []
  const activeLeft: WorkOrderStatus[] = ['waiting_parts', 'approval', 'ready', 'waiting_parts', 'ready', 'approval']
  const srcPool: { v: AppointmentSource; w: number }[] = [
    { v: 'phone', w: 5 },
    { v: 'online', w: 3 },
    { v: 'whatsapp', w: 4 },
    { v: 'bmwtown', w: 2 },
    { v: 'walk_in', w: 1 },
  ]

  for (let off = -10; off <= 14; off++) {
    const wd = weekday(off)
    if (wd === 7) continue
    const open = wd === 6 ? 10 * 60 : 9 * 60
    const close = wd === 6 ? 17 * 60 : 20 * 60
    const fill = off > 7 ? 0.35 : off > 2 ? 0.55 : 0.72
    const usedVehicles = new Set<string>()
    for (const bayId of BAYS) {
      let t = open + (chance(0.5) ? 0 : 30)
      while (t < close - 30) {
        if (!chance(fill)) {
          t += pick([30, 60, 60, 90])
          continue
        }
        let v = pickV(vehiclePool, off)
        for (let tries = 0; tries < 6 && usedVehicles.has(v.id); tries++) v = pickV(vehiclePool, off)
        const svcs = pickServicesFor(BAY_CATEGORIES[bayId], 2, v)
        const dur = Math.max(30, Math.ceil(svcs.reduce((s, x) => s + x.durationMin, 0) / 30) * 30)
        if (t + dur > close) break
        usedVehicles.add(v.id)

        let status: AppointmentStatus
        if (off < 0) status = chance(0.86) ? 'done' : chance(0.5) ? 'no_show' : 'cancelled'
        else if (off === 0) {
          if (t + dur <= nowMin) status = 'done'
          else if (t <= nowMin) status = 'in_progress'
          else if (t - nowMin <= 40) status = chance(0.6) ? 'arrived' : 'confirmed'
          else status = chance(0.75) ? 'confirmed' : 'scheduled'
        } else status = off <= 2 ? (chance(0.6) ? 'confirmed' : 'scheduled') : chance(0.04) ? 'cancelled' : 'scheduled'

        let source = weighted(srcPool).v
        if (source === 'walk_in' && off > 0) source = 'phone'

        // Запись создана в прошлом; обычные онлайн-записи — давно обработаны (не «новые»)
        const createdOff = Math.min(off - ri(1, 9), source === 'online' ? -4 : 0)
        const appt: Appointment = {
          id: `a${appointments.length + 1}`,
          clientId: v.clientId,
          vehicleId: v.id,
          date: day(off),
          start: minToTime(t),
          durationMin: dur,
          serviceIds: svcs.map((s) => s.id),
          employeeId: mechFor(bayId, off),
          bayId,
          status,
          source,
          comment: chance(0.2) ? pick(['Клиент подождёт в зоне отдыха', 'Нужна подменная машина', 'Перезвонить за час', 'Привезёт свои запчасти']) : undefined,
          createdAt: createdOff === 0 ? at(0, ri(9 * 60, Math.max(9 * 60 + 1, nowMin - 30))) : at(createdOff, ri(9 * 60, 19 * 60)),
        }

        // История, подтверждение, напоминания и причины отмен
        const hist = [{ at: appt.createdAt, text: `Запись создана · ${APPT_SOURCE[source]}` }]
        const reminded = off <= 1 && status !== 'cancelled' && chance(off === 1 ? 0.6 : 0.9)
        const remindAt = off <= 0 ? at(off - 1, 18 * 60 + ri(0, 50)) : at(0, 9 * 60 + ri(30, 100))
        if (reminded) {
          appt.reminderSentAt = remindAt
          appt.reminderChannel = chance(0.7) ? 'whatsapp' : 'sms'
          hist.push({ at: remindAt, text: `Напоминание отправлено (${appt.reminderChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'})` })
        }
        if (['confirmed', 'arrived', 'in_progress', 'done'].includes(status)) {
          appt.confirmedAt = reminded
            ? new Date(new Date(remindAt).getTime() + ri(10, 80) * 60000).toISOString()
            : off <= 0
              ? at(off - 1, 19 * 60 + ri(0, 40))
              : at(0, 10 * 60 + ri(0, 60))
          hist.push({ at: appt.confirmedAt, text: 'Клиент подтвердил запись' })
        }
        if (['arrived', 'in_progress', 'done'].includes(status)) hist.push({ at: at(off, t - 10), text: 'Клиент приехал' })
        if (['in_progress', 'done'].includes(status)) hist.push({ at: at(off, t + 5), text: 'Начаты работы' })
        if (status === 'done') hist.push({ at: at(off, t + dur), text: 'Работы выполнены' })
        if (status === 'cancelled') {
          appt.cancelReason = pick(['Клиент передумал', 'Перенёс на другую дату', 'Не дозвонились для подтверждения', 'Решил вопрос в другом сервисе'])
          hist.push({ at: off > 0 ? at(0, 9 * 60 + ri(0, 120)) : at(off, Math.max(9 * 60, t - 90)), text: `Запись отменена · ${appt.cancelReason}` })
        }
        if (status === 'no_show') {
          appt.cancelReason = 'Не приехал без предупреждения'
          hist.push({ at: at(off, t + 30), text: 'Отмечено: клиент не приехал' })
        }
        appt.history = hist.sort((x, y) => x.at.localeCompare(y.at))

        if (status === 'done' || status === 'in_progress') {
          let woStatus: WorkOrderStatus = 'closed'
          if (status === 'in_progress') woStatus = chance(0.35) ? 'diagnostics' : 'in_progress'
          else if (off >= -3 && activeLeft.length && chance(0.3)) woStatus = activeLeft.shift()!
          const wo = createOrder({ v, offset: off, startMin: t, svcs, status: woStatus, bayId, mechanicId: mechFor(bayId, off), appointmentId: appt.id })
          appt.workOrderId = wo.id
        }
        appointments.push(appt)
        t += dur + (chance(0.5) ? 0 : 30)
      }
    }
  }

  // Свежие онлайн-записи, ещё не подтверждённые администратором
  const fresh = appointments.filter((a) => a.status === 'scheduled' && a.date >= day(1) && a.date <= day(3))
  for (const a of [fresh[1], fresh[4]].filter(Boolean)) {
    a.source = 'online'
    a.createdAt = new Date(now.getTime() - ri(25, 300) * 60000).toISOString()
    a.reminderSentAt = undefined
    a.reminderChannel = undefined
    a.history = [{ at: a.createdAt, text: 'Запись создана · Онлайн-запись' }]
  }

  // Пара свежих заказ-нарядов без записи (клиент приехал сам)
  for (let k = 0; k < 2; k++) {
    const v = pickV(vehiclePool, 0)
    createOrder({
      v,
      offset: 0,
      startMin: nowMin - ri(10, 60),
      svcs: pickServicesFor(['Диагностика', 'Ходовая'], 1, v),
      status: 'new',
      bayId: 'b3',
      mechanicId: 'e8',
    })
  }

  // Нумерация по дате создания
  workOrders.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  workOrders.forEach((w, i) => {
    w.number = `ЗН-${String(1001 + i).padStart(6, '0')}`
  })

  // ─────────── Закупки и движение склада ───────────
  const purchaseOrders: PurchaseOrder[] = []
  const stockMoves: StockMove[] = []
  const newPO = (po: Omit<PurchaseOrder, 'id' | 'number'>) => {
    const full: PurchaseOrder = { ...po, id: `po${purchaseOrders.length + 1}`, number: `ЗП-${String(101 + purchaseOrders.length).padStart(4, '0')}` }
    purchaseOrders.push(full)
    return full
  }
  for (const [off, sup] of [[-12, 'sp2'], [-5, 'sp1']] as const) {
    const items = stock.filter((x) => x.supplierId === sup || (sup === 'sp2' && x.supplierId === 'sp4')).slice(0, 5)
    const po = newPO({
      supplierId: sup,
      status: 'received',
      createdAt: at(off - 2, 10 * 60),
      expectedAt: day(off),
      receivedAt: at(off, 15 * 60),
      lines: items.map((x) => ({ stockItemId: x.id, qty: x.unit === 'л' ? 40 : ri(4, 10), cost: x.cost })),
    })
    po.lines.forEach((l) =>
      stockMoves.push({ id: `sm${stockMoves.length + 1}`, at: po.receivedAt!, stockItemId: l.stockItemId, qty: l.qty, kind: 'receipt', purchaseOrderId: po.id, note: `Приход по ${po.number}` }),
    )
  }
  for (const wo of workOrders.filter((w) => w.status === 'waiting_parts')) {
    const lines = wo.parts.filter((x) => x.stockItemId).map((x) => ({ stockItemId: x.stockItemId!, qty: x.qty, cost: x.cost ?? 0 }))
    if (!lines.length) continue
    newPO({
      supplierId: stock.find((x) => x.id === lines[0].stockItemId)?.supplierId ?? 'sp3',
      status: 'ordered',
      createdAt: wo.history.find((h) => h.text.includes('Заказаны'))?.at ?? wo.createdAt,
      expectedAt: wo.plannedAt ?? day(2),
      lines,
      workOrderId: wo.id,
      note: `Под заказ-наряд ${wo.number}`,
    })
    // этих запчастей на складе нет — поэтому и ждём
    lines.forEach((l) => {
      const item = stock.find((x) => x.id === l.stockItemId)!
      item.qty = Math.min(item.qty, Math.max(0, l.qty - 1))
    })
  }
  const lowStock = stock.filter((x) => x.qty <= x.minQty && x.unit !== 'л').slice(0, 4)
  if (lowStock.length)
    newPO({
      supplierId: 'sp4',
      status: 'draft',
      createdAt: at(0, 9 * 60 + 20),
      expectedAt: day(1),
      lines: lowStock.map((x) => ({ stockItemId: x.id, qty: Math.max(1, x.minQty * 2 - x.qty), cost: x.cost })),
      note: 'Пополнение минимального остатка',
    })
  const since30 = at(-30, 0)
  for (const wo of workOrders.filter((w) => w.status === 'closed' && w.closedAt && w.closedAt >= since30))
    for (const x of wo.parts)
      if (x.stockItemId && x.status !== 'declined')
        stockMoves.push({ id: `sm${stockMoves.length + 1}`, at: wo.closedAt!, stockItemId: x.stockItemId, qty: -x.qty, kind: 'writeoff', workOrderId: wo.id, note: `Списание по ${wo.number}` })
  stockMoves.sort((a, b) => a.at.localeCompare(b.at))

  // ─────────── Зарплата: премии, штрафы, авансы, выплаты ───────────
  const curM = monthKey(day(0))
  const prevM = shiftMonth(curM, -1)
  const payAdjustments: PayAdjustment[] = []
  const addAdj = (employeeId: string, month: string, kind: PayAdjustment['kind'], amount: number, note: string, iso: string) =>
    payAdjustments.push({ id: `pa${payAdjustments.length + 1}`, employeeId, month, kind, amount, note, at: iso })
  const isoOf = (date: string) => new Date(`${date}T12:00:00`).toISOString()
  for (const m of [shiftMonth(curM, -2), prevM, curM]) {
    const d15 = `${m}-15`
    if (d15 > day(0)) continue
    for (const e of employees) {
      if (e.id === 'e1' || e.status === 'dismissed') continue
      const amount = e.salaryType === 'percent' ? 100_000 : Math.round(((e.salaryFixed ?? 0) * 0.4) / 1000) * 1000
      if (amount) addAdj(e.id, m, 'advance', amount, 'Аванс за первую половину месяца', isoOf(d15))
    }
  }
  addAdj('e5', prevM, 'bonus', 40_000, 'План по нормо-часам выполнен', isoOf(`${prevM}-28`))
  addAdj('e8', prevM, 'bonus', 25_000, 'Сложная диагностика электрики BMW', isoOf(`${prevM}-20`))
  addAdj('e7', prevM, 'penalty', 10_000, 'Повторный ремонт по гарантии', isoOf(`${prevM}-18`))
  addAdj('e6', curM, 'bonus', 15_000, 'Наставничество нового механика', isoOf(day(0)))
  addAdj('e11', curM, 'penalty', 5_000, 'Опоздание на смену', isoOf(day(-1) < `${curM}-01` ? day(0) : day(-1)))
  // зарплата выплачивается 5-го числа следующего месяца
  const payrollPaid: Record<string, Record<string, string>> = {}
  for (const m of [shiftMonth(curM, -2), prevM]) {
    const payday = `${shiftMonth(m, 1)}-05`
    if (payday > day(0)) continue
    payrollPaid[m] = Object.fromEntries(employees.map((e) => [e.id, new Date(`${payday}T10:00:00`).toISOString()]))
  }

  // ─────────── Настройки ───────────
  const settings: Settings = {
    company: {
      name: 'AutoService Ecosystem',
      legalName: 'ТОО «AutoService Ecosystem»',
      bin: '210940012345',
      city: 'Алматы',
      address: 'пр. Рыскулова, 140/2',
      phone: '+7 727 355 00 00',
      email: 'service@autoservice.kz',
      website: 'autoservice.kz',
      bank: 'АО «Kaspi Bank»',
      iik: 'KZ12722S000012345678',
      bik: 'CASPKZKA',
      kbe: '17',
      director: 'Нуржанов Е. К.',
    },
    workHours: [1, 2, 3, 4, 5, 6, 7].map((d) => ({
      day: d,
      enabled: d !== 7,
      open: d === 6 ? '10:00' : '09:00',
      close: d === 6 ? '17:00' : '20:00',
    })),
    bays: DEFAULT_BAYS.map((b) => ({ ...b })),
    orderPrefix: 'ЗН',
    normHourPrice: 18000,
    vatEnabled: true,
    vatRate: 12,
    currency: 'KZT',
    notifications: {
      smsReminder: true,
      whatsappReminder: true,
      reminderHours: 24,
      serviceReminder: true,
      reviewRequest: false,
      emailReports: true,
    },
    integrations: [
      { id: 'bmwtown', name: 'BMW Town', description: 'Обмен клиентами, автомобилями и онлайн-записями с платформой BMW Town', status: 'planned' },
      { id: 'whatsapp', name: 'WhatsApp Business', description: 'Напоминания о записи и согласование работ в мессенджере', status: 'available' },
      { id: 'kaspi', name: 'Kaspi Pay', description: 'Оплата заказ-нарядов по QR-коду и счёту', status: 'available' },
      { id: '1c', name: '1С:Бухгалтерия', description: 'Выгрузка актов, счетов и реализаций', status: 'available' },
      { id: '2gis', name: '2GIS', description: 'Онлайн-запись из карточки компании и сбор отзывов', status: 'available' },
      { id: 'telegram', name: 'Telegram-бот', description: 'Уведомления сотрудникам о новых записях и заказах', status: 'connected' },
      { id: 'parts', name: 'Поставщики запчастей', description: 'Проценка и заказ запчастей у поставщиков', status: 'planned' },
    ],
    loyalty: { enabled: true, tiers: DEFAULT_TIERS.map((t) => ({ ...t })), maxRedeemPercent: 30, birthdayBonus: 5000 },
    onlineBooking: { enabled: true, autoConfirm: false, minLeadHours: 2, maxDaysAhead: 14 },
  }

  // ─────────── Бонусный счёт: начисления по закрытым заказ-нарядам, списания, подарки ───────────
  const bonusTxs: BonusTx[] = []
  const balance = new Map<string, number>()
  const addTx = (tx: Omit<BonusTx, 'id'>) => {
    bonusTxs.push({ ...tx, id: `bt${bonusTxs.length + 1}` })
    balance.set(tx.clientId, (balance.get(tx.clientId) ?? 0) + tx.amount)
  }
  const clientById = new Map(clients.map((c) => [c.id, c]))
  const spendHistory = new Map<string, { day: string; total: number }[]>()
  for (const o of workOrders.filter((x) => x.status === 'closed' && x.closedAt).sort((a, b) => a.closedAt!.localeCompare(b.closedAt!))) {
    const c = clientById.get(o.clientId)
    if (!c || c.type === 'company') continue
    const d = localDay(o.closedAt!)
    const hist = spendHistory.get(c.id) ?? []
    const from = addDaysISO(d, -365)
    const { tier } = tierFor(hist.filter((h) => h.day > from).reduce((s, h) => s + h.total, 0), settings.loyalty.tiers)
    const total = orderTotals(o).total
    const bal = balance.get(c.id) ?? 0
    if (bal >= 5000 && chance(0.2)) {
      const amt = Math.min(bal, Math.floor((total * 0.3) / 1000) * 1000)
      if (amt >= 1000) addTx({ clientId: c.id, at: o.closedAt!, amount: -amt, kind: 'redeem', workOrderId: o.id, note: `Оплата ${o.number}` })
    }
    const acc = accrualFor(o, tier.accrual)
    if (acc > 0) addTx({ clientId: c.id, at: o.closedAt!, amount: acc, kind: 'accrual', workOrderId: o.id, note: `За ${o.number} · ${tier.name} ${tier.accrual}%` })
    hist.push({ day: d, total })
    spendHistory.set(c.id, hist)
  }
  for (const c of clients) {
    if (c.type !== 'individual' || !c.birthday || !chance(0.7)) continue
    const thisYearBd = `${thisYear}-${c.birthday.slice(5)}`
    const when = thisYearBd <= day(0) ? thisYearBd : `${thisYear - 1}-${c.birthday.slice(5)}`
    if (when > c.createdAt) addTx({ clientId: c.id, at: new Date(`${when}T10:00:00`).toISOString(), amount: settings.loyalty.birthdayBonus, kind: 'gift', note: 'Подарок на день рождения' })
  }
  bonusTxs.sort((a, b) => a.at.localeCompare(b.at))
  clients.forEach((c) => (c.bonus = balance.get(c.id) ?? 0))

  // ─────────── Заметки и задачи ───────────
  const NOTE_TEXTS = [
    'Звонил, уточнял стоимость замены колодок — перезвонить после 15-го.',
    'Просил подобрать оригинальные диски, отправили варианты в WhatsApp.',
    'Остался доволен скоростью ремонта, оставил отзыв в 2GIS.',
    'Жаловался на запах в салоне после чистки кондиционера — повторно обработали бесплатно.',
    'Планирует продавать автомобиль весной — предложить предпродажную подготовку.',
    'Ездит в командировки, удобно забирать авто вечером после 19:00.',
  ]
  const AUTHORS = ['Динара Сейтказы', 'Артём Белов', 'Айжан Толегенова']
  const notes: ClientNote[] = []
  for (const c of clients) {
    if (!chance(0.32)) continue
    const age = Math.max(1, Math.min(60, diffDays(day(0), c.createdAt)))
    for (let k = 0; k < ri(1, 2); k++)
      notes.push({ id: `n${notes.length + 1}`, clientId: c.id, at: at(-ri(1, age), ri(9 * 60, 19 * 60)), author: pick(AUTHORS), text: pick(NOTE_TEXTS) })
  }
  const TASKS: [string, number, boolean][] = [
    ['Перезвонить по стоимости ремонта', 0, false],
    ['Предложить запись на плановое ТО', 0, false],
    ['Уточнить, нужны ли зимние шины', -1, false],
    ['Отправить счёт на оплату', -2, false],
    ['Согласовать замену тормозных дисков', 2, false],
    ['Поздравить с днём рождения', 5, false],
    ['Узнать, всё ли в порядке после ремонта', -3, true],
  ]
  const taskClients = clients.filter((c) => c.status !== 'inactive')
  const tasks: ClientTask[] = TASKS.map(([title, due, done], i) => ({
    id: `t${i + 1}`,
    clientId: title.includes('счёт') ? clients.find((c) => c.type === 'company')!.id : taskClients[(i * 7 + 3) % taskClients.length].id,
    title,
    due: day(due),
    done,
    assigneeId: pick(['e2', 'e3', 'e4']),
    createdAt: at(Math.min(due, 0) - ri(1, 5), ri(9 * 60, 18 * 60)),
  }))

  // ─────────── Прошлые рассылки ───────────
  const messages: Message[] = []
  const campaigns: Campaign[] = []
  const PAST: [name: string, segment: string, label: string, channel: Message['channel'], off: number, tpl: string, share: number][] = [
    ['Подготовка к зиме: шиномонтаж −10%', 'all', 'Все клиенты', 'whatsapp', -26, 'winter', 0.6],
    ['Вернуть ушедших: диагностика в подарок', 'lost', 'Ушедшие', 'sms', -16, 'winback', 1],
    ['Напоминание о плановом ТО', 'service_due', 'Пора на ТО', 'whatsapp', -6, 'service', 1],
  ]
  const segs = computeInsights({ clients, vehicles, workOrders, appointments, settings })
  PAST.forEach(([name, segment, label, channel, off, tplId, share], i) => {
    const sentAt = at(off, 11 * 60)
    const tpl = TEMPLATES.find((t) => t.id === tplId)!.text
    const recipients = clients.filter(
      (c) => c.type === 'individual' && c.consentSms && c.createdAt <= day(off) && segs.get(c.id)!.segments.includes(segment as never) && chance(share),
    )
    const id = `cmp${i + 1}`
    campaigns.push({ id, name, segment, segmentLabel: label, channel, text: tpl, sentAt, recipients: recipients.length })
    for (const c of recipients) {
      const r = rnd()
      messages.push({
        id: `m${messages.length + 1}`,
        clientId: c.id,
        at: sentAt,
        channel,
        text: renderTemplate(tpl, { client: c, vehicle: vehicles.find((v) => v.clientId === c.id), settings }),
        kind: 'campaign',
        campaignId: id,
        status: channel === 'sms' ? (r < 0.05 ? 'failed' : 'delivered') : r < 0.06 ? 'failed' : r < 0.35 ? 'delivered' : 'read',
      })
    }
  })

  // Отклик на рассылки: часть получателей записалась онлайн или через WhatsApp в течение 1–3 дней
  const attribute = (idx: number, source: AppointmentSource, n: number) => {
    const cmp = campaigns[idx]
    if (!cmp) return
    const ids = new Set(messages.filter((m) => m.campaignId === cmp.id && m.status !== 'failed').map((m) => m.clientId))
    const minDate = addDaysISO(localDay(cmp.sentAt), 3)
    const picked = new Set<string>()
    for (const a of appointments) {
      if (picked.size >= n) break
      if (!ids.has(a.clientId) || picked.has(a.clientId) || a.date < minDate || a.workOrderId) continue
      picked.add(a.clientId)
      a.source = source
      a.createdAt = new Date(new Date(cmp.sentAt).getTime() + ri(2, 60) * 3_600_000).toISOString()
      a.history = [{ at: a.createdAt, text: `Запись создана · ${APPT_SOURCE[source]}` }, ...(a.history ?? []).slice(1)]
    }
  }
  attribute(0, 'whatsapp', 8)

  // Ответившие на напоминание о ТО записались через WhatsApp на ближайшие дни
  const toCampaign = campaigns[2]
  const to1 = services.find((x) => x.code === 'TO-01')!
  if (toCampaign)
    messages
      .filter((m) => m.campaignId === toCampaign.id && m.status === 'read')
      .slice(0, 7)
      .forEach((m, k) => {
        const v = vehicles.find((x) => x.clientId === m.clientId)
        if (!v) return
        for (let off = 1 + (k % 5); off <= 12; off++) {
          if (weekday(off) === 7) continue
          const d = day(off)
          const busy = appointments.filter((a) => a.date === d && a.bayId === 'b1' && a.status !== 'cancelled')
          const slot = [10, 11, 12, 14, 15, 16]
            .map((h) => h * 60)
            .find((t) => !busy.some((a) => t < timeToMin(a.start) + a.durationMin && timeToMin(a.start) < t + 60))
          if (slot === undefined) continue
          const createdAt = new Date(new Date(toCampaign.sentAt).getTime() + ri(1, 48) * 3_600_000).toISOString()
          appointments.push({
            id: `a${appointments.length + 1}`,
            clientId: m.clientId,
            vehicleId: v.id,
            date: d,
            start: minToTime(slot),
            durationMin: 60,
            serviceIds: [to1.id],
            employeeId: 'e5',
            bayId: 'b1',
            status: off === 1 ? 'confirmed' : 'scheduled',
            source: 'whatsapp',
            comment: 'Ответ на напоминание о ТО',
            createdAt,
            history: [{ at: createdAt, text: 'Запись создана · WhatsApp' }],
          })
          break
        }
      })

  return {
    clients,
    vehicles,
    employees,
    services,
    appointments,
    workOrders,
    bonusTxs,
    notes,
    tasks,
    messages,
    campaigns,
    stock,
    suppliers,
    purchaseOrders,
    stockMoves,
    schedule,
    payAdjustments,
    payrollPaid,
    settings,
    seedDate: day(0),
  }
}

/** Сдвигает все даты демо-данных на `days` дней вперёд (чтобы сохранённые данные не «устаревали»). */
export function shiftDemoData<T extends Omit<DemoData, 'settings'>>(d: T, days: number): T {
  if (!days) return d
  const sd = (s?: string) => (s ? toISODate(addDays(new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)), days)) : s)
  const si = (s?: string) => (s ? new Date(new Date(s).getTime() + days * 86_400_000).toISOString() : s)
  return {
    ...d,
    clients: d.clients.map((c) => ({ ...c, createdAt: sd(c.createdAt)! })),
    vehicles: d.vehicles.map((v) => ({ ...v, createdAt: sd(v.createdAt)!, nextServiceDate: sd(v.nextServiceDate) })),
    appointments: d.appointments.map((a) => ({
      ...a,
      date: sd(a.date)!,
      createdAt: si(a.createdAt)!,
      confirmedAt: si(a.confirmedAt),
      reminderSentAt: si(a.reminderSentAt),
      history: a.history?.map((h) => ({ ...h, at: si(h.at)! })),
    })),
    workOrders: d.workOrders.map((w) => ({
      ...w,
      createdAt: si(w.createdAt)!,
      closedAt: si(w.closedAt),
      plannedAt: sd(w.plannedAt),
      history: w.history.map((h) => ({ ...h, at: si(h.at)! })),
      estimateSentAt: si(w.estimateSentAt),
      inspection: w.inspection && { ...w.inspection, signedAt: si(w.inspection.signedAt) },
    })),
    stockMoves: d.stockMoves?.map((x) => ({ ...x, at: si(x.at)! })) ?? [],
    schedule: Object.fromEntries(
      Object.entries(d.schedule ?? {}).map(([emp, m]) => [emp, Object.fromEntries(Object.entries(m).map(([date, t]) => [sd(date)!, t]))]),
    ),
    payAdjustments: d.payAdjustments?.map((x) => ({ ...x, at: si(x.at)! })) ?? [],
    purchaseOrders: d.purchaseOrders?.map((x) => ({ ...x, createdAt: si(x.createdAt)!, expectedAt: sd(x.expectedAt)!, receivedAt: si(x.receivedAt) })) ?? [],
    bonusTxs: d.bonusTxs?.map((x) => ({ ...x, at: si(x.at)! })) ?? [],
    notes: d.notes?.map((x) => ({ ...x, at: si(x.at)! })) ?? [],
    tasks: d.tasks?.map((x) => ({ ...x, due: sd(x.due)!, createdAt: si(x.createdAt)! })) ?? [],
    messages: d.messages?.map((x) => ({ ...x, at: si(x.at)! })) ?? [],
    campaigns: d.campaigns?.map((x) => ({ ...x, sentAt: si(x.sentAt)! })) ?? [],
    seedDate: sd(d.seedDate)!,
  }
}
