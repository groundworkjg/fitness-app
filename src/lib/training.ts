import { db, type Exercise, type Routine, type WorkoutExercise, type Workout, type WorkSet } from '../db'
import { e1rm, todayISO } from './util'

/** Most recent finished session that included this exercise. */
export async function lastSessionFor(exerciseId: number, beforeId?: number) {
  const done = await db.workouts.where('status').equals('done').reverse().sortBy('startedAt')
  for (const w of done) {
    if (beforeId != null && w.id === beforeId) continue
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done))
    if (ex) return { workout: w, ex }
  }
  return null
}

export interface Suggestion {
  kg: number | null
  reps: number
  reason: string
  kind: 'up' | 'hold' | 'first'
}

/**
 * Double progression: work within the rep range. When every working set
 * reaches the top of the range, add weight and drop back to the bottom.
 */
export function suggest(
  last: WorkoutExercise | null,
  ex: Exercise,
  repMin: number,
  repMax: number,
): Suggestion {
  if (!last) return { kg: null, reps: repMin, reason: `Pick a weight you can lift ${repMin}–${repMax} times`, kind: 'first' }
  const work = last.sets.filter((s) => s.done && !s.warmup && s.reps != null)
  if (!work.length) return { kg: null, reps: repMin, reason: 'No completed sets last time', kind: 'first' }
  const topKg = Math.max(...work.map((s) => s.kg ?? 0))
  const atTop = work.filter((s) => (s.kg ?? 0) === topKg)
  const allHit = atTop.length >= Math.min(work.length, 2) && atTop.every((s) => (s.reps ?? 0) >= repMax)
  if (ex.kind === 'bodyweight' && topKg === 0) {
    const best = Math.max(...work.map((s) => s.reps ?? 0))
    return allHit
      ? { kg: null, reps: best + 1, reason: `Hit ${repMax}+ on every set. Add a rep, or add weight`, kind: 'up' }
      : { kg: null, reps: Math.min(best + 1, repMax), reason: 'Beat last time by one rep', kind: 'hold' }
  }
  if (allHit) {
    return {
      kg: topKg + ex.increment,
      reps: repMin,
      reason: `All sets hit ${repMax} last time. Add ${ex.increment} kg`,
      kind: 'up',
    }
  }
  const minReps = Math.min(...atTop.map((s) => s.reps ?? 0))
  return {
    kg: topKg,
    reps: Math.min(Math.max(minReps + 1, repMin), repMax),
    reason: `Same weight. Aim for ${repMax} reps on every set`,
    kind: 'hold',
  }
}

export async function startWorkout(routine?: Routine): Promise<number> {
  const exercises: WorkoutExercise[] = []
  if (routine) {
    for (const it of routine.items) {
      const ex = await db.exercises.get(it.exerciseId)
      if (!ex) continue
      const last = await lastSessionFor(it.exerciseId)
      const s = suggest(last?.ex ?? null, ex, it.repMin, it.repMax)
      const sets: WorkSet[] = Array.from({ length: it.sets }, () => ({
        kg: ex.kind === 'weight' ? s.kg : ex.kind === 'bodyweight' ? (s.kg ?? 0) : null,
        reps: ex.kind === 'time' ? null : null,
        secs: null,
        done: false,
      }))
      exercises.push({ exerciseId: it.exerciseId, repMin: it.repMin, repMax: it.repMax, restSec: it.restSec, sets })
    }
  }
  return (await db.workouts.add({
    routineId: routine?.id,
    name: routine?.name ?? 'Workout',
    date: todayISO(),
    startedAt: Date.now(),
    status: 'active',
    exercises,
  })) as number
}

export function newSetsFor(ex: Exercise, n = 3, kg: number | null = null): WorkSet[] {
  return Array.from({ length: n }, () => ({
    kg: ex.kind === 'time' ? null : kg ?? (ex.kind === 'bodyweight' ? 0 : null),
    reps: null,
    secs: null,
    done: false,
  }))
}

export function bestSet(sets: WorkSet[]) {
  let best: { kg: number; reps: number; e: number } | null = null
  for (const s of sets) {
    if (!s.done || s.warmup || !s.reps) continue
    const e = e1rm(s.kg ?? 0, s.reps)
    if (!best || e > best.e) best = { kg: s.kg ?? 0, reps: s.reps, e }
  }
  return best
}

export function volume(w: Workout) {
  let v = 0
  for (const ex of w.exercises) for (const s of ex.sets) if (s.done && !s.warmup) v += (s.kg ?? 0) * (s.reps ?? 0)
  return v
}

export interface PR {
  exerciseId: number
  kind: 'e1rm' | 'weight'
  value: number
  detail: string
}

/** PRs set in workout `w` compared with all earlier finished sessions. */
export async function prsIn(w: Workout): Promise<PR[]> {
  const earlier = (await db.workouts.where('status').equals('done').toArray()).filter(
    (x) => x.id !== w.id && x.startedAt < w.startedAt,
  )
  const out: PR[] = []
  for (const ex of w.exercises) {
    const b = bestSet(ex.sets)
    if (!b || b.kg <= 0) continue
    let prevE = 0
    let prevKg = 0
    let seen = false
    for (const x of earlier)
      for (const e of x.exercises)
        if (e.exerciseId === ex.exerciseId) {
          const pb = bestSet(e.sets)
          if (pb) {
            seen = true
            prevE = Math.max(prevE, pb.e)
          }
          for (const s of e.sets) if (s.done && !s.warmup) prevKg = Math.max(prevKg, s.kg ?? 0)
        }
    if (!seen) continue
    const topKg = Math.max(...ex.sets.filter((s) => s.done && !s.warmup).map((s) => s.kg ?? 0))
    if (topKg > prevKg) out.push({ exerciseId: ex.exerciseId, kind: 'weight', value: topKg, detail: `${topKg} kg, up from ${prevKg} kg` })
    else if (b.e > prevE + 0.01)
      out.push({ exerciseId: ex.exerciseId, kind: 'e1rm', value: b.e, detail: `${b.kg} kg × ${b.reps}, estimated max ${Math.round(b.e)} kg` })
  }
  return out
}
