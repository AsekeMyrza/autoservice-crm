import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  Bell,
  CalendarPlus,
  Car,
  ChevronDown,
  ClipboardList,
  FilePlus2,
  Menu as MenuIcon,
  Moon,
  Package,
  Plus,
  Search,
  Sun,
  CalendarClock,
  Boxes,
  ClipboardCheck,
  Globe,
  UserPlus,
} from 'lucide-react'
import { useUI, getTheme, setTheme } from '../../store/ui'
import { useData } from '../../store/data'
import { useLookups, vehicleTitle, clientTitle } from '../../store/selectors'
import { Button, IconButton } from '../ui/primitives'
import { Menu, MenuItem } from '../ui/overlays'
import { diffDays, fmtRelDay, fmtWeekdayLong, todayISO } from '../../lib/utils'
import { isNewOnline } from '../../lib/schedule'
import { reservedMap, stockState } from '../../lib/inventory'

export function Topbar() {
  const setSidebar = useUI((s) => s.setSidebar)
  const setPalette = useUI((s) => s.setPalette)
  const openModal = useUI((s) => s.openModal)
  const [theme, setThemeState] = useState(getTheme())
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [setPalette])

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line/80 bg-canvas/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <IconButton label="Меню" className="lg:hidden" onClick={() => setSidebar(true)}>
          <MenuIcon className="size-5" />
        </IconButton>

        <button
          onClick={() => setPalette(true)}
          className="group flex h-9.5 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-line bg-surface px-3 text-sm text-muted shadow-xs transition-colors hover:border-line-strong sm:max-w-md"
        >
          <Search className="size-4 shrink-0" />
          <span className="truncate">Поиск клиентов, авто, госномеров, заказ-нарядов…</span>
          <kbd className="ml-auto hidden shrink-0 rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10.5px] text-muted sm:inline">
            {isMac ? '⌘' : 'Ctrl'} K
          </kbd>
        </button>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <span className="mr-2 hidden text-[13px] text-muted capitalize xl:inline">{fmtWeekdayLong(todayISO())}</span>

          <Notifications />

          <IconButton
            label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            onClick={() => {
              const t = theme === 'dark' ? 'light' : 'dark'
              setTheme(t)
              setThemeState(t)
            }}
          >
            {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </IconButton>

          <Menu
            width="w-64"
            trigger={({ toggle }) => (
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={toggle} className="ml-1">
                <span className="hidden sm:inline">Создать</span>
                <ChevronDown className="-mr-1 hidden size-3.5 opacity-70 sm:block" />
              </Button>
            )}
          >
            {(close) => (
              <>
                <MenuItem icon={<CalendarPlus />} hint="Запись" onClick={() => (close(), openModal({ type: 'appointment' }))}>
                  Записать клиента
                </MenuItem>
                <MenuItem icon={<FilePlus2 />} hint="ЗН" onClick={() => (close(), openModal({ type: 'workOrder' }))}>
                  Заказ-наряд
                </MenuItem>
                <div className="my-1 h-px bg-line" />
                <MenuItem icon={<UserPlus />} onClick={() => (close(), openModal({ type: 'client' }))}>
                  Клиента
                </MenuItem>
                <MenuItem icon={<Car />} onClick={() => (close(), openModal({ type: 'vehicle' }))}>
                  Автомобиль
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      </div>
    </header>
  )
}

function Notifications() {
  const navigate = useNavigate()
  const workOrders = useData((s) => s.workOrders)
  const appointments = useData((s) => s.appointments)
  const vehicles = useData((s) => s.vehicles)
  const tasks = useData((s) => s.tasks)
  const stock = useData((s) => s.stock)
  const L = useLookups()

  const items = useMemo(() => {
    const today = todayISO()
    const out: { icon: React.ReactNode; title: string; text: string; to: string }[] = []
    tasks
      .filter((t) => !t.done && t.due <= today)
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, 3)
      .forEach((t) =>
        out.push({
          icon: <ClipboardCheck className={t.due < today ? 'size-4 text-rose-500' : 'size-4 text-accent'} />,
          title: t.due < today ? 'Просроченная задача' : 'Задача на сегодня',
          text: `${t.title} · ${clientTitle(L.client.get(t.clientId))}`,
          to: `/clients/${t.clientId}`,
        }),
      )
    appointments
      .filter(isNewOnline)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3)
      .forEach((a) =>
        out.push({
          icon: <Globe className="size-4 text-sky-500" />,
          title: 'Новая онлайн-запись',
          text: `${clientTitle(L.client.get(a.clientId))} · ${fmtRelDay(a.date)}, ${a.start}`,
          to: `/appointments?date=${a.date}&focus=${a.id}`,
        }),
      )
    appointments
      .filter((a) => a.date === today && a.status === 'arrived')
      .slice(0, 2)
      .forEach((a) =>
        out.push({
          icon: <CalendarClock className="size-4 text-violet-500" />,
          title: 'Клиент приехал',
          text: `${clientTitle(L.client.get(a.clientId))} · ${a.start}`,
          to: '/appointments',
        }),
      )
    workOrders
      .filter((o) => o.status === 'waiting_parts')
      .slice(0, 2)
      .forEach((o) =>
        out.push({
          icon: <Package className="size-4 text-amber-500" />,
          title: 'Ожидаются запчасти',
          text: `${o.number} · ${vehicleTitle(L.vehicle.get(o.vehicleId))}`,
          to: `/work-orders/${o.id}`,
        }),
      )
    workOrders
      .filter((o) => o.status === 'ready')
      .slice(0, 2)
      .forEach((o) =>
        out.push({
          icon: <ClipboardList className="size-4 text-emerald-500" />,
          title: 'Готов к выдаче',
          text: `${o.number} · ${clientTitle(L.client.get(o.clientId))}`,
          to: `/work-orders/${o.id}`,
        }),
      )
    const r = reservedMap(workOrders)
    const low = stock.filter((x) => stockState(x, r.get(x.id)) !== 'ok').length
    if (low)
      out.push({
        icon: <Boxes className="size-4 text-amber-500" />,
        title: 'Заканчиваются запчасти',
        text: `${low} поз. ниже минимального остатка`,
        to: '/inventory?filter=low',
      })
    const overdue = vehicles.filter((v) => v.nextServiceDate && diffDays(v.nextServiceDate, today) < 0).length
    if (overdue)
      out.push({
        icon: <Car className="size-4 text-rose-500" />,
        title: 'Просрочено ТО',
        text: `${overdue} авто — пора напомнить клиентам`,
        to: '/vehicles?filter=overdue',
      })
    return out
  }, [workOrders, appointments, vehicles, tasks, stock, L])

  return (
    <Menu
      width="w-80"
      trigger={({ toggle }) => (
        <IconButton label="Уведомления" onClick={toggle} className="relative">
          <Bell className="size-[18px]" />
          {items.length > 0 && (
            <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-accent ring-2 ring-canvas" />
          )}
        </IconButton>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-2.5 pt-1.5 pb-2">
            <span className="text-sm font-semibold">Уведомления</span>
            <span className="text-xs text-muted">{items.length}</span>
          </div>
          {items.map((n, i) => (
            <button
              key={i}
              onClick={() => (close(), navigate(n.to))}
              className="flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-3"
            >
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-3">
                {n.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-ink">{n.title}</span>
                <span className="block truncate text-xs text-muted">{n.text}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </Menu>
  )
}
