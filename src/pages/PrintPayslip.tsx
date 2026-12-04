/** Расчётный лист сотрудника за месяц (A4, отдельная вкладка) */
import { useEffect } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { Printer, X } from 'lucide-react'
import { useData } from '../store/data'
import { usePayroll } from '../store/selectors'
import { Button } from '../components/ui/primitives'
import { fmtDate, fmtDateLong, fmtNum, todayISO } from '../lib/utils'
import { ROLES } from '../lib/meta'
import { fmtMonthKey, monthKey } from '../lib/staff'
import { amountInWords } from '../lib/print'

const money = (n: number) => `${fmtNum(n)},00`

export default function PrintPayslip() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const month = params.get('month') || monthKey(todayISO())
  const settings = useData((s) => s.settings)
  const adjustments = useData((s) => s.payAdjustments)
  const rows = usePayroll(month)
  const r = rows.find((x) => x.emp.id === id)

  useEffect(() => {
    if (r) document.title = `Расчётный лист · ${r.emp.name} · ${fmtMonthKey(month)}`
  }, [r, month])

  if (!r) return <p className="p-10 text-center">Сотрудник не найден</p>
  const co = settings.company
  const adj = adjustments.filter((a) => a.employeeId === id && a.month === month)
  const accruals: [string, string, number][] = [
    ['Оклад', `${r.shifts} смен${r.vacationDays ? ` + ${r.vacationDays} дн. отпуска` : ''} из ${r.plannedShifts} по графику`, r.fixedPart],
    ['Сдельная оплата', r.percent ? `${r.percent}% от ${r.emp.percentBase === 'orders' ? 'выручки по принятым ЗН' : 'выработки'} ${money(r.base)} ₸` : '—', r.percentPart],
    ...adj.filter((a) => a.kind === 'bonus').map((a) => ['Премия', a.note ?? '', a.amount] as [string, string, number]),
  ]
  const deductions: [string, string, number][] = [
    ...adj.filter((a) => a.kind === 'penalty').map((a) => ['Штраф', a.note ?? '', a.amount] as [string, string, number]),
    ...adj.filter((a) => a.kind === 'advance').map((a) => ['Аванс', `выплачен ${fmtDate(a.at.slice(0, 10))}`, a.amount] as [string, string, number]),
  ]

  return (
    <div className="min-h-dvh bg-neutral-300 py-8 print:bg-white print:py-0">
      <div className="no-print fixed top-4 right-4 z-10 flex gap-2">
        <Button variant="primary" icon={<Printer className="size-4" />} onClick={() => window.print()}>Печать / PDF</Button>
        <Button icon={<X className="size-4" />} onClick={() => window.close()}>Закрыть</Button>
      </div>
      <article className="doc-light mx-auto min-h-[297mm] w-[210mm] bg-white p-[14mm] text-[11px] leading-snug text-black shadow-2xl print:min-h-0 print:w-auto print:p-0 print:shadow-none">
        <header className="border-b-2 border-black pb-3">
          <div className="text-[14px] font-bold">{co.legalName}</div>
          <div className="mt-1 text-neutral-700">БИН {co.bin} · {co.city}, {co.address}</div>
        </header>
        <h1 className="mt-5 text-center text-[16px] font-bold">Расчётный лист за {fmtMonthKey(month).toLowerCase()}</h1>
        <table className="mt-4 w-full border-collapse">
          <tbody>
            {[
              ['Сотрудник', r.emp.name],
              ['Должность', ROLES[r.emp.role].label],
              ['Дата приёма', fmtDateLong(r.emp.hiredAt)],
              ['Отработано', `${r.shifts} смен, ${r.hours} ч${r.vacationDays ? `; отпуск ${r.vacationDays} дн.` : ''}${r.sickDays ? `; больничный ${r.sickDays} дн.` : ''}`],
              ...(r.normHours ? [['Выработка', `${fmtNum(r.normHours)} нормо-часов, ${r.lines} работ в ${r.orders} заказ-нарядах`]] : []),
            ].map(([k, v]) => (
              <tr key={k}>
                <th className="w-[28%] border border-neutral-500 bg-neutral-100 px-2 py-1 text-left font-semibold">{k}</th>
                <td className="border border-neutral-500 px-2 py-1">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <Section title="Начислено" rows={accruals} total={['Итого начислено', r.gross + r.penalties]} />
        <Section title="Удержано" rows={deductions} total={['Итого удержано', r.penalties + r.advances]} />

        <div className="mt-4 flex items-baseline justify-between border-y-2 border-black py-2 text-[13px] font-bold">
          <span>К выплате</span>
          <span>{money(r.toPay)} ₸</span>
        </div>
        <p className="mt-2"><b>{amountInWords(r.toPay)}</b></p>
        <p className="mt-3 text-neutral-600">
          Суммы указаны до удержания ИПН и обязательных пенсионных взносов; налоговые удержания и отчисления (ОПВ, СО, ВОСМС) рассчитываются в учётной системе
          согласно законодательству РК.
        </p>
        {r.paidAt && <p className="mt-2">Выплачено: {fmtDateLong(r.paidAt.slice(0, 10))}</p>}

        <div className="mt-10 grid grid-cols-2 gap-10">
          {[['Руководитель', co.director], ['С расчётом ознакомлен', r.emp.name]].map(([role, name]) => (
            <div key={role}>
              <div className="font-semibold">{role}</div>
              <div className="mt-8 flex items-end gap-2">
                <span className="flex-1 border-b border-black" />
                <span>/ {name} /</span>
              </div>
            </div>
          ))}
        </div>
        <footer className="mt-8 border-t border-neutral-300 pt-2 text-[9.5px] text-neutral-500">Сформировано в AutoService Ecosystem CRM · {fmtDateLong(todayISO())}</footer>
      </article>
    </div>
  )
}

function Section({ title, rows, total }: { title: string; rows: [string, string, number][]; total: [string, number] }) {
  return (
    <table className="mt-4 w-full border-collapse">
      <thead>
        <tr>
          <th className="border border-neutral-500 bg-neutral-100 px-2 py-1 text-left" colSpan={2}>{title}</th>
          <th className="w-32 border border-neutral-500 bg-neutral-100 px-2 py-1 text-right">Сумма, ₸</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td className="border border-neutral-500 px-2 py-1 text-neutral-500" colSpan={3}>—</td>
          </tr>
        )}
        {rows.map(([k, note, v], i) => (
          <tr key={i}>
            <td className="w-[28%] border border-neutral-500 px-2 py-1">{k}</td>
            <td className="border border-neutral-500 px-2 py-1 text-neutral-700">{note}</td>
            <td className="border border-neutral-500 px-2 py-1 text-right">{money(v)}</td>
          </tr>
        ))}
        <tr className="font-semibold">
          <td className="border border-neutral-500 px-2 py-1" colSpan={2}>{total[0]}</td>
          <td className="border border-neutral-500 px-2 py-1 text-right">{money(total[1])}</td>
        </tr>
      </tbody>
    </table>
  )
}
