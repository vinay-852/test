import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';

export interface Series {
  label: string;
  value: number;
  colour: string;
}

/** Sparkline for stat cards (html 11). No axes, no interaction. */
export function Sparkline({ data, colour = 'var(--color-primary-500)', className }: { data: number[]; colour?: string; className?: string }) {
  const points = data.map((value, index) => ({ index, value }));
  return (
    <div className={cn('h-12 w-20', className)} aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`spark-${colour.replace(/\W/g, '')}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colour} stopOpacity={0.25} />
              <stop offset="100%" stopColor={colour} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={colour}
            strokeWidth={1.8}
            fill={`url(#spark-${colour.replace(/\W/g, '')})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Status mix / by-type breakdown as a donut with a legend (html 29). */
export function DonutChart({ data, label }: { data: Series[]; label: string }) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return (
    <div className="flex items-center gap-5">
      <div className="relative size-28" role="img" aria-label={`${label}: ${data.map((d) => `${d.label} ${d.value}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="100%" strokeWidth={0} isAnimationActive={false}>
              {data.map((item) => (
                <Cell key={item.label} fill={item.colour} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <span className="absolute inset-0 grid place-items-center text-title font-bold text-ink" aria-hidden="true">
          {total}
        </span>
      </div>
      <ul className="grid gap-1 text-small">
        {data.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5 text-ink-2">
            <span className="size-2 rounded-full" style={{ background: item.colour }} aria-hidden="true" />
            {item.label} <b className="text-ink">{item.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Weekly trend with a real axis for the HR dashboard. */
export function TrendChart({ data }: { data: { day: string; value: number }[] }) {
  return (
    <div className="h-40" role="img" aria-label={`Requests this week: ${data.map((d) => `${d.day} ${d.value}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
          <CartesianGrid stroke="var(--color-line-2)" vertical={false} />
          <XAxis dataKey="day" tick={{ fontSize: 10, fill: 'var(--color-faint)' }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 10, fill: 'var(--color-faint)' }} axisLine={false} tickLine={false} allowDecimals={false} />
          <ChartTooltip
            contentStyle={{ borderRadius: 10, border: '1px solid var(--color-line)', fontSize: 12 }}
            labelStyle={{ color: 'var(--color-ink)' }}
          />
          <Area
            type="monotone"
            dataKey="value"
            name="Requests"
            stroke="var(--color-primary-500)"
            strokeWidth={2}
            fill="var(--color-primary-100)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
