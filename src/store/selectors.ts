import { useMemo } from 'react'
import { useData } from './data'
import { orderTotals } from '../lib/utils'
import { computeInsights } from '../lib/clients'
import { computePayroll } from '../lib/staff'
import type { Client, Employee, Service, Vehicle, WorkOrder } from '../types'

/** Быстрый доступ к сущностям по id */
export function useLookups() {
  const clients = useData((s) => s.clients)
  const vehicles = useData((s) => s.vehicles)
  const employees = useData((s) => s.employees)
  const services = useData((s) => s.services)
  return useMemo(
    () => ({
      client: new Map<string, Client>(clients.map((c) => [c.id, c])),
      vehicle: new Map<string, Vehicle>(vehicles.map((v) => [v.id, v])),
      employee: new Map<string, Employee>(employees.map((e) => [e.id, e])),
      service: new Map<string, Service>(services.map((s) => [s.id, s])),
      vehiclesByClient: vehicles.reduce((m, v) => {
        const arr = m.get(v.clientId) ?? []
        arr.push(v)
        m.set(v.clientId, arr)
        return m
      }, new Map<string, Vehicle[]>()),
    }),
    [clients, vehicles, employees, services],
  )
}

export interface ClientStats {
  visits: number
  ltv: number
  lastVisit?: string
  active: number
}

/** Агрегаты по клиентам и автомобилям из заказ-нарядов */
export function useOrderStats() {
  const workOrders = useData((s) => s.workOrders)
  return useMemo(() => {
    const byClient = new Map<string, ClientStats>()
    const byVehicle = new Map<string, ClientStats>()
    const totals = new Map<string, number>()
    for (const o of workOrders) {
      const t = orderTotals(o).total
      totals.set(o.id, t)
      for (const [map, key] of [
        [byClient, o.clientId],
        [byVehicle, o.vehicleId],
      ] as const) {
        const s = map.get(key) ?? { visits: 0, ltv: 0, active: 0 }
        if (o.status === 'closed') {
          s.visits++
          s.ltv += t
          const d = (o.closedAt ?? o.createdAt).slice(0, 10)
          if (!s.lastVisit || d > s.lastVisit) s.lastVisit = d
        } else if (o.status !== 'cancelled') s.active++
        map.set(key, s)
      }
    }
    return { byClient, byVehicle, totals }
  }, [workOrders])
}

export const vehicleTitle = (v?: Vehicle) => (v ? `${v.make} ${v.model}` : '—')
export const clientTitle = (c?: Client) => (c ? (c.type === 'company' && c.company ? c.company : c.name) : '—')
export const orderTotal = (o: WorkOrder) => orderTotals(o).total

/** Аналитика по каждому клиенту: сегменты, уровень лояльности, долг, частота визитов */
export function useClientInsights() {
  const clients = useData((s) => s.clients)
  const vehicles = useData((s) => s.vehicles)
  const workOrders = useData((s) => s.workOrders)
  const appointments = useData((s) => s.appointments)
  const settings = useData((s) => s.settings)
  return useMemo(
    () => computeInsights({ clients, vehicles, workOrders, appointments, settings }),
    [clients, vehicles, workOrders, appointments, settings],
  )
}

/** Расчёт зарплаты и выработки за месяц (YYYY-MM) */
export function usePayroll(month: string) {
  const employees = useData((s) => s.employees)
  const workOrders = useData((s) => s.workOrders)
  const services = useData((s) => s.services)
  const schedule = useData((s) => s.schedule)
  const adjustments = useData((s) => s.payAdjustments)
  const paid = useData((s) => s.payrollPaid)
  const settings = useData((s) => s.settings)
  return useMemo(
    () => computePayroll({ employees, workOrders, services, schedule, adjustments, paid, settings, month }),
    [employees, workOrders, services, schedule, adjustments, paid, settings, month],
  )
}
