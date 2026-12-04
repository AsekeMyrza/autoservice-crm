import { NavLink } from 'react-router'
import {
  CalendarDays,
  Car,
  ClipboardList,
  LayoutDashboard,
  Settings,
  UserCog,
  Users,
  Wrench,
  X,
  PlugZap,
  Boxes,
} from 'lucide-react'
import { useMemo, type ComponentType } from 'react'
import { cn, todayISO } from '../../lib/utils'
import { useData } from '../../store/data'
import { useUI } from '../../store/ui'
import { WO_ACTIVE } from '../../lib/meta'
import { reservedMap, stockState } from '../../lib/inventory'
import { Avatar } from '../ui/primitives'

interface Item {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  badge?: number
  accent?: boolean
}

export function Sidebar() {
  const open = useUI((s) => s.sidebarOpen)
  const setOpen = useUI((s) => s.setSidebar)
  const clients = useData((s) => s.clients)
  const appointments = useData((s) => s.appointments)
  const workOrders = useData((s) => s.workOrders)
  const companyName = useData((s) => s.settings.company.name)
  const stock = useData((s) => s.stock)

  const counts = useMemo(() => {
    const today = todayISO()
    return {
      clients: clients.length,
      today: appointments.filter((a) => a.date === today && !['cancelled', 'no_show'].includes(a.status)).length,
      active: workOrders.filter((o) => WO_ACTIVE.includes(o.status)).length,
      lowStock: (() => {
        const r = reservedMap(workOrders)
        return stock.filter((x) => stockState(x, r.get(x.id)) !== 'ok').length
      })(),
    }
  }, [clients, appointments, workOrders, stock])

  const groups: { title: string; items: Item[] }[] = [
    { title: 'Обзор', items: [{ to: '/', label: 'Дашборд', icon: LayoutDashboard }] },
    {
      title: 'Работа с клиентами',
      items: [
        { to: '/clients', label: 'Клиенты', icon: Users, badge: counts.clients },
        { to: '/vehicles', label: 'Автомобили', icon: Car },
        { to: '/appointments', label: 'Записи', icon: CalendarDays, badge: counts.today },
        { to: '/work-orders', label: 'Заказ-наряды', icon: ClipboardList, badge: counts.active, accent: true },
        { to: '/inventory', label: 'Склад', icon: Boxes, badge: counts.lowStock },
      ],
    },
    {
      title: 'Справочники',
      items: [
        { to: '/services', label: 'Услуги', icon: Wrench },
        { to: '/employees', label: 'Сотрудники', icon: UserCog },
      ],
    },
  ]

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 animate-fade bg-graphite/60 lg:hidden" onClick={() => setOpen(false)} />
      )}
      <aside
        className={cn(
          'no-print fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col bg-graphite text-white transition-transform duration-300 lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Logo */}
        <div className="flex h-16 items-center gap-3 px-5">
          <div className="relative flex size-9 items-center justify-center rounded-[10px] bg-accent shadow-[0_6px_20px_-6px_rgba(255,90,31,.8)]">
            <svg viewBox="0 0 24 24" className="size-5" fill="none">
              <path d="M4.5 18 10.6 5h2.8L19.5 18h-3.1l-1.3-3H8.9l-1.3 3H4.5Zm5.5-5.6h4L12 7.8l-2 4.6Z" fill="white" />
            </svg>
          </div>
          <div className="min-w-0 flex-1 leading-none">
            <div className="truncate font-display text-[15px] font-semibold tracking-tight">AutoService</div>
            <div className="mt-1 font-mono text-[9.5px] tracking-[0.28em] text-white/45 uppercase">Ecosystem</div>
          </div>
          <button className="rounded-md p-1 text-white/50 hover:text-white lg:hidden" onClick={() => setOpen(false)}>
            <X className="size-5" />
          </button>
        </div>

        <div className="mx-5 mb-2 flex items-center gap-2 rounded-lg border border-graphite-line bg-graphite-2 px-3 py-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
          </span>
          <span className="truncate text-xs text-white/70">{companyName}</span>
          <span className="ml-auto font-mono text-[10px] text-white/35">Алматы</span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pt-3 pb-4">
          {groups.map((g) => (
            <div key={g.title} className="mb-5">
              <div className="mb-1.5 px-3 font-mono text-[10px] tracking-[0.18em] text-white/30 uppercase">
                {g.title}
              </div>
              <ul className="space-y-0.5">
                {g.items.map((it) => (
                  <li key={it.to}>
                    <NavLink
                      to={it.to}
                      end={it.to === '/'}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex h-9.5 items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium transition-colors',
                          isActive
                            ? 'bg-white/[.07] text-white'
                            : 'text-white/60 hover:bg-white/[.04] hover:text-white',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute top-2 bottom-2 -left-3 w-[3px] rounded-r-full bg-accent" />
                          )}
                          <it.icon
                            className={cn(
                              'size-[18px] shrink-0 transition-colors',
                              isActive ? 'text-accent' : 'text-white/40 group-hover:text-white/70',
                            )}
                          />
                          <span className="flex-1">{it.label}</span>
                          {!!it.badge && (
                            <span
                              className={cn(
                                'num rounded-md px-1.5 py-0.5 font-mono text-[10.5px] leading-none',
                                it.accent ? 'bg-accent text-white' : 'bg-white/[.08] text-white/60',
                              )}
                            >
                              {it.badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t border-graphite-line p-3">
          <NavLink
            to="/settings"
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex h-9.5 items-center gap-3 rounded-lg px-3 text-[13.5px] font-medium transition-colors',
                isActive ? 'bg-white/[.07] text-white' : 'text-white/60 hover:bg-white/[.04] hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Settings className={cn('size-[18px]', isActive ? 'text-accent' : 'text-white/40')} />
                Настройки
              </>
            )}
          </NavLink>
          <NavLink
            to="/settings?tab=integrations"
            onClick={() => setOpen(false)}
            className="block rounded-xl border border-dashed border-white/12 p-3 transition-colors hover:border-accent/50 hover:bg-white/[.03]"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-white/80">
              <PlugZap className="size-3.5 text-accent" />
              Интеграция BMW Town
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-white/40">Следующий этап: обмен клиентами и записями</p>
          </NavLink>
          <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
            <Avatar name="Динара Сейтказы" size={32} />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[13px] font-medium">Динара Сейтказы</div>
              <div className="text-[11.5px] text-white/40">Администратор</div>
            </div>
          </div>
        </div>
      </aside>
    </>
  )
}
