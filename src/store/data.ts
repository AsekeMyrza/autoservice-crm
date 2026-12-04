/**
 * Хранилище данных CRM (Zustand + localStorage).
 * Сейчас работает поверх демо-данных; при подключении backend
 * действия этого стора станут вызовами API, а сигнатуры останутся прежними.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  Appointment,
  AppointmentStatus,
  BonusKind,
  BonusTx,
  Campaign,
  Client,
  ClientNote,
  ClientTask,
  Message,
  MessageChannel,
  Employee,
  Inspection,
  LineStatus,
  PartLine,
  PayAdjustment,
  PurchaseOrder,
  PurchaseStatus,
  ReminderChannel,
  Service,
  Settings,
  ShiftType,
  StockItem,
  StockMove,
  StockMoveKind,
  Vehicle,
  WorkLine,
  WorkOrder,
  WorkOrderStatus,
} from '../types'
import { buildDemoData, shiftDemoData, type DemoData } from '../data/mock'
import { diffDays, fmtDate, fmtDuration, fmtMoney, orderTotals, todayISO, uid } from '../lib/utils'
import { APPT_SOURCE, APPT_STATUS, WO_STATUS } from '../lib/meta'
import { accrualFor, spend12m, tierFor } from '../lib/clients'

type New<T> = Omit<T, 'id' | 'createdAt'>
export type ScheduleChange = Partial<Pick<Appointment, 'date' | 'start' | 'bayId' | 'employeeId' | 'durationMin'>>

interface Actions {
  addClient: (c: New<Client>) => Client
  updateClient: (id: string, patch: Partial<Client>) => void
  deleteClient: (id: string) => void

  addVehicle: (v: New<Vehicle>) => Vehicle
  updateVehicle: (id: string, patch: Partial<Vehicle>) => void

  addAppointment: (a: New<Appointment>) => Appointment
  updateAppointment: (id: string, patch: Partial<Appointment>, note?: string) => void
  rescheduleAppointment: (id: string, change: ScheduleChange) => void
  setAppointmentStatus: (id: string, status: AppointmentStatus, reason?: string) => void
  sendReminder: (id: string, channel: ReminderChannel) => void

  addWorkOrder: (w: Omit<WorkOrder, 'id' | 'number' | 'createdAt' | 'history'>) => WorkOrder
  updateWorkOrder: (id: string, patch: Partial<WorkOrder>, note?: string) => void
  setWorkOrderStatus: (id: string, status: WorkOrderStatus) => void
  addWorkLine: (id: string, line: Omit<WorkLine, 'id'>) => void
  addPartLine: (id: string, line: Omit<PartLine, 'id'>) => void
  removeLine: (id: string, kind: 'works' | 'parts', lineId: string) => void
  registerPayment: (id: string, amount: number, total: number, method?: string) => void

  addNote: (clientId: string, text: string) => void
  addTask: (t: { clientId: string; title: string; due: string; assigneeId?: string }) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  adjustBonus: (clientId: string, amount: number, kind: BonusKind, note?: string, workOrderId?: string) => void
  redeemBonus: (orderId: string, amount: number, total: number) => void
  sendMessages: (items: { clientId: string; text: string }[], channel: MessageChannel, campaignId?: string) => number
  createCampaign: (c: Omit<Campaign, 'id' | 'sentAt' | 'recipients'>, items: { clientId: string; text: string }[]) => Campaign

  setLineStatus: (orderId: string, kind: 'works' | 'parts', lineId: string, status?: LineStatus) => void
  sendEstimate: (orderId: string, channel: MessageChannel) => void
  updateInspection: (orderId: string, patch: Partial<Inspection>) => void

  addStockItem: (i: Omit<StockItem, 'id'>) => StockItem
  updateStockItem: (id: string, patch: Partial<StockItem>) => void
  adjustStock: (itemId: string, qty: number, kind: StockMoveKind, note?: string, refs?: { workOrderId?: string; purchaseOrderId?: string }) => void
  createPurchaseOrder: (po: Omit<PurchaseOrder, 'id' | 'number' | 'createdAt'>) => PurchaseOrder
  setPurchaseStatus: (id: string, status: PurchaseStatus) => void

  setShifts: (employeeId: string, patch: Record<string, ShiftType>) => void
  addPayAdjustment: (a: Omit<PayAdjustment, 'id' | 'at'>) => void
  removePayAdjustment: (id: string) => void
  markPayrollPaid: (month: string, employeeIds: string[]) => void

  addService: (s: Omit<Service, 'id'>) => Service
  updateService: (id: string, patch: Partial<Service>) => void

  addEmployee: (e: Omit<Employee, 'id'>) => Employee
  updateEmployee: (id: string, patch: Partial<Employee>) => void

  updateSettings: (patch: Partial<Settings>) => void
  resetDemo: () => void
}

export type DataState = DemoData & { dirty: boolean } & Actions

const STORAGE_KEY = 'autoservice-crm:v6'
export const CURRENT_USER = 'Динара Сейтказы'
const nowIso = () => new Date().toISOString()

export const useData = create<DataState>()(
  persist(
    (set, get) => ({
      ...buildDemoData(),
      dirty: false,

      addClient: (c) => {
        const client: Client = { ...c, id: uid('c'), createdAt: todayISO() }
        set((s) => ({ clients: [client, ...s.clients], dirty: true }))
        return client
      },
      updateClient: (id, patch) =>
        set((s) => ({ clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)), dirty: true })),
      deleteClient: (id) =>
        set((s) => ({
          clients: s.clients.filter((c) => c.id !== id),
          vehicles: s.vehicles.filter((v) => v.clientId !== id),
          notes: s.notes.filter((x) => x.clientId !== id),
          tasks: s.tasks.filter((x) => x.clientId !== id),
          messages: s.messages.filter((x) => x.clientId !== id),
          bonusTxs: s.bonusTxs.filter((x) => x.clientId !== id),
          dirty: true,
        })),

      addVehicle: (v) => {
        const vehicle: Vehicle = { ...v, id: uid('v'), createdAt: todayISO() }
        set((s) => ({ vehicles: [vehicle, ...s.vehicles], dirty: true }))
        return vehicle
      },
      updateVehicle: (id, patch) =>
        set((s) => ({ vehicles: s.vehicles.map((v) => (v.id === id ? { ...v, ...patch } : v)), dirty: true })),

      // ─────────── Записи ───────────
      addAppointment: (a) => {
        const at = nowIso()
        const appt: Appointment = {
          ...a,
          id: uid('a'),
          createdAt: at,
          confirmedAt: a.status === 'confirmed' ? at : a.confirmedAt,
          history: [...(a.history ?? []), { at, text: `Запись создана · ${APPT_SOURCE[a.source]}` }],
        }
        set((s) => ({ appointments: [...s.appointments, appt], dirty: true }))
        return appt
      },
      updateAppointment: (id, patch, note) =>
        set((s) => ({
          appointments: s.appointments.map((a) =>
            a.id === id
              ? { ...a, ...patch, history: note ? [...(a.history ?? []), { at: nowIso(), text: note }] : a.history }
              : a,
          ),
          dirty: true,
        })),
      rescheduleAppointment: (id, change) => {
        const { appointments, settings, employees } = get()
        const a = appointments.find((x) => x.id === id)
        if (!a) return
        const next = { ...a, ...change }
        const parts: string[] = []
        if (next.date !== a.date || next.start !== a.start)
          parts.push(`Перенесено: ${fmtDate(a.date)} ${a.start} → ${fmtDate(next.date)} ${next.start}`)
        if (next.bayId !== a.bayId) {
          const name = (bid: string) => settings.bays.find((b) => b.id === bid)?.name ?? '—'
          parts.push(`Пост: ${name(a.bayId)} → ${name(next.bayId)}`)
        }
        if (next.employeeId !== a.employeeId) {
          const name = (eid?: string) => employees.find((e) => e.id === eid)?.name ?? 'не назначен'
          parts.push(`Исполнитель: ${name(a.employeeId)} → ${name(next.employeeId)}`)
        }
        if (next.durationMin !== a.durationMin)
          parts.push(`Длительность: ${fmtDuration(a.durationMin)} → ${fmtDuration(next.durationMin)}`)
        if (!parts.length) return
        get().updateAppointment(id, change, parts.join('; '))
      },
      setAppointmentStatus: (id, status, reason) => {
        const a = get().appointments.find((x) => x.id === id)
        if (!a || a.status === status) return
        const patch: Partial<Appointment> = { status }
        if (status === 'confirmed') patch.confirmedAt = nowIso()
        if (status === 'cancelled' || status === 'no_show') patch.cancelReason = reason
        get().updateAppointment(
          id,
          patch,
          `Статус: ${APPT_STATUS[a.status].label} → ${APPT_STATUS[status].label}${reason ? ` · ${reason}` : ''}`,
        )
      },
      sendReminder: (id, channel) =>
        get().updateAppointment(
          id,
          { reminderSentAt: nowIso(), reminderChannel: channel },
          `Напоминание отправлено (${channel === 'whatsapp' ? 'WhatsApp' : 'SMS'})`,
        ),

      // ─────────── Заказ-наряды ───────────
      addWorkOrder: (w) => {
        const { workOrders, settings } = get()
        const max = workOrders.reduce((m, o) => Math.max(m, Number(o.number.replace(/\D/g, '')) || 0), 1000)
        const order: WorkOrder = {
          ...w,
          id: uid('wo'),
          number: `${settings.orderPrefix}-${String(max + 1).padStart(6, '0')}`,
          createdAt: nowIso(),
          history: [{ at: nowIso(), text: 'Заказ-наряд создан' }],
        }
        set((s) => ({
          workOrders: [...s.workOrders, order],
          appointments: w.appointmentId
            ? s.appointments.map((a) =>
                a.id === w.appointmentId
                  ? {
                      ...a,
                      workOrderId: order.id,
                      status: 'in_progress',
                      history: [...(a.history ?? []), { at: nowIso(), text: `Создан заказ-наряд ${order.number}, начаты работы` }],
                    }
                  : a,
              )
            : s.appointments,
          dirty: true,
        }))
        return order
      },
      updateWorkOrder: (id, patch, note) =>
        set((s) => ({
          workOrders: s.workOrders.map((o) =>
            o.id === id
              ? { ...o, ...patch, history: note ? [...o.history, { at: nowIso(), text: note }] : o.history }
              : o,
          ),
          dirty: true,
        })),
      setWorkOrderStatus: (id, status) => {
        const o = get().workOrders.find((x) => x.id === id)
        if (!o || o.status === status) return
        get().updateWorkOrder(
          id,
          { status, closedAt: status === 'closed' ? nowIso() : undefined },
          `Статус изменён: ${WO_STATUS[o.status].label} → ${WO_STATUS[status].label}`,
        )
        if (status === 'closed' && o.appointmentId) get().setAppointmentStatus(o.appointmentId, 'done')
        // Склад: при закрытии списываем запчасти, взятые со склада
        if (status === 'closed' && !o.writtenOff) {
          const fromStock = o.parts.filter((x) => x.stockItemId && x.status !== 'declined')
          fromStock.forEach((x) => get().adjustStock(x.stockItemId!, -x.qty, 'writeoff', `Списание по ${o.number}`, { workOrderId: id }))
          get().updateWorkOrder(id, { writtenOff: true }, fromStock.length ? `Списано со склада: ${fromStock.length} поз.` : undefined)
        }
        // Программа лояльности: начисляем бонусы физлицу при закрытии заказ-наряда
        const { settings, clients, workOrders, bonusTxs } = get()
        const client = clients.find((c) => c.id === o.clientId)
        const already = bonusTxs.some((t) => t.workOrderId === id && t.kind === 'accrual')
        if (status === 'closed' && settings.loyalty.enabled && client?.type === 'individual' && !already) {
          const { tier } = tierFor(spend12m(workOrders.filter((x) => x.id !== id), client.id), settings.loyalty.tiers)
          const amount = accrualFor(o, tier.accrual)
          if (amount > 0) {
            get().adjustBonus(client.id, amount, 'accrual', `За ${o.number} · ${tier.name} ${tier.accrual}%`, id)
            get().updateWorkOrder(id, {}, `Начислено бонусов: ${new Intl.NumberFormat('ru-RU').format(amount)} (${tier.name}, ${tier.accrual}%)`)
          }
        }
      },
      addWorkLine: (id, line) => {
        const o = get().workOrders.find((x) => x.id === id)
        if (!o) return
        get().updateWorkOrder(id, { works: [...o.works, { ...line, id: uid('wl') }] }, `Добавлена работа: ${line.name}`)
      },
      addPartLine: (id, line) => {
        const o = get().workOrders.find((x) => x.id === id)
        if (!o) return
        get().updateWorkOrder(id, { parts: [...o.parts, { ...line, id: uid('pl') }] }, `Добавлена запчасть: ${line.name}`)
      },
      removeLine: (id, kind, lineId) => {
        const o = get().workOrders.find((x) => x.id === id)
        if (!o) return
        if (kind === 'works') get().updateWorkOrder(id, { works: o.works.filter((l) => l.id !== lineId) })
        else get().updateWorkOrder(id, { parts: o.parts.filter((l) => l.id !== lineId) })
      },
      registerPayment: (id, amount, total, method) => {
        const o = get().workOrders.find((x) => x.id === id)
        if (!o) return
        const paid = Math.min(total, o.paid + amount)
        get().updateWorkOrder(
          id,
          { paid, payment: paid >= total ? 'paid' : paid > 0 ? 'partial' : 'unpaid' },
          `Принята оплата${method ? ` (${method})` : ''}: ${new Intl.NumberFormat('ru-RU').format(amount)} ₸`,
        )
      },

      // ─────────── Клиенты: заметки, задачи, бонусы, сообщения ───────────
      addNote: (clientId, text) =>
        set((s) => ({ notes: [...s.notes, { id: uid('n'), clientId, at: nowIso(), author: CURRENT_USER, text } satisfies ClientNote], dirty: true })),
      addTask: (t) =>
        set((s) => ({ tasks: [...s.tasks, { ...t, id: uid('t'), done: false, createdAt: nowIso() } satisfies ClientTask], dirty: true })),
      toggleTask: (id) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)), dirty: true })),
      removeTask: (id) => set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id), dirty: true })),
      adjustBonus: (clientId, amount, kind, note, workOrderId) =>
        set((s) => ({
          bonusTxs: [...s.bonusTxs, { id: uid('bt'), clientId, at: nowIso(), amount, kind, note, workOrderId } satisfies BonusTx],
          clients: s.clients.map((c) => (c.id === clientId ? { ...c, bonus: Math.max(0, c.bonus + amount) } : c)),
          dirty: true,
        })),
      redeemBonus: (orderId, amount, total) => {
        const o = get().workOrders.find((x) => x.id === orderId)
        if (!o || amount <= 0) return
        get().adjustBonus(o.clientId, -amount, 'redeem', `Оплата ${o.number}`, orderId)
        get().registerPayment(orderId, amount, total, 'бонусами')
      },
      sendMessages: (items, channel, campaignId) => {
        const at = nowIso()
        const msgs: Message[] = items.map((it) => {
          const r = Math.random()
          return {
            id: uid('m'),
            clientId: it.clientId,
            at,
            channel,
            text: it.text,
            kind: campaignId ? 'campaign' : 'manual',
            campaignId,
            status: r < 0.05 ? 'failed' : channel === 'sms' ? 'delivered' : r < 0.45 ? 'delivered' : 'read',
          }
        })
        set((s) => ({ messages: [...s.messages, ...msgs], dirty: true }))
        return msgs.length
      },
      // ─────────── Заказ-наряд: согласование, смета, приёмка ───────────
      setLineStatus: (orderId, kind, lineId, status) => {
        const o = get().workOrders.find((x) => x.id === orderId)
        if (!o) return
        const lines: (PartLine | WorkLine)[] = o[kind]
        const line = lines.find((l) => l.id === lineId)
        if (!line) return
        const patch = { [kind]: lines.map((l) => (l.id === lineId ? { ...l, status } : l)) } as Partial<WorkOrder>
        get().updateWorkOrder(
          orderId,
          patch,
          status === 'declined' ? `Клиент отказался: ${line.name}` : status === 'approved' ? `Клиент согласовал: ${line.name}` : undefined,
        )
      },
      sendEstimate: (orderId, channel) => {
        const { workOrders, clients, vehicles } = get()
        const o = workOrders.find((x) => x.id === orderId)
        if (!o) return
        const c = clients.find((x) => x.id === o.clientId)
        const v = vehicles.find((x) => x.id === o.vehicleId)
        const lines = [...o.works, ...o.parts]
          .filter((l) => l.status !== 'declined')
          .map((l) => `• ${l.name}${l.qty > 1 ? ` × ${l.qty}` : ''} — ${fmtMoney(l.qty * l.price)}`)
        const text =
          `Здравствуйте, ${c?.name.split(' ')[0] ?? ''}! Смета по заказ-наряду ${o.number} (${v ? `${v.make} ${v.model}` : 'автомобиль'}):\n` +
          `${lines.join('\n')}\nИтого: ${fmtMoney(orderTotals(o).total)}. ` +
          'Ответьте «Да», чтобы согласовать, или напишите, какие позиции не делать.'
        get().sendMessages([{ clientId: o.clientId, text }], channel)
        get().updateWorkOrder(orderId, { estimateSentAt: nowIso() }, `Смета отправлена клиенту (${channel === 'sms' ? 'SMS' : channel === 'email' ? 'Email' : 'WhatsApp'})`)
      },
      updateInspection: (orderId, patch) => {
        const o = get().workOrders.find((x) => x.id === orderId)
        if (!o) return
        const base = o.inspection ?? { fuel: 2, damages: [], items: [] }
        get().updateWorkOrder(orderId, { inspection: { ...base, ...patch } }, patch.signedAt ? 'Клиент подписал акт приёмки' : undefined)
      },

      // ─────────── Склад и закупки ───────────
      addStockItem: (i) => {
        const item: StockItem = { ...i, id: uid('st') }
        set((s) => ({ stock: [...s.stock, item], dirty: true }))
        return item
      },
      updateStockItem: (id, patch) => set((s) => ({ stock: s.stock.map((x) => (x.id === id ? { ...x, ...patch } : x)), dirty: true })),
      adjustStock: (itemId, qty, kind, note, refs) =>
        set((s) => ({
          stock: s.stock.map((x) => (x.id === itemId ? { ...x, qty: Math.max(0, x.qty + qty) } : x)),
          stockMoves: [...s.stockMoves, { id: uid('sm'), at: nowIso(), stockItemId: itemId, qty, kind, note, ...refs } satisfies StockMove],
          dirty: true,
        })),
      createPurchaseOrder: (po) => {
        const n = get().purchaseOrders.reduce((m, x) => Math.max(m, Number(x.number.replace(/\D/g, '')) || 0), 100)
        const order: PurchaseOrder = { ...po, id: uid('po'), number: `ЗП-${String(n + 1).padStart(4, '0')}`, createdAt: nowIso() }
        set((s) => ({ purchaseOrders: [...s.purchaseOrders, order], dirty: true }))
        if (po.workOrderId) get().updateWorkOrder(po.workOrderId, {}, `Заказаны запчасти у поставщика: ${order.number}`)
        return order
      },
      setPurchaseStatus: (id, status) => {
        const po = get().purchaseOrders.find((x) => x.id === id)
        if (!po || po.status === status) return
        set((s) => ({
          purchaseOrders: s.purchaseOrders.map((x) => (x.id === id ? { ...x, status, receivedAt: status === 'received' ? nowIso() : x.receivedAt } : x)),
          dirty: true,
        }))
        if (status === 'received') {
          po.lines.forEach((l) => get().adjustStock(l.stockItemId, l.qty, 'receipt', `Приход по ${po.number}`, { purchaseOrderId: id }))
          if (po.workOrderId) get().updateWorkOrder(po.workOrderId, {}, `Запчасти поступили на склад (${po.number})`)
        }
      },

      // ─────────── Сотрудники: график и зарплата ───────────
      setShifts: (employeeId, patch) =>
        set((s) => {
          const cur = { ...(s.schedule[employeeId] ?? {}) }
          for (const [d, t] of Object.entries(patch)) {
            if (t === 'off') delete cur[d]
            else cur[d] = t
          }
          return { schedule: { ...s.schedule, [employeeId]: cur }, dirty: true }
        }),
      addPayAdjustment: (a) => set((s) => ({ payAdjustments: [...s.payAdjustments, { ...a, id: uid('pa'), at: nowIso() }], dirty: true })),
      removePayAdjustment: (id) => set((s) => ({ payAdjustments: s.payAdjustments.filter((x) => x.id !== id), dirty: true })),
      markPayrollPaid: (month, employeeIds) =>
        set((s) => ({
          payrollPaid: { ...s.payrollPaid, [month]: { ...(s.payrollPaid[month] ?? {}), ...Object.fromEntries(employeeIds.map((id) => [id, nowIso()])) } },
          dirty: true,
        })),

      createCampaign: (c, items) => {
        const campaign: Campaign = { ...c, id: uid('cmp'), sentAt: nowIso(), recipients: items.length }
        set((s) => ({ campaigns: [...s.campaigns, campaign], dirty: true }))
        get().sendMessages(items, c.channel, campaign.id)
        return campaign
      },

      addService: (svc) => {
        const service: Service = { ...svc, id: uid('s') }
        set((s) => ({ services: [...s.services, service], dirty: true }))
        return service
      },
      updateService: (id, patch) =>
        set((s) => ({ services: s.services.map((x) => (x.id === id ? { ...x, ...patch } : x)), dirty: true })),

      addEmployee: (e) => {
        const emp: Employee = { ...e, id: uid('e') }
        set((s) => ({ employees: [...s.employees, emp], dirty: true }))
        return emp
      },
      updateEmployee: (id, patch) =>
        set((s) => ({ employees: s.employees.map((x) => (x.id === id ? { ...x, ...patch } : x)), dirty: true })),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch }, dirty: true })),
      resetDemo: () => set({ ...buildDemoData(), dirty: false }),
    }),
    {
      name: STORAGE_KEY,
      version: 6,
      partialize: ({ clients, vehicles, employees, services, appointments, workOrders, bonusTxs, notes, tasks, messages, campaigns, stock, suppliers, purchaseOrders, stockMoves, schedule, payAdjustments, payrollPaid, settings, seedDate, dirty }) => ({
        schedule,
        payAdjustments,
        payrollPaid,
        stock,
        suppliers,
        purchaseOrders,
        stockMoves,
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
        settings,
        seedDate,
        dirty,
      }),
      // Демо-данные «живут» относительно сегодняшней даты
      merge: (persisted, current) => {
        const p = persisted as Partial<DataState> | undefined
        if (!p?.seedDate || !p.clients) return current
        const lag = diffDays(todayISO(), p.seedDate)
        if (lag <= 0) return { ...current, ...p }
        if (!p.dirty) return { ...current, ...buildDemoData(), dirty: false }
        return { ...current, ...shiftDemoData(p as DemoData, lag), settings: p.settings ?? current.settings, dirty: true }
      },
    },
  ),
)

// Синхронизация между вкладками: онлайн-запись в одной вкладке сразу появляется в календаре в другой
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) void useData.persist.rehydrate()
  })
}
