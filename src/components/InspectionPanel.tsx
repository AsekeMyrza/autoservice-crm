import { useState } from 'react'
import { Check, Fuel, PenLine, X } from 'lucide-react'
import { useData } from '../store/data'
import { useUI } from '../store/ui'
import { Badge, Button, Textarea } from './ui/primitives'
import { cn, fmtDateTime } from '../lib/utils'
import { CAR_ITEMS, CAR_ZONES, DAMAGE, FUEL_LABELS, zoneLabel } from '../lib/inspection'
import type { Damage, DamageType, Inspection, WorkOrder } from '../types'

/** Геометрия зон кузова (вид сверху, капотом вверх) */
const SHAPES: Record<string, { d?: string; r?: [number, number, number, number, number] }> = {
  bumper_f: { r: [64, 20, 112, 22, 11] },
  hood: { r: [64, 46, 112, 86, 12] },
  windshield: { d: 'M68 136 L172 136 L162 170 L78 170 Z' },
  roof: { r: [78, 174, 84, 106, 10] },
  rear_window: { d: 'M78 284 L162 284 L170 314 L70 314 Z' },
  trunk: { r: [64, 318, 112, 72, 12] },
  bumper_r: { r: [64, 394, 112, 24, 11] },
  fender_fl: { r: [42, 52, 20, 84, 8] },
  fender_fr: { r: [178, 52, 20, 84, 8] },
  door_fl: { r: [42, 140, 20, 86, 6] },
  door_fr: { r: [178, 140, 20, 86, 6] },
  door_rl: { r: [42, 230, 20, 82, 6] },
  door_rr: { r: [178, 230, 20, 82, 6] },
  fender_rl: { r: [42, 316, 20, 80, 8] },
  fender_rr: { r: [178, 316, 20, 80, 8] },
  wheel_fl: { r: [22, 66, 16, 54, 6] },
  wheel_fr: { r: [202, 66, 16, 54, 6] },
  wheel_rl: { r: [22, 322, 16, 54, 6] },
  wheel_rr: { r: [202, 322, 16, 54, 6] },
  mirror_l: { r: [20, 150, 20, 13, 5] },
  mirror_r: { r: [200, 150, 20, 13, 5] },
}

const center = (zone: string): [number, number] => {
  const s = SHAPES[zone]
  if (s.r) return [s.r[0] + s.r[2] / 2, s.r[1] + s.r[3] / 2]
  const nums = s.d!.match(/\d+/g)!.map(Number)
  const xs = nums.filter((_, i) => i % 2 === 0)
  const ys = nums.filter((_, i) => i % 2 === 1)
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}

