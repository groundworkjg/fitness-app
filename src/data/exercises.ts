import type { Exercise } from '../db'

type Seed = Omit<Exercise, 'id'>
const w = (name: string, muscle: string, equipment: string, increment = 2.5): Seed => ({
  name, muscle, equipment, kind: 'weight', increment,
})
const bw = (name: string, muscle: string): Seed => ({
  name, muscle, equipment: 'Bodyweight', kind: 'bodyweight', increment: 2.5,
})
const t = (name: string, muscle: string): Seed => ({
  name, muscle, equipment: 'Bodyweight', kind: 'time', increment: 0,
})

export const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Full body']

export const SEED_EXERCISES: Seed[] = [
  // Chest
  w('Bench press', 'Chest', 'Barbell'),
  w('Incline bench press', 'Chest', 'Barbell'),
  w('Dumbbell bench press', 'Chest', 'Dumbbell', 2),
  w('Incline dumbbell press', 'Chest', 'Dumbbell', 2),
  w('Machine chest press', 'Chest', 'Machine', 5),
  w('Cable fly', 'Chest', 'Cable', 2.5),
  w('Pec deck', 'Chest', 'Machine', 5),
  bw('Dips', 'Chest'),
  bw('Push-up', 'Chest'),
  // Back
  w('Deadlift', 'Back', 'Barbell', 5),
  w('Barbell row', 'Back', 'Barbell'),
  w('Dumbbell row', 'Back', 'Dumbbell', 2),
  w('Lat pulldown', 'Back', 'Cable', 5),
  w('Seated cable row', 'Back', 'Cable', 5),
  w('Chest-supported row', 'Back', 'Machine', 5),
  w('T-bar row', 'Back', 'Barbell'),
  w('Straight-arm pulldown', 'Back', 'Cable', 2.5),
  bw('Pull-up', 'Back'),
  bw('Chin-up', 'Back'),
  // Shoulders
  w('Overhead press', 'Shoulders', 'Barbell'),
  w('Dumbbell shoulder press', 'Shoulders', 'Dumbbell', 2),
  w('Machine shoulder press', 'Shoulders', 'Machine', 5),
  w('Lateral raise', 'Shoulders', 'Dumbbell', 1),
  w('Cable lateral raise', 'Shoulders', 'Cable', 1.25),
  w('Rear delt fly', 'Shoulders', 'Dumbbell', 1),
  w('Face pull', 'Shoulders', 'Cable', 2.5),
  w('Shrug', 'Back', 'Dumbbell', 2),
  // Arms
  w('Barbell curl', 'Biceps', 'Barbell'),
  w('Dumbbell curl', 'Biceps', 'Dumbbell', 1),
  w('Hammer curl', 'Biceps', 'Dumbbell', 1),
  w('Incline dumbbell curl', 'Biceps', 'Dumbbell', 1),
  w('Preacher curl', 'Biceps', 'Machine', 2.5),
  w('Cable curl', 'Biceps', 'Cable', 2.5),
  w('Triceps pushdown', 'Triceps', 'Cable', 2.5),
  w('Overhead triceps extension', 'Triceps', 'Cable', 2.5),
  w('Skull crusher', 'Triceps', 'EZ bar'),
  w('Close-grip bench press', 'Triceps', 'Barbell'),
  // Legs
  w('Back squat', 'Quads', 'Barbell', 5),
  w('Front squat', 'Quads', 'Barbell', 2.5),
  w('Hack squat', 'Quads', 'Machine', 5),
  w('Leg press', 'Quads', 'Machine', 10),
  w('Bulgarian split squat', 'Quads', 'Dumbbell', 2),
  w('Walking lunge', 'Quads', 'Dumbbell', 2),
  w('Leg extension', 'Quads', 'Machine', 5),
  w('Romanian deadlift', 'Hamstrings', 'Barbell', 5),
  w('Lying leg curl', 'Hamstrings', 'Machine', 5),
  w('Seated leg curl', 'Hamstrings', 'Machine', 5),
  w('Hip thrust', 'Glutes', 'Barbell', 5),
  w('Hip abduction', 'Glutes', 'Machine', 5),
  w('Standing calf raise', 'Calves', 'Machine', 5),
  w('Seated calf raise', 'Calves', 'Machine', 5),
  // Core
  w('Cable crunch', 'Core', 'Cable', 2.5),
  bw('Hanging leg raise', 'Core'),
  t('Plank', 'Core'),
  bw('Ab wheel rollout', 'Core'),
]

export const SEED_ROUTINES: { name: string; items: [string, number, number, number][] }[] = [
  // [exercise name, sets, repMin, repMax]
  {
    name: 'Push',
    items: [
      ['Bench press', 3, 6, 10],
      ['Incline dumbbell press', 3, 8, 12],
      ['Overhead press', 3, 6, 10],
      ['Lateral raise', 3, 12, 15],
      ['Triceps pushdown', 3, 10, 15],
    ],
  },
  {
    name: 'Pull',
    items: [
      ['Deadlift', 3, 3, 6],
      ['Lat pulldown', 3, 8, 12],
      ['Seated cable row', 3, 8, 12],
      ['Face pull', 3, 12, 15],
      ['Dumbbell curl', 3, 10, 15],
    ],
  },
  {
    name: 'Legs',
    items: [
      ['Back squat', 3, 5, 8],
      ['Romanian deadlift', 3, 8, 12],
      ['Leg press', 3, 10, 15],
      ['Lying leg curl', 3, 10, 15],
      ['Standing calf raise', 3, 10, 15],
    ],
  },
]
