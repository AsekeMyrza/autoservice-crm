import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useUI } from '../../store/ui'

// ─────────── Modal ───────────
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  icon,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  icon?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-start sm:p-6 sm:pt-[8vh]">
      <div className="absolute inset-0 animate-fade bg-graphite/55 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative flex max-h-[92vh] w-full animate-pop flex-col rounded-t-2xl border border-line bg-surface shadow-[0_24px_60px_-12px_rgba(0,0,0,.35)] sm:max-h-[84vh] sm:rounded-2xl',
          size === 'sm' && 'sm:max-w-md',
          size === 'md' && 'sm:max-w-xl',
          size === 'lg' && 'sm:max-w-3xl',
          size === 'xl' && 'sm:max-w-5xl',
        )}
      >
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          {icon && (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent-ink">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mt-1 -mr-1.5 rounded-lg p-1.5 text-muted hover:bg-surface-3 hover:text-ink"
            aria-label="Закрыть"
          >
            <X className="size-4.5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 rounded-b-2xl border-t border-line bg-surface-2 px-5 py-3.5">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  )
}

// ─────────── Dropdown menu ───────────
export function Menu({
  trigger,
  children,
  align = 'right',
  width = 'w-56',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  width?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open && (
        <div
          className={cn(
            'absolute top-full z-40 mt-1.5 animate-pop rounded-xl border border-line bg-surface p-1 shadow-[0_12px_32px_-8px_rgba(0,0,0,.25)]',
            align === 'right' ? 'right-0' : 'left-0',
            width,
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

export const MenuItem = ({
  icon,
  children,
  hint,
  onClick,
  danger,
}: {
  icon?: ReactNode
  children: ReactNode
  hint?: ReactNode
  onClick: () => void
  danger?: boolean
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-surface-3',
      danger ? 'text-rose-600' : 'text-ink',
    )}
  >
    {icon && <span className="text-muted [&>svg]:size-4">{icon}</span>}
    <span className="flex-1">{children}</span>
    {hint && <span className="text-xs text-muted">{hint}</span>}
  </button>
)

// ─────────── Toaster ───────────
export function Toaster() {
  const toasts = useUI((s) => s.toasts)
  const dismiss = useUI((s) => s.dismissToast)
  return createPortal(
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex animate-pop items-start gap-3 rounded-xl border border-graphite-line bg-graphite px-4 py-3 text-white shadow-[0_16px_40px_-12px_rgba(0,0,0,.5)]"
        >
          {t.tone === 'success' && <CircleCheck className="mt-0.5 size-4.5 shrink-0 text-emerald-400" />}
          {t.tone === 'info' && <Info className="mt-0.5 size-4.5 shrink-0 text-sky-400" />}
          {t.tone === 'error' && <CircleAlert className="mt-0.5 size-4.5 shrink-0 text-rose-400" />}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t.title}</p>
            {t.description && <p className="mt-0.5 text-[13px] text-white/60">{t.description}</p>}
          </div>
          <button onClick={() => dismiss(t.id)} className="text-white/40 hover:text-white" aria-label="Закрыть">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  )
}
