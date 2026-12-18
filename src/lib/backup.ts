import { db, saveSettings } from '../db'
import { todayISO } from './util'

const TABLES = ['foods', 'diary', 'weights', 'exercises', 'routines', 'workouts', 'settings'] as const

export async function exportData(): Promise<Blob> {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return new Blob([JSON.stringify({ app: 'plates', version: 1, exportedAt: new Date().toISOString(), data })], {
    type: 'application/json',
  })
}

/** Opens the iOS share sheet so the file can be saved to iCloud Drive (Save to Files). */
export async function shareBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await exportData()
  const name = `plates-backup-${todayISO()}.json`
  const file = new File([blob], name, { type: 'application/json' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name })
      await saveSettings({ lastBackupAt: Date.now() })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
      throw e
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  await saveSettings({ lastBackupAt: Date.now() })
  return 'downloaded'
}

export async function importData(file: File) {
  const j = JSON.parse(await file.text())
  if (j.app !== 'plates' || !j.data) throw new Error('This file is not a Plates backup')
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      if (Array.isArray(j.data[t])) await db.table(t).bulkAdd(j.data[t])
    }
  })
}
