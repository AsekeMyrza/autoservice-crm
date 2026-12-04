/**
 * Печатные формы заказ-наряда (A4): заказ-наряд с актом осмотра, акт выполненных работ, счёт на оплату.
 * Открываются в отдельной вкладке без интерфейса CRM.
 */
import { useEffect, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { Printer, X } from 'lucide-react'
import { useData } from '../store/data'
import { useLookups, clientTitle } from '../store/selectors'
import { Button } from '../components/ui/primitives'
import { CarDiagram } from '../components/InspectionPanel'
import { fmtDate, fmtDateLong, fmtKm, fmtNum, localDay, orderTotals } from '../lib/utils'
import { amountInWords } from '../lib/print'
import { DAMAGE, FUEL_LABELS, zoneLabel } from '../lib/inspection'

type Doc = 'order' | 'act' | 'invoice'
const TITLES: Record<Doc, string> = { order: 'Заказ-наряд', act: 'Акт выполненных работ', invoice: 'Счёт на оплату' }

const money = (n: number) => `${fmtNum(n)},00`

export default function PrintDoc() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const doc = ((params.get('doc') as Doc) || 'order') as Doc
  const o = useData((s) => s.workOrders.find((x) => x.id === id))
  const settings = useData((s) => s.settings)
  const L = useLookups()

  useEffect(() => {
    if (o) document.title = `${TITLES[doc]} ${o.number}`
  }, [o, doc])

  if (!o) return <p className="p-10 text-center">Заказ-наряд не найден</p>

  const c = L.client.get(o.clientId)
  const v = L.vehicle.get(o.vehicleId)
  const receiver = o.receiverId ? L.employee.get(o.receiverId) : undefined
  const t = orderTotals(o)
  const co = settings.company
  const digits = o.number.replace(/\D/g, '')
  const number = doc === 'order' ? o.number : doc === 'act' ? `АВР-${digits}` : `СЧ-${digits}`
  const date = doc === 'act' && o.closedAt ? localDay(o.closedAt) : localDay(o.createdAt)
  const works = o.works.filter((w) => w.status !== 'declined')
  const parts = o.parts.filter((p) => p.status !== 'declined')
  const declined = [...o.works, ...o.parts].filter((l) => l.status === 'declined')
  const vat = settings.vatEnabled ? (t.total * settings.vatRate) / (100 + settings.vatRate) : 0
  const ins = o.inspection
  const customer = c?.type === 'company' ? `${c.company}, БИН ${c.bin ?? '—'}` : c?.name
  const signer = c?.name ?? ''

  return (
    <div className="min-h-dvh bg-neutral-300 py-8 print:bg-white print:py-0">
      <div className="no-print fixed top-4 right-4 z-10 flex gap-2">
        <Button variant="primary" icon={<Printer className="size-4" />} onClick={() => window.print()}>
          Печать / PDF
        </Button>
        <Button icon={<X className="size-4" />} onClick={() => window.close()}>
          Закрыть
        </Button>
      </div>

      <article className="doc-light mx-auto min-h-[297mm] w-[210mm] bg-white p-[14mm] font-sans text-[11px] leading-snug text-black shadow-2xl print:min-h-0 print:w-auto print:p-0 print:shadow-none">
        {/* Шапка исполнителя */}
        <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-3">
          <div>
            <div className="text-[14px] font-bold">{co.legalName}</div>
            <div className="mt-1 text-neutral-700">
              БИН {co.bin} · {co.city}, {co.address}
              <br />
              {co.phone} · {co.email} · {co.website}
            </div>
          </div>
          <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-black">
            <svg viewBox="0 0 24 24" className="size-6" fill="none">
              <path d="M4.5 18 10.6 5h2.8L19.5 18h-3.1l-1.3-3H8.9l-1.3 3H4.5Zm5.5-5.6h4L12 7.8l-2 4.6Z" fill="white" />
            </svg>
          </div>
        </header>

        {doc === 'invoice' && (
          <table className="mt-4 w-full border-collapse text-[10.5px]">
            <tbody>
              <tr>
                <Td className="w-1/2" rowSpan={2}>
                  <b>Бенефициар:</b> {co.legalName}
                  <br />
                  БИН: {co.bin}
                </Td>
                <Td><b>ИИК</b></Td>
                <Td><b>Кбе</b></Td>
              </tr>
              <tr>
                <Td className="font-mono">{co.iik}</Td>
                <Td>{co.kbe}</Td>
              </tr>
              <tr>
                <Td><b>Банк бенефициара:</b> {co.bank}</Td>
                <Td><b>БИК</b> {co.bik}</Td>
                <Td><b>Код назначения платежа</b> 859</Td>
              </tr>
            </tbody>
          </table>
        )}

        <h1 className="mt-5 text-center text-[16px] font-bold">
          {TITLES[doc]} № {number} от {fmtDateLong(date)}
        </h1>
        {doc === 'invoice' && <p className="mt-1 text-center text-neutral-600">к заказ-наряду № {o.number}</p>}

        {/* Стороны и автомобиль */}
        <table className="mt-4 w-full border-collapse">
          <tbody>
            <tr>
              <Th className="w-[26%]">{doc === 'invoice' ? 'Поставщик' : 'Исполнитель'}</Th>
              <Td>{co.legalName}, БИН {co.bin}</Td>
            </tr>
            <tr>
              <Th>{doc === 'invoice' ? 'Покупатель' : 'Заказчик'}</Th>
              <Td>
                {customer}
                {c?.type === 'company' && <>, контактное лицо {c.name}</>}, тел. {c?.phone}
              </Td>
            </tr>
            <tr>
              <Th>Автомобиль</Th>
              <Td>
                {v?.make} {v?.model} {v?.body ? `(${v.body})` : ''}, {v?.year} г. · госномер <b>{v?.plate || 'без номера'}</b> · VIN <span className="font-mono">{v?.vin || '—'}</span> · пробег {fmtKm(o.mileage)}
              </Td>
            </tr>
            {doc === 'order' && (
              <>
                <tr>
                  <Th>Обращение заказчика</Th>
                  <Td>{o.complaint}</Td>
                </tr>
                <tr>
                  <Th>Мастер-приёмщик · выдача</Th>
                  <Td>{receiver?.name ?? '—'} · плановая дата выдачи {o.plannedAt ? fmtDate(o.plannedAt) : 'по согласованию'}</Td>
                </tr>
              </>
            )}
          </tbody>
        </table>

        {/* Строки */}
        {doc === 'invoice' ? (
          <LinesTable
            title="Товары и услуги"
            rows={[...works.map((w) => ({ name: w.name, qty: w.qty, unit: 'усл.', price: w.price })), ...parts.map((p) => ({ name: `${p.name}${p.article ? ` (${p.article})` : ''}`, qty: p.qty, unit: p.unit ?? 'шт', price: p.price }))]}
          />
        ) : (
          <>
            <LinesTable title="Работы" rows={works.map((w) => ({ name: w.name, qty: w.qty, unit: 'усл.', price: w.price }))} />
            {parts.length > 0 && (
              <LinesTable title="Запчасти и материалы" rows={parts.map((p) => ({ name: p.name, article: p.article, qty: p.qty, unit: p.unit ?? 'шт', price: p.price }))} withArticle />
            )}
          </>
        )}

        {/* Итоги */}
        <div className="mt-3 ml-auto w-[48%] text-[11px]">
          <SumRow k="Работы" v={money(t.works)} />
          <SumRow k="Запчасти и материалы" v={money(t.parts)} />
          {t.discount > 0 && <SumRow k={`Скидка на работы ${o.discount}%`} v={`−${money(t.discount)}`} />}
          <SumRow k="Итого к оплате, ₸" v={money(t.total)} bold />
          {settings.vatEnabled && <SumRow k={`в т.ч. НДС ${settings.vatRate}%`} v={money(Math.round(vat))} />}
        </div>
        <p className="mt-3">
          Всего наименований {works.length + parts.length}, на сумму {money(t.total)} ₸.
          <br />
          <b>{amountInWords(t.total)}</b>
        </p>

        {declined.length > 0 && doc !== 'invoice' && (
          <div className="mt-4 rounded border border-neutral-400 p-2.5">
            <b>Рекомендовано, заказчик отказался от выполнения:</b>
            <ul className="mt-1 list-disc pl-5">
              {declined.map((l) => (
                <li key={l.id}>
                  {l.name} — {money(l.qty * l.price)} ₸
                </li>
              ))}
            </ul>
            <p className="mt-1 text-neutral-600">Заказчик предупреждён о возможных последствиях отказа.</p>
          </div>
        )}

        {doc === 'act' && o.recommendations && (
          <p className="mt-3">
            <b>Рекомендации:</b> {o.recommendations}
          </p>
        )}

        {/* Акт осмотра — только в заказ-наряде */}
        {doc === 'order' && ins && (
          <section className="mt-5 break-inside-avoid">
            <h2 className="border-b border-black pb-1 text-[12px] font-bold">Акт осмотра автомобиля при приёмке</h2>
            <div className="mt-2 grid grid-cols-[150px_1fr] gap-5">
              <CarDiagram damages={ins.damages} readOnly className="max-w-[150px]" />
              <div className="space-y-2">
                <div>
                  <b>Топливо:</b> {FUEL_LABELS[ins.fuel]} · <b>Пробег:</b> {fmtKm(o.mileage)}
                </div>
                <div>
                  <b>Повреждения:</b>{' '}
                  {ins.damages.length
                    ? ins.damages.map((d) => `${zoneLabel(d.zone)} — ${DAMAGE[d.type].label.toLowerCase()} (${DAMAGE[d.type].short})`).join('; ')
                    : 'видимых повреждений нет'}
                </div>
                <div>
                  <b>В автомобиле:</b> {ins.items.length ? ins.items.join(', ') : '—'}
                </div>
                {ins.notes && (
                  <div>
                    <b>Примечания:</b> {ins.notes}
                  </div>
                )}
                <p className="text-neutral-600">Ценные вещи, не указанные в акте, исполнитель на хранение не принимает.</p>
              </div>
            </div>
          </section>
        )}

        {/* Подписи */}
        {doc === 'order' && (
          <>
            <p className="mt-5">С перечнем работ, их стоимостью и условиями выполнения ознакомлен и согласен. Предварительная стоимость может уточняться после диагностики по согласованию с заказчиком.</p>
            <Signatures left={['Автомобиль сдал (заказчик)', signer]} right={['Автомобиль принял (исполнитель)', receiver?.name ?? '']} />
          </>
        )}
        {doc === 'act' && (
          <>
            <p className="mt-5">
              Вышеперечисленные работы выполнены полностью и в срок. Заказчик претензий по объёму, качеству и срокам оказания услуг не имеет. Автомобиль получен,
              комплектность проверена.
            </p>
            <Signatures left={['Исполнитель', co.director]} right={['Заказчик', signer]} stamp />
          </>
        )}
        {doc === 'invoice' && (
          <>
            <p className="mt-4 text-neutral-700">Счёт действителен в течение 5 банковских дней. В назначении платежа укажите номер счёта.</p>
            <Signatures left={['Руководитель', co.director]} right={['Бухгалтер', co.director]} stamp />
          </>
        )}

        <footer className="mt-8 border-t border-neutral-300 pt-2 text-[9.5px] text-neutral-500">
          Сформировано в AutoService Ecosystem CRM · {o.number} · {clientTitle(c)}
        </footer>
      </article>
    </div>
  )
}

