import { create } from 'zustand'
import { uid } from '../lib/utils'

export type ModalState =
  | { type: 'client'; id?: string }
  | { type: 'vehicle'; id?: string; clientId?: string }
  | {
      type: 'appointment'
      id?: string
      date?: string
      start?: string
      bayId?: string
      clientId?: string
      vehicleId?: string
      durationMin?: number
      employeeId?: string
      serviceIds?: string[]
    }
  | { type: 'appointmentView'; id: string }
  | { type: 'workOrder'; clientId?: string; vehicleId?: string; appointmentId?: string }
  | { type: 'campaign'; segment?: string; clientIds?: string[]; templateId?: string }
  | { type: 'campaignView'; id: string }
  | { type: 'message'; clientId: string; templateId?: string }
  | { type: 'bonus'; clientId: string }
  | { type: 'stockItem'; id?: string }
  | { type: 'stockAdjust'; id: string; mode: 'in' | 'out' }
  | { type: 'purchase'; workOrderId?: string; itemIds?: string[] }
  | { type: 'payAdjust'; employeeId: string; month?: string; kind?: 'bonus' | 'penalty' | 'advance' }
  | { type: 'service'; id?: string }
  | { type: 'employee'; id?: string }

export interface Toast {
  id: string
  title: string
  description?: string
  tone: 'success' | 'info' | 'error'
}

interface UIState {
  modal: ModalState | null
  openModal: (m: ModalState) => void
  closeModal: () => void
  paletteOpen: boolean
  setPalette: (v: boolean) => void
  sidebarOpen: boolean
  setSidebar: (v: boolean) => void
  toasts: Toast[]
  toast: (title: string, description?: string, tone?: Toast['tone']) => void
  dismissToast: (id: string) => void
}

export const useUI = create<UIState>((set, get) => ({
  modal: null,
  openModal: (modal) => set({ modal, paletteOpen: false }),
  closeModal: () => set({ modal: null }),
  paletteOpen: false,
  setPalette: (paletteOpen) => set({ paletteOpen }),
  sidebarOpen: false,
  setSidebar: (sidebarOpen) => set({ sidebarOpen }),
  toasts: [],
  toast: (title, description, tone = 'success') => {
    const id = uid('t')
    set((s) => ({ toasts: [...s.toasts, { id, title, description, tone }] }))
    setTimeout(() => get().dismissToast(id), 3800)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

// ─────────── Тема ───────────
export const getTheme = (): 'light' | 'dark' =>
  document.documentElement.classList.contains('dark') ? 'dark' : 'light'
export const setTheme = (t: 'light' | 'dark') => {
  document.documentElement.classList.toggle('dark', t === 'dark')
  try {
    localStorage.setItem('as-theme', t)
  } catch {
    /* noop */
  }
}
