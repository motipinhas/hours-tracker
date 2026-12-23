import { addMonths, formatMonth, monthParam, startOfMonth } from '../lib/time'

export default function MonthNav({
  month,
  onChange,
  subtitle,
}: {
  month: Date
  onChange: (m: Date) => void
  subtitle?: string
}) {
  const isCurrent = monthParam(month) === monthParam(startOfMonth(new Date()))
  return (
    <div className="flex items-center justify-between rounded-xl bg-slate-900 p-2">
      <button
        onClick={() => onChange(addMonths(month, -1))}
        className="px-4 py-2 text-xl text-slate-300"
        aria-label="Previous month"
      >
        ‹
      </button>
      <div className="text-center">
        <p className="font-medium">{formatMonth(month)}</p>
        {subtitle && <p className="text-sm text-slate-400 tabular-nums">{subtitle}</p>}
      </div>
      <button
        onClick={() => onChange(addMonths(month, 1))}
        disabled={isCurrent}
        className="px-4 py-2 text-xl text-slate-300 disabled:opacity-20"
        aria-label="Next month"
      >
        ›
      </button>
    </div>
  )
}