const Th = ({ children, className }: { children: ReactNode; className?: string }) => (
  <th className={`border border-neutral-500 bg-neutral-100 px-2 py-1 text-left align-top font-semibold ${className ?? ''}`}>{children}</th>
)
const Td = ({ children, className, rowSpan }: { children: ReactNode; className?: string; rowSpan?: number }) => (
  <td rowSpan={rowSpan} className={`border border-neutral-500 px-2 py-1 align-top ${className ?? ''}`}>{children}</td>
)

function LinesTable({
  title,
  rows,
  withArticle,
}: {
  title: string
  rows: { name: string; article?: string; qty: number; unit: string; price: number }[]
  withArticle?: boolean
}) {
  return (
    <table className="mt-4 w-full border-collapse">
      <thead>
        <tr>
          <Th className="w-7 text-center">№</Th>
          <Th>{title}</Th>
          {withArticle && <Th className="w-28">Артикул</Th>}
          <Th className="w-14 text-right">Кол-во</Th>
          <Th className="w-12">Ед.</Th>
          <Th className="w-24 text-right">Цена, ₸</Th>
          <Th className="w-28 text-right">Сумма, ₸</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <Td className="text-center">{i + 1}</Td>
            <Td>{r.name}</Td>
            {withArticle && <Td className="font-mono text-[10px]">{r.article ?? '—'}</Td>}
            <Td className="text-right">{r.qty}</Td>
            <Td>{r.unit}</Td>
            <Td className="text-right">{money(r.price)}</Td>
            <Td className="text-right">{money(r.qty * r.price)}</Td>
          </tr>
        ))}
        {rows.length === 0 && (
          <tr>
            <Td className="text-center text-neutral-500" rowSpan={1}>—</Td>
            <Td>Нет позиций</Td>
          </tr>
        )}
      </tbody>
    </table>
  )
}

const SumRow = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <div className={`flex justify-between border-b border-neutral-300 py-1 ${bold ? 'text-[12.5px] font-bold' : ''}`}>
    <span>{k}</span>
    <span>{v}</span>
  </div>
)

function Signatures({ left, right, stamp }: { left: [string, string]; right: [string, string]; stamp?: boolean }) {
  return (
    <div className="mt-8 grid grid-cols-2 gap-10">
      {[left, right].map(([role, name], i) => (
        <div key={i}>
          <div className="font-semibold">{role}</div>
          <div className="mt-8 flex items-end gap-2">
            <span className="flex-1 border-b border-black" />
            <span>/ {name} /</span>
          </div>
          {stamp && i === 0 && <div className="mt-2 text-neutral-500">М.П.</div>}
        </div>
      ))}
    </div>
  )
}
