import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Search, X } from 'lucide-react'
import { cn, initials } from '../../lib/utils'
import type { Tone } from '../../lib/meta'

// ─────────── Button ───────────
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark'
type Size = 'xs' | 'sm' | 'md'

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-accent text-white hover:bg-accent-hover shadow-[0_1px_0_rgba(255,255,255,.25)_inset,0_1px_2px_rgba(194,65,12,.35)]',
  secondary: 'bg-surface text-ink border border-line hover:border-line-strong hover:bg-surface-2 shadow-xs',
  ghost: 'text-ink-2 hover:bg-surface-3 hover:text-ink',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  dark: 'bg-ink text-canvas hover:opacity-90',
}
const SIZES: Record<Size, string> = {
  xs: 'h-7 px-2 text-xs gap-1 rounded-md',
  sm: 'h-8 px-2.5 text-[13px] gap-1.5 rounded-lg',
  md: 'h-9.5 px-3.5 text-sm gap-2 rounded-lg',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  icon?: ReactNode
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', icon, className, children, type = 'button', ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[background,border,color,box-shadow,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  ),
)
Button.displayName = 'Button'

export const IconButton = ({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cn(
      'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent',
      className,
    )}
    {...rest}
  >
    {children}
  </button>
)

// ─────────── Badge ───────────
const TONES: Record<Tone, string> = {
  gray: 'bg-surface-3 text-ink-2 ring-line-strong/70',
  blue: 'bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-300',
  green: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-300',
  amber: 'bg-amber-500/12 text-amber-700 ring-amber-500/30 dark:text-amber-300',
  red: 'bg-rose-500/10 text-rose-700 ring-rose-500/25 dark:text-rose-300',
  violet: 'bg-violet-500/10 text-violet-700 ring-violet-500/25 dark:text-violet-300',
  orange: 'bg-accent/10 text-accent-ink ring-accent/30',
  cyan: 'bg-cyan-500/10 text-cyan-700 ring-cyan-500/25 dark:text-cyan-300',
  ink: 'bg-ink/90 text-canvas ring-ink/90',
}
export const DOT: Record<Tone, string> = {
  gray: 'bg-muted',
  blue: 'bg-sky-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  violet: 'bg-violet-500',
  orange: 'bg-accent',
  cyan: 'bg-cyan-500',
  ink: 'bg-ink',
}
/** Левая полоса карточек в календаре/канбане */
export const EDGE: Record<Tone, string> = {
  gray: 'border-l-muted',
  blue: 'border-l-sky-500',
  green: 'border-l-emerald-500',
  amber: 'border-l-amber-500',
  red: 'border-l-rose-500',
  violet: 'border-l-violet-500',
  orange: 'border-l-accent',
  cyan: 'border-l-cyan-500',
  ink: 'border-l-ink',
}

export const Badge = ({
  tone = 'gray',
  dot,
  children,
  className,
}: {
  tone?: Tone
  dot?: boolean
  children: ReactNode
  className?: string
}) => (
  <span
    className={cn(
      'inline-flex h-5.5 items-center gap-1.5 rounded-md px-1.5 text-[11.5px] font-medium whitespace-nowrap ring-1 ring-inset',
      TONES[tone],
      className,
    )}
  >
    {dot && <span className={cn('size-1.5 rounded-full', DOT[tone])} />}
    {children}
  </span>
)

// ─────────── Card ───────────
export const Card = ({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
  style,
}: {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  style?: React.CSSProperties
}) => (
  <section
    style={style}
    className={cn('rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(20,22,26,.04)]', className)}
  >
    {(title || actions) && (
      <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          {title && <h3 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h3>}
          {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </header>
    )}
    <div className={cn(!title && !actions && 'pt-0', bodyClassName)}>{children}</div>
  </section>
)

// ─────────── Form controls ───────────
const control =
  'w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted/80 transition-[border,box-shadow] outline-none hover:border-line-strong focus:border-accent focus:ring-3 focus:ring-accent/15 disabled:opacity-60'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => <input ref={ref} className={cn(control, 'h-9.5', className)} {...rest} />,
)
Input.displayName = 'Input'

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...rest }, ref) => (
    <select
      ref={ref}
      className={cn(
        control,
        'h-9.5 appearance-none bg-[length:14px] bg-[right_10px_center] bg-no-repeat pr-8',
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2385878e' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  ),
)
Select.displayName = 'Select'

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...rest }, ref) => <textarea ref={ref} className={cn(control, 'min-h-20 py-2', className)} {...rest} />,
)
Textarea.displayName = 'Textarea'

export const Field = ({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string
  hint?: string
  error?: string
  required?: boolean
  children: ReactNode
  className?: string
}) => (
  <label className={cn('block', className)}>
    <span className="mb-1.5 flex items-center gap-1 text-[13px] font-medium text-ink-2">
      {label}
      {required && <span className="text-accent">*</span>}
    </span>
    {children}
    {error ? (
      <span className="mt-1 block text-xs text-rose-600">{error}</span>
    ) : hint ? (
      <span className="mt-1 block text-xs text-muted">{hint}</span>
    ) : null}
  </label>
)