export function CarDiagram({
  damages,
  selected,
  onSelect,
  readOnly,
  className,
}: {
  damages: Damage[]
  selected?: string | null
  onSelect?: (zone: string) => void
  readOnly?: boolean
  className?: string
}) {
  return (
    <svg viewBox="0 -14 240 450" className={cn('h-auto w-full max-w-[260px]', className)} role="img" aria-label="Схема кузова">
      <text x="120" y="-2" textAnchor="middle" className="fill-muted text-[9px] font-medium tracking-[0.2em] uppercase">Перед</text>
      <rect x="40" y="16" width="160" height="408" rx="52" className="fill-surface-2 stroke-line-strong" strokeWidth="1.5" />
      {CAR_ZONES.map((z) => {
        const s = SHAPES[z.id]
        const hit = damages.some((d) => d.zone === z.id)
        const cls = cn(
          'transition-colors stroke-line-strong',
          hit ? 'fill-rose-500/20' : 'fill-surface',
          selected === z.id && 'fill-accent/25 stroke-accent',
          !readOnly && 'cursor-pointer hover:fill-accent/15',
        )
        const props = { className: cls, strokeWidth: 1.2, onClick: readOnly ? undefined : () => onSelect?.(z.id) }
        return (
          <g key={z.id}>
            <title>{z.label}</title>
            {s.r ? <rect x={s.r[0]} y={s.r[1]} width={s.r[2]} height={s.r[3]} rx={s.r[4]} {...props} /> : <path d={s.d} {...props} />}
          </g>
        )
      })}
      {damages.map((d, i) => {
        const [cx, cy] = center(d.zone)
        const sameBefore = damages.slice(0, i).filter((x) => x.zone === d.zone).length
        const x = cx + sameBefore * 13 - (damages.filter((x2) => x2.zone === d.zone).length - 1) * 6.5
        return (
          <g key={`${d.zone}-${d.type}`} className="pointer-events-none">
            <circle cx={x} cy={cy} r="7.5" fill={DAMAGE[d.type].color} stroke="white" strokeWidth="1.5" />
            <text x={x} y={cy + 3.2} textAnchor="middle" fill="white" fontSize="8.5" fontWeight="700">
              {DAMAGE[d.type].short}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** Акт приёмки: повреждения, топливо, комплектация, подпись клиента */
export function InspectionPanel({ order }: { order: WorkOrder }) {
  const updateInspection = useData((s) => s.updateInspection)
  const toast = useUI((s) => s.toast)
  const [zone, setZone] = useState<string | null>(null)
  const ins: Inspection = order.inspection ?? { fuel: 2, damages: [], items: [] }
  const locked = !!ins.signedAt || order.status === 'closed' || order.status === 'cancelled'
  const [notes, setNotes] = useState(ins.notes ?? '')

  const toggleDamage = (type: DamageType) => {
    if (!zone) return
    const has = ins.damages.some((d) => d.zone === zone && d.type === type)
    updateInspection(order.id, {
      damages: has ? ins.damages.filter((d) => !(d.zone === zone && d.type === type)) : [...ins.damages, { zone, type }],
    })
  }

  return (
    <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
      <div className="flex flex-col items-center">
        <CarDiagram damages={ins.damages} selected={zone} onSelect={(z) => !locked && setZone(z === zone ? null : z)} readOnly={locked} />
        <div className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11.5px] text-muted">
          {Object.entries(DAMAGE).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-1">
              <span className="flex size-3.5 items-center justify-center rounded-full text-[8px] font-bold text-white" style={{ background: v.color }}>{v.short}</span>
              {v.label}
            </span>
          ))}
        </div>
        {!locked && <p className="mt-2 text-center text-xs text-muted">Нажмите на деталь кузова, чтобы отметить повреждение</p>}
      </div>

      <div className="space-y-5">
        {zone && !locked && (
          <div className="animate-rise rounded-xl border border-accent/40 bg-accent/[.05] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">{zoneLabel(zone)}</span>
              <button onClick={() => setZone(null)} className="rounded p-0.5 text-muted hover:text-ink" aria-label="Закрыть"><X className="size-4" /></button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(DAMAGE) as DamageType[]).map((t) => {
                const on = ins.damages.some((d) => d.zone === zone && d.type === t)
                return (
                  <button
                    key={t}
                    onClick={() => toggleDamage(t)}
                    className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition-colors', on ? 'border-transparent text-white' : 'border-line bg-surface text-ink-2 hover:border-line-strong')}
                    style={on ? { background: DAMAGE[t].color } : undefined}
                  >
                    {on && <Check className="size-3.5" strokeWidth={3} />}
                    {DAMAGE[t].label}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center gap-2 text-[13px] font-medium text-ink-2"><Fuel className="size-4 text-muted" /> Уровень топлива</div>
          <div className="flex gap-1">
            {FUEL_LABELS.map((l, i) => (
              <button
                key={l}
                disabled={locked}
                onClick={() => updateInspection(order.id, { fuel: i })}
                className={cn(
                  'h-9 flex-1 rounded-lg border text-[13px] font-medium transition-colors disabled:cursor-default',
                  i <= ins.fuel ? 'border-transparent bg-ink text-canvas' : 'border-line text-muted',
                  i === ins.fuel && 'ring-2 ring-accent ring-offset-2 ring-offset-surface',
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 text-[13px] font-medium text-ink-2">Повреждения · {ins.damages.length}</div>
          {ins.damages.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-2.5 text-[13px] text-muted">Видимых повреждений нет</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {ins.damages.map((d) => (
                <li key={`${d.zone}-${d.type}`} className="inline-flex items-center gap-1.5 rounded-md bg-surface-3 py-1 pr-1.5 pl-2 text-xs text-ink-2">
                  <span className="size-2 rounded-full" style={{ background: DAMAGE[d.type].color }} />
                  {zoneLabel(d.zone)} — {DAMAGE[d.type].label.toLowerCase()}
                  {!locked && (
                    <button onClick={() => updateInspection(order.id, { damages: ins.damages.filter((x) => x !== d) })} className="rounded p-0.5 hover:bg-line" aria-label="Убрать">
                      <X className="size-3" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 text-[13px] font-medium text-ink-2">В автомобиле</div>
          <div className="flex flex-wrap gap-1.5">
            {CAR_ITEMS.map((it) => {
              const on = ins.items.includes(it)
              return (
                <button
                  key={it}
                  disabled={locked}
                  onClick={() => updateInspection(order.id, { items: on ? ins.items.filter((x) => x !== it) : [...ins.items, it] })}
                  className={cn('h-7.5 rounded-full border px-3 text-xs font-medium transition-colors disabled:cursor-default', on ? 'border-ink bg-ink text-canvas' : 'border-line text-muted hover:text-ink')}
                >
                  {it}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <div className="mb-2 text-[13px] font-medium text-ink-2">Примечания при приёмке</div>
          <Textarea
            value={notes}
            disabled={locked}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (ins.notes ?? '') && updateInspection(order.id, { notes })}
            placeholder="Например: горит индикатор давления в шинах, личные вещи в багажнике"
            className="min-h-16"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 p-3">
          {ins.signedAt ? (
            <span className="inline-flex items-center gap-2 text-[13px] text-ink">
              <Badge tone="green" dot>Подписан</Badge> Клиент подписал акт {fmtDateTime(ins.signedAt)}
            </span>
          ) : (
            <span className="text-[13px] text-muted">Распечатайте заказ-наряд с актом осмотра и получите подпись клиента</span>
          )}
          {!ins.signedAt && order.status !== 'closed' && (
            <Button
              size="sm"
              variant="dark"
              icon={<PenLine className="size-3.5" />}
              onClick={() => {
                updateInspection(order.id, { notes, signedAt: new Date().toISOString() })
                setZone(null)
                toast('Акт приёмки подписан', order.number)
              }}
            >
              Клиент подписал
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
