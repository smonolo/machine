'use client'

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

export type ChartSeries = {
  key: string
  label: string
  dashed?: boolean
}

export type ChartPoint = {
  time: string
  [key: string]: string | number
}

export function SparklineChart({
  data,
  series,
  domain,
  formatValue,
  height = 140,
}: {
  data: ChartPoint[]
  series: ChartSeries[]
  domain?: [number, number]
  formatValue: (value: number) => string
  height?: number
}) {
  if (data.length < 2) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-[0.625rem] bg-canvas text-[11.5px] text-placeholder"
        style={{ height }}
      >
        Collecting samples…
      </div>
    )
  }

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 6, right: 6, left: -12, bottom: 0 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="time"
            tick={{ fontSize: 10, fill: 'var(--placeholder)' }}
            tickLine={false}
            axisLine={false}
            minTickGap={36}
          />
          <YAxis
            domain={domain ?? [0, 'auto']}
            tick={{ fontSize: 10, fill: 'var(--placeholder)' }}
            tickLine={false}
            axisLine={false}
            width={48}
            tickFormatter={v => formatValue(Number(v))}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload || payload.length === 0) return null
              return (
                <div className="rounded-[0.5rem] border border-border bg-surface px-2.5 py-1.5 text-[11.5px] shadow-sm">
                  <div className="mb-1 font-mono text-[10.5px] text-muted">
                    {String(label ?? '')}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {payload.map(entry => {
                      const matched = series.find(s => s.key === entry.dataKey)
                      return (
                        <div
                          key={String(entry.dataKey)}
                          className="flex items-center justify-between gap-3 font-mono text-fg tabular-nums"
                        >
                          <span className="text-muted">
                            {matched?.label ?? String(entry.dataKey)}
                          </span>
                          <span className="font-medium">
                            {formatValue(Number(entry.value ?? 0))}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            }}
          />
          {series.map(s => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.dashed ? 'var(--muted)' : 'var(--fg)'}
              strokeWidth={1.75}
              strokeDasharray={s.dashed ? '4 3' : undefined}
              fill={s.dashed ? 'transparent' : 'var(--fg)'}
              fillOpacity={s.dashed ? 0 : 0.08}
              isAnimationActive={false}
              dot={false}
              activeDot={{
                r: 3,
                fill: s.dashed ? 'var(--muted)' : 'var(--fg)',
                stroke: 'var(--surface)',
                strokeWidth: 1.5,
              }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
