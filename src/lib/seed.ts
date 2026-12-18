import { db } from '../db'
import { SEED_EXERCISES, SEED_ROUTINES } from '../data/exercises'

let running: Promise<void> | null = null
export function seedIfEmpty() {
  running ??= doSeed()
  return running
}

async function doSeed() {
  const n = await db.exercises.count()
  if (n > 0) return
  await db.transaction('rw', db.exercises, db.routines, async () => {
    await db.exercises.bulkAdd(SEED_EXERCISES)
    const all = await db.exercises.toArray()
    const byName = new Map(all.map((e) => [e.name, e.id!]))
    let order = 0
    for (const r of SEED_ROUTINES) {
      await db.routines.add({
        name: r.name,
        order: order++,
        items: r.items.map(([name, sets, repMin, repMax]) => ({
          exerciseId: byName.get(name)!,
          sets,
          repMin,
          repMax,
          restSec: repMax <= 8 ? 180 : 90,
        })),
      })
    }
  })
}
