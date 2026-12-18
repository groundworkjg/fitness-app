import Dexie, { type EntityTable } from 'dexie'

export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks'
export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
]

export interface Nutrients {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fibre?: number
  sugar?: number
  satFat?: number
  salt?: number
}

/** A food. Nutrients are per 100 g (or per 100 ml). */
export interface Food {
  id?: number
  name: string
  brand?: string
  barcode?: string
  per100: Nutrients
  servingG?: number // grams in one serving
  servingLabel?: string // e.g. "1 bar", "1 slice"
  source: 'off' | 'custom' | 'quick'
  useCount: number
  lastUsed: number
  favourite?: 0 | 1
}

export interface DiaryEntry {
  id?: number
  date: string // YYYY-MM-DD
  meal: Meal
  foodId?: number
  name: string
  brand?: string
  grams: number
  amountLabel: string // what the user saw, e.g. "2 × 1 slice (36 g)"
  n: Nutrients // nutrients for this entry
  createdAt: number
}

export interface WeightEntry {
  date: string // YYYY-MM-DD, one per day
  kg: number
}

export type ExerciseKind = 'weight' | 'bodyweight' | 'time'

export interface Exercise {
  id?: number
  name: string
  muscle: string
  equipment: string
  kind: ExerciseKind
  increment: number // kg to add when progressing
  custom?: 0 | 1
}

export interface RoutineItem {
  exerciseId: number
  sets: number
  repMin: number
  repMax: number
  restSec: number
}

export interface Routine {
  id?: number
  name: string
  items: RoutineItem[]
  order: number
  lastDone?: number
}

export interface WorkSet {
  kg: number | null
  reps: number | null
  secs?: number | null
  done: boolean
  warmup?: boolean
}

export interface WorkoutExercise {
  exerciseId: number
  repMin: number
  repMax: number
  restSec: number
  sets: WorkSet[]
  note?: string
}

export interface Workout {
  id?: number
  routineId?: number
  name: string
  date: string
  startedAt: number
  finishedAt?: number
  status: 'active' | 'done'
  exercises: WorkoutExercise[]
}

export interface Settings {
  key: 'main'
  kcal: number
  protein: number
  carbs: number
  fat: number
  goalKg?: number
  heightCm?: number
  lastBackupAt?: number
  plateIncrement: number
}

export const DEFAULT_SETTINGS: Settings = {
  key: 'main',
  kcal: 2400,
  protein: 180,
  carbs: 250,
  fat: 75,
  plateIncrement: 2.5,
}

export const db = new Dexie('plates') as Dexie & {
  foods: EntityTable<Food, 'id'>
  diary: EntityTable<DiaryEntry, 'id'>
  weights: EntityTable<WeightEntry, 'date'>
  exercises: EntityTable<Exercise, 'id'>
  routines: EntityTable<Routine, 'id'>
  workouts: EntityTable<Workout, 'id'>
  settings: EntityTable<Settings, 'key'>
}

db.version(1).stores({
  foods: '++id, barcode, name, lastUsed, useCount, favourite',
  diary: '++id, date, [date+meal], foodId',
  weights: 'date',
  exercises: '++id, name, muscle',
  routines: '++id, order',
  workouts: '++id, date, status, routineId, startedAt',
  settings: 'key',
})

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('main')) ?? DEFAULT_SETTINGS
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings()
  await db.settings.put({ ...cur, ...patch, key: 'main' })
}
