import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSettings, saveSettings, type Settings as S } from '../db'
import { importData, shareBackup } from '../lib/backup'
import { r0 } from '../lib/util'
import { NumInput, toast } from '../components/ui'

export function Settings() {
  const settings = useLiveQuery(getSettings, [])
  const counts = useLiveQuery(async () => ({
    diary: await db.diary.count(), foods: await db.foods.count(), workouts: await db.workouts.count(), weights: await db.weights.count(),
  }), [])
  const [g, setG] = useState<S | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => { if (settings && !g) setG(settings) }, [settings, g])
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted) }, [])
  if (!settings || !g || !counts) return null

  const macroKcal = g.protein * 4 + g.carbs * 4 + g.fat * 9
  const dirty = JSON.stringify(g) !== JSON.stringify(settings)
  const set = (k: keyof S) => (v: number | null) => setG({ ...g, [k]: v ?? 0 })

  function fillCarbs() {
    // Fat at 25% of calories, carbs take what's left after protein and fat
    const fat = Math.round((g!.kcal * 0.25) / 9)
    const carbs = Math.max(0, Math.round((g!.kcal - g!.protein * 4 - fat * 9) / 4))
    setG({ ...g!, fat, carbs })
  }

  return (
    <>
      <h1>Settings</h1>

      <section className="panel">
        <div className="panel-head"><h2>Daily goals</h2></div>
        <div className="grid2">
          <label className="field"><span>Calories (kcal)</span><NumInput value={g.kcal} onChange={set('kcal')} decimal={false} /></label>
          <label className="field"><span>Protein (g)</span><NumInput value={g.protein} onChange={set('protein')} decimal={false} /></label>
          <label className="field"><span>Carbs (g)</span><NumInput value={g.carbs} onChange={set('carbs')} decimal={false} /></label>
          <label className="field"><span>Fat (g)</span><NumInput value={g.fat} onChange={set('fat')} decimal={false} /></label>
        </div>
        <p className="small muted" style={{ margin: '8px 0' }}>
          Your macros add up to {r0(macroKcal).toLocaleString('en-GB')} kcal
          {Math.abs(macroKcal - g.kcal) > 50 ? `, ${r0(Math.abs(macroKcal - g.kcal))} ${macroKcal > g.kcal ? 'over' : 'under'} your calorie goal.` : ', which matches your calorie goal.'}
        </p>
        <button className="btn sm" onClick={fillCarbs}>Set carbs and fat from calories and protein</button>
        <label className="field" style={{ marginTop: 12 }}><span>Goal weight (kg, optional)</span><NumInput value={g.goalKg ?? null} onChange={(v) => setG({ ...g, goalKg: v ?? undefined })} /></label>
        <button className="btn primary block" style={{ marginTop: 12 }} disabled={!dirty} onClick={async () => { await saveSettings(g); toast('Goals saved') }}>Save goals</button>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>Backup</h2></div>
        <p className="small" style={{ marginTop: 0 }}>
          Your data lives on this phone. Back up weekly: tap <b>Back up now</b>, then choose <b>Save to Files</b> and pick a folder in iCloud Drive.
        </p>
        <p className="small muted">
          {settings.lastBackupAt ? `Last backup ${new Date(settings.lastBackupAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'Not backed up yet.'}
          {' '}{counts.diary} diary entries, {counts.foods} foods, {counts.workouts} workouts, {counts.weights} weigh-ins.
        </p>
        <div className="grid2">
          <button className="btn primary" onClick={async () => {
            try { const r = await shareBackup(); if (r !== 'cancelled') toast('Backup made') } catch { toast('Backup failed. Try again') }
          }}>Back up now</button>
          <label className="btn">
            Restore a backup
            <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              if (!confirm('Restoring replaces everything in the app with the backup. Continue?')) return
              try { await importData(f); setG(null); toast('Backup restored') } catch (err) { alert((err as Error).message) }
            }} />
          </label>
        </div>
        {persisted === false && (
          <p className="small muted" style={{ marginTop: 8 }}>
            Tip: open this app from its Home Screen icon, not from Safari. The Home Screen app keeps its own storage, which iOS doesn’t clear.
          </p>
        )}
      </section>

      <section className="panel">
        <div className="panel-head"><h2>About</h2></div>
        <p className="small muted" style={{ margin: 0 }}>
          Food data from Open Food Facts, a free database built by volunteers. If a scanned product is missing or wrong, adding it yourself saves it for next time.
        </p>
      </section>
    </>
  )
}
