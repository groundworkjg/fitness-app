import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSettings } from '../db'
import { addDays, e1rm, fmtKg, r0, r1, shortDate, sum, todayISO } from '../lib/util'
import { LineChart, ewma } from '../components/LineChart'
import { WeighIn } from './Today'
import { useExerciseMap } from './Train'

const RANGES = [
  { id: '1m', label: '1M', days: 30 },
  { id: '3m', label: '3M', days: 91 },
  { id: '1y', label: '1Y', days: 365 },
  { id: 'all', label: 'All', days: 100000 },
]

export function Progress() {
  const [range, setRange] = useState('3m')
  const [weighing, setWeighing] = useState(false)
  const [exId, setExId] = useState<number | null>(null)
  const settings = useLiveQuery(getSettings, [])
  const weights = useLiveQuery(() => db.weights.orderBy('date').toArray(), [])
  const days = RANGES.find((r) => r.id === range)!.days
  const from = addDays(todayISO(), -days)
  const diary = useLiveQuery(() => db.diary.where('date').aboveOrEqual(addDays(todayISO(), -13)).toArray(), [])
  const workouts = useLiveQuery(() => db.workouts.where('status').equals('done').sortBy('startedAt'), [])
  const exMap = useExerciseMap()

  const strengthIds = useMemo(() => {
    const counts = new Map<number, number>()
    for (const w of workouts ?? []) for (const e of w.exercises) if (e.sets.some((s) => s.done && (s.kg ?? 0) > 0)) counts.set(e.exerciseId, (counts.get(e.exerciseId) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  }, [workouts])

  if (!settings || !weights || !diary || !workouts || !exMap) return null

  // Weight
  const allTrend = ewma(weights.map((w) => w.kg))
  const idx = weights.findIndex((w) => w.date >= from)
  const shown = idx < 0 ? [] : weights.slice(idx)
  const shownTrend = idx < 0 ? [] : allTrend.slice(idx)
  const change = shownTrend.length > 1 ? shownTrend[shownTrend.length - 1] - shownTrend[0] : 0
  const weeks = shown.length > 1 ? Math.max(1, (+new Date(shown[shown.length - 1].date) - +new Date(shown[0].date)) / (7 * 864e5)) : 1

  // Calories, last 14 days
  const cal = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(todayISO(), i - 13)
    const t = sum(diary.filter((e) => e.date === d).map((e) => e.n))
    return { x: d, y: r0(t.kcal), p: t.protein }
  })
  const logged = cal.filter((c) => c.y > 0)
  const avgKcal = logged.length ? logged.reduce((a, c) => a + c.y, 0) / logged.length : 0
  const avgP = logged.length ? logged.reduce((a, c) => a + c.p, 0) / logged.length : 0

  // Strength
  const sel = exId ?? strengthIds[0] ?? null
  const strength = sel == null ? [] : workouts.flatMap((w) => {
    const e = w.exercises.find((x) => x.exerciseId === sel)
    if (!e) return []
    let best = 0, bestSet = ''
    let top = 0
    for (const s of e.sets) {
      if (!s.done || s.warmup || !s.reps) continue
      const v = e1rm(s.kg ?? 0, s.reps)
      if (v > best) { best = v; bestSet = `${fmtKg(s.kg)} kg × ${s.reps}` }
      top = Math.max(top, s.kg ?? 0)
    }
    return best ? [{ x: w.date, y: best, label: `est. max ${r0(best)} kg (best set ${bestSet})`, top }] : []
  })
  const bestE = strength.reduce((a, s) => Math.max(a, s.y), 0)
  const bestTop = strength.reduce((a, s) => Math.max(a, s.top), 0)

  return (
    <>
      <h1>Progress</h1>

      <section className="panel" aria-label="Body weight">
        <div className="panel-head">
          <h2>Body weight</h2>
          <button className="btn sm" onClick={() => setWeighing(true)}>Log weight</button>
        </div>
        <div className="seg" role="group" aria-label="Time range" style={{ marginBottom: 8 }}>
          {RANGES.map((r) => <button key={r.id} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>)}
        </div>
        {shown.length ? (
          <>
            <LineChart points={shown.map((w) => ({ x: w.date, y: w.kg }))} trend={shownTrend} target={settings.goalKg} unit="kg" fmtX={shortDate} color="var(--fat)" />
            <div className="statline">
              <div><div className="v">{r1(shownTrend[shownTrend.length - 1])}</div><div className="l">Trend weight, kg</div></div>
              <div><div className="v">{change > 0 ? '+' : ''}{r1(change)}</div><div className="l">Change, kg</div></div>
              <div><div className="v">{change > 0 ? '+' : ''}{r1(change / weeks)}</div><div className="l">Per week, kg</div></div>
            </div>
            <p className="small muted" style={{ marginTop: 8 }}>Dots are daily weigh-ins; the line is your smoothed trend{settings.goalKg ? ', dashed line is your goal' : ''}.</p>
          </>
        ) : (
          <div className="empty"><p>Log your weight a few mornings a week and your trend appears here.</p></div>
        )}
      </section>

      <section className="panel" aria-label="Calories">
        <div className="panel-head"><h2>Calories, last 14 days</h2></div>
        {logged.length ? (
          <>
            <LineChart bars points={cal.map((c) => ({ x: c.x, y: c.y, label: `${c.y.toLocaleString('en-GB')} kcal, ${r0(c.p)} g protein` }))} target={settings.kcal} unit="kcal" fmtX={shortDate} color="var(--ink)" height={160} />
            <div className="statline">
              <div><div className="v">{r0(avgKcal).toLocaleString('en-GB')}</div><div className="l">Average kcal</div></div>
              <div><div className="v">{r0(avgP)}</div><div className="l">Average protein, g</div></div>
              <div><div className="v">{logged.length}/14</div><div className="l">Days logged</div></div>
            </div>
          </>
        ) : (
          <div className="empty"><p>Your daily calories show here once you start logging food.</p></div>
        )}
      </section>

      <section className="panel" aria-label="Strength">
        <div className="panel-head"><h2>Strength</h2></div>
        {strengthIds.length ? (
          <>
            <select className="input" value={sel ?? ''} onChange={(e) => setExId(Number(e.target.value))} aria-label="Exercise">
              {strengthIds.map((id) => <option key={id} value={id}>{exMap.get(id)?.name}</option>)}
            </select>
            <div style={{ marginTop: 8 }}>
              <LineChart points={strength} unit="kg" fmtX={shortDate} color="var(--protein)" />
            </div>
            <div className="statline">
              <div><div className="v">{r0(bestE)}</div><div className="l">Best est. max, kg</div></div>
              <div><div className="v">{fmtKg(bestTop)}</div><div className="l">Heaviest set, kg</div></div>
              <div><div className="v">{strength.length}</div><div className="l">Sessions</div></div>
            </div>
            <p className="small muted" style={{ marginTop: 8 }}>Estimated max is the most you could lift once, worked out from your best set each session. It lets heavy triples and lighter sets of ten be compared on one line.</p>
          </>
        ) : (
          <div className="empty"><p>Finish a workout and your strength for each lift is charted here.</p></div>
        )}
      </section>

      {weighing && <WeighIn date={todayISO()} current={weights.find((w) => w.date === todayISO())?.kg} onClose={() => setWeighing(false)} />}
    </>
  )
}