export const Toggle = ({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: string
  description?: string
}) => (
  <label className="flex cursor-pointer items-start justify-between gap-4">
    {(label || description) && (
      <span className="min-w-0">
        {label && <span className="block text-sm font-medium text-ink">{label}</span>}
        {description && <span className="mt-0.5 block text-[13px] text-muted">{description}</span>}
      </span>
    )}
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative mt-0.5 inline-flex h-5.5 w-9.5 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-accent' : 'bg-line-strong',
      )}
    >
      <span
        className={cn(
          'inline-block size-4.5 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  </label>
)

export const SearchInput = ({
  value,
  onChange,
  placeholder = 'Поиск…',
  className,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
}) => (
  <div className={cn('relative', className)}>
    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn(control, 'h-9.5 pr-8 pl-9')}
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
        aria-label="Очистить"
      >
        <X className="size-3.5" />
      </button>
    )}
  </div>
)

// ─────────── Segmented ───────────
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; count?: number }[]
  size?: 'sm' | 'md'
}) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-all',
            size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
            value === o.value ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span
              className={cn(
                'num rounded px-1 text-[10.5px]',
                value === o.value ? 'bg-accent/12 text-accent-ink' : 'bg-surface-3 text-muted',
              )}
            >
              {o.count}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

// ─────────── Avatar ───────────
const AV = [
  'bg-[#e9e2d6] text-[#5d4a2c]',
  'bg-[#dfe7f1] text-[#2a4f7c]',
  'bg-[#e2ece4] text-[#2d5a3a]',
  'bg-[#f1e1db] text-[#8a3b1f]',
  'bg-[#e7e1ef] text-[#4f3a77]',
  'bg-[#dfeceb] text-[#235955]',
]
export const Avatar = ({ name, size = 32, className }: { name: string; size?: number; className?: string }) => {
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0)
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight dark:brightness-[.85] dark:saturate-150',
        AV[h % AV.length],
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

// ─────────── Госномер РК ───────────
export const Plate = ({ value, size = 'md' }: { value: string; size?: 'sm' | 'md' | 'lg' }) => {
  if (!value.trim() || /без номера/i.test(value))
    return <span className="inline-flex shrink-0 items-center rounded-[4px] border border-dashed border-line-strong px-1.5 py-0.5 text-[11px] whitespace-nowrap text-muted">без номера</span>
  const parts = value.trim().split(/\s+/)
  const region = parts.length > 1 ? parts.pop() : undefined
  const main = parts.join(' ')
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-stretch overflow-hidden rounded-[4px] border border-neutral-800 bg-white font-mono font-semibold whitespace-nowrap text-neutral-900 uppercase leading-none',
        size === 'sm' && 'text-[10.5px]',
        size === 'md' && 'text-xs',
        size === 'lg' && 'text-[17px]',
      )}
    >
      <span
        className={cn(
          'flex flex-col items-center justify-center bg-[#00a3c4] font-sans font-bold text-white',
          size === 'lg' ? 'px-1.5 text-[9px]' : 'px-[3px] text-[6.5px]',
        )}
      >
        <span className={cn('rounded-full bg-[#ffd400]', size === 'lg' ? 'mb-0.5 size-2' : 'mb-px size-1')} />
        KZ
      </span>
      <span className={cn('tracking-wider', size === 'lg' ? 'px-2.5 py-1.5' : 'px-1.5 py-[3px]')}>{main}</span>
      {region && (
        <span className={cn('border-l border-neutral-800/70', size === 'lg' ? 'px-2 py-1.5' : 'px-1 py-[3px]')}>
          {region}
        </span>
      )}
    </span>
  )
}

// ─────────── Empty state ───────────
export const EmptyState = ({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) => (
  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
    {icon && (
      <div className="hatch mb-4 flex size-12 items-center justify-center rounded-xl border border-line text-muted">
        {icon}
      </div>
    )}
    <p className="font-medium text-ink">{title}</p>
    {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)

// ─────────── Page header ───────────
export const PageHeader = ({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  eyebrow?: ReactNode
}) => (
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {eyebrow && <div className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">{eyebrow}</div>}
      <h1 className="font-display text-[22px] leading-tight font-semibold tracking-tight text-ink sm:text-[26px]">
        {title}
      </h1>
      {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
)

/** Строка «ключ — значение» для карточек деталей */
export const DL = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="divide-y divide-line">
    {items.map(([k, v]) => (
      <div key={k} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
        <dt className="shrink-0 text-muted">{k}</dt>
        <dd className="min-w-0 text-right font-medium text-ink">{v}</dd>
      </div>
    ))}
  </dl>
)

/** Ячейка-заголовок таблицы с сортировкой */
export const Th = ({
  children,
  className,
  onClick,
  active,
  dir,
}: {
  children?: ReactNode
  className?: string
  onClick?: () => void
  active?: boolean
  dir?: 'asc' | 'desc'
}) => (
  <th
    onClick={onClick}
    className={cn(
      'h-10 px-4 text-left text-[11.5px] font-medium tracking-wide whitespace-nowrap text-muted uppercase',
      onClick && 'cursor-pointer select-none hover:text-ink',
      active && 'text-ink',
      className,
    )}
  >
    {children}
    {active && <span className="ml-1 text-accent">{dir === 'asc' ? '↑' : '↓'}</span>}
  </th>
)
