import { useState } from 'react'

export interface Pt { x: string; y: number; label?: string }

/**
 * Single-series line chart (no legend needed). Optional `trend` draws a smoothed
 * line over the raw points; optional `target` draws a dashed reference line.
 * Tap or drag across the chart to read a value.
 */
export function LineChart({
  points, trend, target, unit, color = 'var(--ink)', fmtX, height = 180, bars,
}: {
  points: Pt[]
  trend?: number[]
  target?: number
  unit: string
  color?: string
  fmtX: (x: string) => string
  height?: number
  bars?: boolean
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 340
  const H = height
  const pad = { l: 34, r: 8, t: 10, b: 22 }
  if (!points.length) return null
  const ys = points.map((p) => p.y).concat(trend ?? []).concat(target != null ? [target] : [])
  let min = Math.min(...ys)
  let max = Math.max(...ys)
  if (bars) min = 0
  if (max - min < 1) { max += 1; min -= bars ? 0 : 1 }
  const span = max - min
  min = bars ? 0 : min - span * 0.08
  max = max + span * 0.08
  const n = points.length
  const xAt = (i: number) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (n - 1))
  const yAt = (v: number) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b)
  const ticks = niceTicks(min, max, 4)
  const line = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join('')
  const bw = Math.max(2, Math.min(18, (W - pad.l - pad.r) / n - 2))

  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    const x = ((clientX - r.left) / r.width) * W
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(xAt(i) - x) < Math.abs(xAt(best) - x)) best = i
    setHover(best)
  }
  const h = hover != null ? points[hover] : points[n - 1]
  const hi = hover ?? n - 1

  return (
    <div>
      <div className="chart-tip">
        {fmtX(h.x)}: <b>{h.label ?? `${round(h.y)} ${unit}`}</b>
        {trend && <> · trend {round(trend[hi])} {unit}</>}
      </div>
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerMove={(e) => e.buttons && pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Chart of ${points.length} values in ${unit}`}
      >
        <g className="grid">
          {ticks.map((t) => <line key={t} x1={pad.l} x2={W - pad.r} y1={yAt(t)} y2={yAt(t)} />)}
        </g>
        <g className="axis">
          {ticks.map((t) => <text key={t} x={pad.l - 6} y={yAt(t) + 4} textAnchor="end">{round(t)}</text>)}
          <text x={xAt(0)} y={H - 4} textAnchor="start">{fmtX(points[0].x)}</text>
          {n > 1 && <text x={xAt(n - 1)} y={H - 4} textAnchor="end">{fmtX(points[n - 1].x)}</text>}
        </g>
        {target != null && (
          <line x1={pad.l} x2={W - pad.r} y1={yAt(target)} y2={yAt(target)} stroke="var(--muted)" strokeDasharray="4 4" strokeWidth={1.5} />
        )}
        {bars ? (
          points.map((p, i) => {
            const y = yAt(p.y)
            const hgt = Math.max(0, yAt(0) - y)
            return <rect key={i} x={xAt(i) - bw / 2} y={y} width={bw} height={hgt} rx={Math.min(4, bw / 2)} fill={color} opacity={hover == null || hover === i ? 1 : 0.45} />
          })
        ) : (
          <>
            {trend ? (
              <>
                {points.map((p, i) => <circle key={i} cx={xAt(i)} cy={yAt(p.y)} r={3} fill="var(--muted)" opacity={0.5} />)}
                <path d={line(trend)} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d={line(points.map((p) => p.y))} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {n < 40 && points.map((p, i) => <circle key={i} cx={xAt(i)} cy={yAt(p.y)} r={4} fill={color} stroke="var(--surface)" strokeWidth={2} />)}
              </>
            )}
          </>
        )}
        {hover != null && (
          <line x1={xAt(hover)} x2={xAt(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--muted)" strokeWidth={1} />
        )}
      </svg>
    </div>
  )
}

function round(v: number) {
  return Math.abs(v) >= 100 ? Math.round(v).toLocaleString('en-GB') : (Math.round(v * 10) / 10).toString()
}

function niceTicks(min: number, max: number, count: number) {
  const span = max - min
  const raw = span / count
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? 10 * mag
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}

/** Exponentially weighted trend, the usual way to smooth daily weigh-ins. */
export function ewma(vals: number[], alpha = 0.25) {
  const out: number[] = []
  vals.forEach((v, i) => out.push(i === 0 ? v : out[i - 1] + alpha * (v - out[i - 1])))
  return out
}
