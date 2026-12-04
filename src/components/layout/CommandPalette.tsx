import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import {
  CalendarDays,
  Car,
  Boxes,
  ClipboardList,
  CornerDownLeft,
  LayoutDashboard,
  Search,
  Settings,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react'
import { useUI } from '../../store/ui'
import { useData } from '../../store/data'
import { useLookups, vehicleTitle, clientTitle } from '../../store/selectors'
import { cn, matches } from '../../lib/utils'
import { WO_STATUS } from '../../lib/meta'
import { Avatar, Badge, Plate } from '../ui/primitives'

interface Result {
  id: string
  group: string
  title: ReactNode
  subtitle?: ReactNode
  icon: ReactNode
  to: string
}

const PAGES = [
  { to: '/', label: 'Дашборд', icon: LayoutDashboard },
  { to: '/clients', label: 'Клиенты', icon: Users },
  { to: '/vehicles', label: 'Автомобили', icon: Car },
  { to: '/appointments', label: 'Записи', icon: CalendarDays },
  { to: '/work-orders', label: 'Заказ-наряды', icon: ClipboardList },
  { to: '/inventory', label: 'Склад', icon: Boxes },
  { to: '/services', label: 'Услуги', icon: Wrench },
  { to: '/employees', label: 'Сотрудники', icon: UserCog },
  { to: '/settings', label: 'Настройки', icon: Settings },
]

export function CommandPalette() {
  const open = useUI((s) => s.paletteOpen)
  const setOpen = useUI((s) => s.setPalette)
  const navigate = useNavigate()
  const clients = useData((s) => s.clients)
  const vehicles = useData((s) => s.vehicles)
  const workOrders = useData((s) => s.workOrders)
  const employees = useData((s) => s.employees)
  const L = useLookups()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) {
      setQ('')
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 10)
    }
  }, [open])

  const results = useMemo<Result[]>(() => {
    const out: Result[] = []
    const query = q.trim()
    PAGES.filter((p) => !query || matches(query, p.label)).forEach((p) =>
      out.push({
        id: `p${p.to}`,
        group: 'Разделы',
        title: p.label,
        icon: <p.icon className="size-4" />,
        to: p.to,
      }),
    )
    if (!query) return out
    clients
      .filter((c) => matches(query, c.name, c.company, c.phone, c.email))
      .slice(0, 5)
      .forEach((c) =>
        out.push({
          id: c.id,
          group: 'Клиенты',
          title: clientTitle(c),
          subtitle: c.type === 'company' ? `${c.name} · ${c.phone}` : c.phone,
          icon: <Avatar name={clientTitle(c)} size={24} />,
          to: `/clients/${c.id}`,
        }),
      )
    vehicles
      .filter((v) => matches(query, v.make, v.model, `${v.make} ${v.model}`, v.plate, v.vin))
      .slice(0, 5)
      .forEach((v) =>
        out.push({
          id: v.id,
          group: 'Автомобили',
          title: (
            <span className="flex items-center gap-2">
              {vehicleTitle(v)} <Plate value={v.plate} size="sm" />
            </span>
          ),
          subtitle: `${clientTitle(L.client.get(v.clientId))} · VIN ${v.vin}`,
          icon: <Car className="size-4" />,
          to: `/vehicles/${v.id}`,
        }),
      )
    employees
      .filter((e) => matches(query, e.name, e.phone))
      .slice(0, 3)
      .forEach((e) =>
        out.push({ id: e.id, group: 'Сотрудники', title: e.name, subtitle: e.phone, icon: <Avatar name={e.name} size={24} />, to: `/employees/${e.id}` }),
      )
    workOrders
      .filter((o) => matches(query, o.number, o.number.replace(/\D/g, '')))
      .slice(-5)
      .reverse()
      .forEach((o) =>
        out.push({
          id: o.id,
          group: 'Заказ-наряды',
          title: (
            <span className="flex items-center gap-2">
              <span className="font-mono">{o.number}</span>
              <Badge tone={WO_STATUS[o.status].tone}>{WO_STATUS[o.status].label}</Badge>
            </span>
          ),
          subtitle: `${clientTitle(L.client.get(o.clientId))} · ${vehicleTitle(L.vehicle.get(o.vehicleId))}`,
          icon: <ClipboardList className="size-4" />,
          to: `/work-orders/${o.id}`,
        }),
      )
    return out
  }, [q, clients, vehicles, workOrders, employees, L])

  useEffect(() => {
    setActive(0)
  }, [q])
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  if (!open) return null

  const go = (r?: Result) => {
    if (!r) return
    setOpen(false)
    navigate(r.to)
  }

  let lastGroup = ''
  return createPortal(
    <div className="fixed inset-0 z-[55] flex items-start justify-center p-4 pt-[12vh]">
      <div className="absolute inset-0 animate-fade bg-graphite/55 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-xl animate-pop overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_60px_-12px_rgba(0,0,0,.4)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4.5 text-muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') (e.preventDefault(), setActive((a) => Math.min(a + 1, results.length - 1)))
              if (e.key === 'ArrowUp') (e.preventDefault(), setActive((a) => Math.max(a - 1, 0)))
              if (e.key === 'Enter') go(results[active])
              if (e.key === 'Escape') setOpen(false)
            }}
            placeholder="Имя, телефон, госномер, VIN или № заказ-наряда"
            className="h-14 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 && <p className="px-3 py-10 text-center text-sm text-muted">Ничего не найдено</p>}
          {results.map((r, i) => {
            const header = r.group !== lastGroup ? r.group : null
            lastGroup = r.group
            return (
              <div key={r.id}>
                {header && (
                  <div className="px-3 pt-2.5 pb-1 font-mono text-[10px] tracking-[0.16em] text-muted uppercase">
                    {header}
                  </div>
                )}
                <button
                  data-idx={i}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(r)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left',
                    i === active ? 'bg-surface-3' : '',
                  )}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted">{r.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{r.title}</span>
                    {r.subtitle && <span className="block truncate text-xs text-muted">{r.subtitle}</span>}
                  </span>
                  {i === active && <CornerDownLeft className="size-3.5 text-muted" />}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
