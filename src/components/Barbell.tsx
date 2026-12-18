import type { Nutrients } from '../db'

interface Props {
  eaten: Nutrients
  goal: { protein: number; carbs: number; fat: number }
}

const H = 96 // plate height
const W = 22 // plate width
const CY = 60

/**
 * The day's macros as a loaded barbell: each plate is one macro, and how much of
 * the plate is filled shows progress to that macro's target (outline = target).
 */
export function Barbell({ eaten, goal }: Props) {
  const plates = [
    { key: 'protein', v: eaten.protein, g: goal.protein, c: 'var(--protein)' },
    { key: 'carbs', v: eaten.carbs, g: goal.carbs, c: 'var(--carbs)' },
    { key: 'fat', v: eaten.fat, g: goal.fat, c: 'var(--fat)' },
  ]
  const leftX = [96, 72, 48]
  const rightX = [242, 266, 290]
  const plate = (x: number, p: (typeof plates)[number], i: number) => {
    const pct = p.g > 0 ? p.v / p.g : 0
    const h = Math.max(0, Math.min(1, pct)) * H
    const over = pct > 1.1
    return (
      <g key={i + p.key}>
        <rect x={x} y={CY - H / 2} width={W} height={H} rx={4} fill="var(--sunk)" stroke={over ? 'var(--danger)' : 'var(--rule)'} strokeWidth={over ? 2 : 1} />
        {h > 0 && <rect x={x + 1.5} y={CY - h / 2} width={W - 3} height={h} rx={3} fill={p.c} />}
      </g>
    )
  }
  return (
    <svg className="barbell" viewBox="0 0 360 120" role="img"
      aria-label={plates.map((p) => `${p.key} ${Math.round(p.v)} of ${p.g} grams`).join(', ')}>
      {/* bar and sleeves */}
      <rect x={6} y={CY - 3} width={348} height={6} rx={3} fill="var(--steel)" />
      <rect x={30} y={CY - 6} width={92} height={12} rx={3} fill="var(--steel)" />
      <rect x={238} y={CY - 6} width={92} height={12} rx={3} fill="var(--steel)" />
      <rect x={120} y={CY - 14} width={8} height={28} rx={2} fill="var(--steel)" />
      <rect x={232} y={CY - 14} width={8} height={28} rx={2} fill="var(--steel)" />
      {plates.map((p, i) => plate(leftX[i], p, i))}
      {plates.map((p, i) => plate(rightX[i], p, i + 3))}
    </svg>
  )
}
