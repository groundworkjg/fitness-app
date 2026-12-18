import type { Nutrients } from '../db'

export function todayISO(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

export function dayLabel(s: string): string {
  const t = todayISO()
  if (s === t) return 'Today'
  if (s === addDays(t, -1)) return 'Yesterday'
  if (s === addDays(t, 1)) return 'Tomorrow'
  return parseISO(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function shortDate(s: string): string {
  return parseISO(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, sugar: 0, satFat: 0, salt: 0 }

export function scale(per100: Nutrients, grams: number): Nutrients {
  const f = grams / 100
  const r = (v?: number) => (v == null ? undefined : v * f)
  return {
    kcal: per100.kcal * f,
    protein: per100.protein * f,
    carbs: per100.carbs * f,
    fat: per100.fat * f,
    fibre: r(per100.fibre),
    sugar: r(per100.sugar),
    satFat: r(per100.satFat),
    salt: r(per100.salt),
  }
}

export function sum(list: Nutrients[]): Nutrients {
  const out = { ...ZERO }
  for (const n of list) {
    out.kcal += n.kcal
    out.protein += n.protein
    out.carbs += n.carbs
    out.fat += n.fat
    out.fibre! += n.fibre ?? 0
    out.sugar! += n.sugar ?? 0
    out.satFat! += n.satFat ?? 0
    out.salt! += n.salt ?? 0
  }
  return out
}

export const r0 = (n: number) => Math.round(n)
export const r1 = (n: number) => Math.round(n * 10) / 10

export function fmtKg(n: number | null | undefined): string {
  if (n == null) return '–'
  return (Math.round(n * 100) / 100).toString()
}

/** Epley estimated one-rep max. */
export function e1rm(kg: number, reps: number): number {
  if (reps <= 0 || kg <= 0) return 0
  if (reps === 1) return kg
  return kg * (1 + reps / 30)
}

export function fmtDuration(ms: number): string {
  const m = Math.floor(ms / 60000)
  const h = Math.floor(m / 60)
  return h ? `${h}h ${m % 60}m` : `${m}m`
}

export function clsx(...a: (string | false | null | undefined)[]) {
  return a.filter(Boolean).join(' ')
}
