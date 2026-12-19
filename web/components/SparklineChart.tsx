'use client'

export function SparklineChart({
  values,
  max,
  color = 'var(--brand)',
  height = 84,
}: {
  values: number[]
  max?: number
  color?: string
  height?: number
}) {
  const width = 320
  const pad = 4
  const usableW = width - pad * 2
  const usableH = height - pad * 2

  if (values.length < 2) {
    return (
      <div
        className="flex w-full items-center justify-center rounded-[0.5rem] bg-canvas text-[11.5px] text-placeholder"
        style={{ height }}
      >
        Collecting samples…
      </div>
    )
  }

  const peak =
    max !== undefined
      ? max
      : Math.max(1, ...values.map(v => (Number.isFinite(v) ? v : 0)))

  const points = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * usableW
    const clamped = Math.max(0, Math.min(peak, Number.isFinite(v) ? v : 0))
    const y = pad + usableH - (clamped / peak) * usableH
    return [x, y] as const
  })

  const linePath = points
    .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')

  const areaPath = `${linePath} L${points[points.length - 1][0].toFixed(1)},${(pad + usableH).toFixed(1)} L${points[0][0].toFixed(1)},${(pad + usableH).toFixed(1)} Z`

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="w-full overflow-visible rounded-[0.5rem] bg-canvas"
      style={{ height }}
      aria-hidden="true"
    >
      <path d={areaPath} fill={color} fillOpacity="0.12" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
