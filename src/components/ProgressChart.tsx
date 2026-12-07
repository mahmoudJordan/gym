import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Units } from '../types'
import { formatWeight, toDisplay } from '../lib/units'
import { formatShortDate } from '../lib/dates'

interface Point {
  date: string
  weightKg: number
  reps: number
}

/** Line chart of top-set weight over time. One series, the accent colour, no chart junk. */
export function ProgressChart({ points, units }: { points: Point[]; units: Units }) {
  if (points.length < 2) {
    return (
      <div className="h-[200px] flex items-center justify-center text-muted font-medium text-center px-6">
        {points.length === 0 ? 'No sessions yet.' : 'One session logged. The chart appears after the second.'}
      </div>
    )
  }
  const data = points.map((p) => ({ ...p, w: Math.round(toDisplay(p.weightKg, units) * 10) / 10, label: formatShortDate(p.date) }))
  return (
    <div className="h-[220px] -ml-2" aria-label="Top set weight over time">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
          <XAxis dataKey="label" tick={{ fill: '#A7A7B8', fontSize: 12, fontFamily: 'Inter' }} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis tick={{ fill: '#A7A7B8', fontSize: 12, fontFamily: 'Inter' }} axisLine={false} tickLine={false} width={40} domain={['auto', 'auto']} />
          <Tooltip
            cursor={{ stroke: '#2E2E3A' }}
            contentStyle={{ background: '#22222C', border: 'none', borderRadius: 12, color: '#F4F4F8', fontFamily: 'Inter' }}
            labelStyle={{ color: '#A7A7B8' }}
            formatter={(value, _name, item) => [`${formatWeight(Number(value) * (units === 'kg' ? 1 : 0.45359237), units)} × ${(item.payload as Point).reps}`, 'Top set']}
          />
          <Line type="monotone" dataKey="w" stroke="#C6FF3D" strokeWidth={3} dot={{ r: 4, fill: '#C6FF3D', strokeWidth: 0 }} activeDot={{ r: 6 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
