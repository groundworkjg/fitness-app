import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Exercise, type Routine, type RoutineItem, type Workout, type WorkoutExercise } from '../db'
import { bestSet, lastSessionFor, newSetsFor, prsIn, startWorkout, suggest, volume, type PR, type Suggestion } from '../lib/training'
import { MUSCLES } from '../data/exercises'
import { fmtDuration, fmtKg, shortDate, r0 } from '../lib/util'
import { Icon, NumInput, Sheet, toast } from '../components/ui'

export function Train() {
  const active = useLiveQuery(async () => (await db.workouts.where('status').equals('active').first()) ?? null, [])
  const routines = useLiveQuery(() => db.routines.orderBy('order').toArray(), [])
  const history = useLiveQuery(() => db.workouts.where('status').equals('done').reverse().sortBy('startedAt'), [])
  const exMap = useExerciseMap()
  const [editRoutine, setEditRoutine] = useState<Routine | 'new' | null>(null)
  const [viewing, setViewing] = useState<Workout | null>(null)
  const [summary, setSummary] = useState<{ w: Workout; prs: PR[] } | null>(null)

  if (active === undefined || !routines || !history || !exMap) return null
  if (active) return <ActiveWorkout workout={active} exMap={exMap} onFinished={(w, prs) => setSummary({ w, prs })} />

  return (
    <>
      <h1>Train</h1>
      <section className="panel">
        <div className="panel-head"><h2>Routines</h2><button className="btn ghost sm" onClick={() => setEditRoutine('new')}><Icon.plus /> New</button></div>
        <ul className="list">
          {routines.map((r) => (
            <li key={r.id} className="item" style={{ cursor: 'default' }}>
              <button className="grow" style={{ border: 0, background: 'none', textAlign: 'left', padding: 0 }} onClick={() => setEditRoutine(r)}>
                <div className="title">{r.name}</div>
                <div className="sub">{r.items.map((i) => exMap.get(i.exerciseId)?.name).filter(Boolean).join(', ')}</div>
                {r.lastDone && <div className="sub">Last done {shortDate(new Date(r.lastDone).toISOString().slice(0, 10))}</div>}
              </button>
              <button className="btn primary sm" onClick={() => startWorkout(r)}>Start</button>
            </li>
          ))}
        </ul>
        {!routines.length && <p className="small muted">Make a routine for each training day, such as Push, Pull and Legs.</p>}
        <button className="btn block" style={{ marginTop: 8 }} onClick={() => startWorkout()}>Start an empty workout</button>
      </section>

      <section className="panel">
        <div className="panel-head"><h2>History</h2><span className="small muted">{history.length} workouts</span></div>
        {history.length ? (
          <ul className="list">
            {history.slice(0, 30).map((w) => (
              <li key={w.id}>
                <button className="item" onClick={() => setViewing(w)}>
                  <div className="grow">
                    <div className="title">{w.name}</div>
                    <div className="sub">{shortDate(w.date)} · {w.exercises.length} exercises · {fmtDuration((w.finishedAt ?? w.startedAt) - w.startedAt)}</div>
                  </div>
                  <div className="small muted num" style={{ fontSize: 16 }}>{r0(volume(w)).toLocaleString('en-GB')} kg</div>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">Finished workouts show up here with their total volume.</p>
        )}
      </section>

      {editRoutine && <RoutineEditor routine={editRoutine === 'new' ? null : editRoutine} exMap={exMap} onClose={() => setEditRoutine(null)} />}
      {viewing && <WorkoutDetail w={viewing} exMap={exMap} onClose={() => setViewing(null)} />}
      {summary && <Summary {...summary} exMap={exMap} onClose={() => setSummary(null)} />}
    </>
  )
}

export function useExerciseMap() {
  return useLiveQuery(async () => new Map((await db.exercises.toArray()).map((e) => [e.id!, e])), [])
}

// ---------- Active workout ----------

function ActiveWorkout({ workout, exMap, onFinished }: { workout: Workout; exMap: Map<number, Exercise>; onFinished: (w: Workout, prs: PR[]) => void }) {
  const [now, setNow] = useState(Date.now())
  const [picking, setPicking] = useState(false)
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null)
  const [prev, setPrev] = useState<Map<number, WorkoutExercise | null>>(new Map())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])

  // Load last session for each exercise
  const ids = workout.exercises.map((e) => e.exerciseId).join(',')
  useEffect(() => {
    let live = true
    ;(async () => {
      const m = new Map<number, WorkoutExercise | null>()
      for (const e of workout.exercises) m.set(e.exerciseId, (await lastSessionFor(e.exerciseId, workout.id))?.ex ?? null)
      if (live) setPrev(m)
    })()
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  // Rest timer end
  useEffect(() => {
    if (rest && now >= rest.until) { beep(); setRest(null) }
  }, [now, rest])

  // Edits read the latest copy from the database first, so quick taps never overwrite each other
  const mutate = (fn: (exs: WorkoutExercise[]) => WorkoutExercise[]) =>
    db.transaction('rw', db.workouts, async () => {
      const cur = await db.workouts.get(workout.id!)
      if (cur) await db.workouts.update(workout.id!, { exercises: fn(cur.exercises) })
    })
  const patchEx = (i: number, p: (e: WorkoutExercise) => Partial<WorkoutExercise>) =>
    mutate((exs) => exs.map((e, j) => (j === i ? { ...e, ...p(e) } : e)))

  async function finish() {
    const doneSets = workout.exercises.flatMap((e) => e.sets.filter((s) => s.done))
    if (!doneSets.length) {
      if (confirm('No sets are ticked off. Discard this workout?')) await db.workouts.delete(workout.id!)
      return
    }
    // Drop unticked sets and empty exercises
    const exercises = workout.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length)
    const w: Workout = { ...workout, exercises, status: 'done', finishedAt: Date.now() }
    await db.workouts.put(w)
    if (w.routineId) await db.routines.update(w.routineId, { lastDone: Date.now() })
    onFinished(w, await prsIn(w))
  }

  return (
    <>
      <div className="topbar">
        <div>
          <input className="input" style={{ fontFamily: 'var(--cond)', fontWeight: 700, fontSize: 28, background: 'transparent', border: 0, padding: 0, marginTop: 8 }}
            value={workout.name} onChange={(e) => db.workouts.update(workout.id!, { name: e.target.value })} aria-label="Workout name" />
          <div className="small muted num" style={{ fontSize: 15 }}>{fmtClock(now - workout.startedAt)}</div>
        </div>
        <button className="btn primary" onClick={finish}>Finish</button>
      </div>

      <div style={{ marginTop: 12 }}>
        {workout.exercises.map((we, i) => {
          const ex = exMap.get(we.exerciseId)
          if (!ex) return null
          const p = prev.get(we.exerciseId) ?? null
          return (
            <ExerciseCard key={i + '-' + we.exerciseId} we={we} ex={ex} prev={p} sug={suggest(p, ex, we.repMin, we.repMax)}
              onChange={(patch) => patchEx(i, patch)}
              onRemove={() => mutate((exs) => exs.filter((_, j) => j !== i))}
              onMoveUp={i > 0 ? () => mutate((exs) => { const a = [...exs];[a[i - 1], a[i]] = [a[i], a[i - 1]]; return a }) : undefined}
              onSetDone={() => setRest({ until: Date.now() + we.restSec * 1000, total: we.restSec })}
            />
          )
        })}
      </div>
      <button className="btn block" onClick={() => setPicking(true)}><Icon.plus /> Add exercise</button>
      <button className="btn ghost danger block" style={{ marginTop: 8 }} onClick={async () => { if (confirm('Discard this workout? Nothing from it will be saved.')) await db.workouts.delete(workout.id!) }}>Discard workout</button>

      {rest && (
        <div className="restbar" role="timer" aria-label="Rest timer">
          <div>
            <span className="small" style={{ opacity: 0.8 }}>Rest</span>
            <span className="t grow">{fmtClock(Math.max(0, rest.until - now))}</span>
            <button className="btn sm" onClick={() => setRest({ ...rest, until: rest.until - 15000 })}>−15s</button>
            <button className="btn sm" onClick={() => setRest({ ...rest, until: rest.until + 15000, total: rest.total + 15 })}>+15s</button>
            <button className="btn sm" onClick={() => setRest(null)}>Skip</button>
            <div className="fill" style={{ width: `${(100 * Math.max(0, rest.until - now)) / (rest.total * 1000)}%` }} />
          </div>
        </div>
      )}

      {picking && (
        <ExercisePicker onClose={() => setPicking(false)} onPick={async (ex) => {
          setPicking(false)
          const last = await lastSessionFor(ex.id!)
          const s = suggest(last?.ex ?? null, ex, 8, 12)
          const n = Math.max(3, last?.ex.sets.filter((x) => !x.warmup).length ?? 3)
          mutate((exs) => [...exs, { exerciseId: ex.id!, repMin: 8, repMax: 12, restSec: 120, sets: newSetsFor(ex, n, s.kg) }])
        }} />
      )}
    </>
  )
}

function ExerciseCard({
  we, ex, prev, sug, onChange, onRemove, onMoveUp, onSetDone,
}: {
  we: WorkoutExercise; ex: Exercise; prev: WorkoutExercise | null; sug: Suggestion
  onChange: (p: (e: WorkoutExercise) => Partial<WorkoutExercise>) => void; onRemove: () => void; onMoveUp?: () => void; onSetDone: () => void
}) {
  const [menu, setMenu] = useState(false)
  const prevWork = prev?.sets.filter((s) => s.done) ?? []
  const isTime = ex.kind === 'time'
  type S = WorkoutExercise['sets'][number]
  const setSet = (i: number, p: Partial<S> | ((s: S) => Partial<S>)) =>
    onChange((e) => ({ sets: e.sets.map((s, j) => (j === i ? { ...s, ...(typeof p === 'function' ? p(s) : p) } : s)) }))

  return (
    <section className="ex-card" aria-label={ex.name}>
      <div className="spread">
        <div className="grow">
          <h2>{ex.name}</h2>
          <div className="small muted">{isTime ? 'Hold for time' : `${we.repMin}–${we.repMax} reps`} · rest {Math.round(we.restSec / 60 * 10) / 10} min</div>
        </div>
        <button className="iconbtn" aria-label="Exercise options" onClick={() => setMenu(!menu)}><Icon.more /></button>
      </div>
      {menu && (
        <div className="row wrap" style={{ margin: '6px 0' }}>
          {onMoveUp && <button className="btn sm" onClick={() => { onMoveUp(); setMenu(false) }}>Move up</button>}
          <label className="row small">Reps
            <NumInput className="input" value={we.repMin} onChange={(v) => v && onChange(() => ({ repMin: v }))} decimal={false} ariaLabel="Minimum reps" />
            –
            <NumInput className="input" value={we.repMax} onChange={(v) => v && onChange(() => ({ repMax: v }))} decimal={false} ariaLabel="Maximum reps" />
          </label>
          <label className="row small">Rest (s)
            <NumInput className="input" value={we.restSec} onChange={(v) => v && onChange(() => ({ restSec: v }))} decimal={false} ariaLabel="Rest seconds" />
          </label>
          <button className="btn sm danger" onClick={onRemove}>Remove exercise</button>
        </div>
      )}
      {!isTime && (
        <div className={'hint' + (sug.kind === 'up' ? ' up' : '')}>
          {sug.kind !== 'first' && sug.kg != null ? <><b>Target {fmtKg(sug.kg)} kg × {sug.reps}</b>. {sug.reason}</> : sug.reason}
        </div>
      )}
      <table className="sets">
        <thead>
          <tr><th>Set</th><th>Last time</th>{isTime ? <th>Seconds</th> : <><th>kg</th><th>Reps</th></>}<th><span className="sr-only">Done</span></th></tr>
        </thead>
        <tbody>
          {we.sets.map((s, i) => {
            const p = prevWork[i]
            return (
              <tr key={i} className={s.done ? 'done' : ''}>
                <td className="n">
                  <button style={{ border: 0, background: 'none', padding: 0, color: 'inherit', font: 'inherit' }}
                    aria-label={s.warmup ? 'Warm-up set. Tap to make it a working set' : 'Working set. Tap to mark as warm-up'}
                    onClick={() => setSet(i, { warmup: !s.warmup })}>
                    {s.warmup ? <span className="warm">W</span> : i + 1 - we.sets.slice(0, i).filter((x) => x.warmup).length}
                  </button>
                </td>
                <td className="prev">{p ? (isTime ? `${p.secs ?? '–'}s` : `${fmtKg(p.kg)}×${p.reps ?? '–'}`) : '–'}</td>
                {isTime ? (
                  <td><NumInput className="" value={s.secs ?? null} onChange={(v) => setSet(i, { secs: v })} decimal={false} placeholder={p?.secs ? String(p.secs) : '60'} ariaLabel={`Set ${i + 1} seconds`} /></td>
                ) : (
                  <>
                    <td><NumInput className="" value={s.kg} onChange={(v) => setSet(i, { kg: v })} placeholder={sug.kg != null ? fmtKg(sug.kg) : p ? fmtKg(p.kg) : '0'} ariaLabel={`Set ${i + 1} kilograms`} /></td>
                    <td><NumInput className="" value={s.reps} onChange={(v) => setSet(i, { reps: v })} decimal={false} placeholder={String(s.warmup ? 5 : sug.reps)} ariaLabel={`Set ${i + 1} reps`} /></td>
                  </>
                )}
                <td>
                  <button className="tick" aria-pressed={s.done} aria-label={`Set ${i + 1} done`} onClick={() => {
                    const done = !s.done
                    // Fill blanks from the target when ticking an empty row
                    setSet(i, (cur) => {
                      const fill: Partial<S> = { done }
                      if (done && !isTime) {
                        if (cur.kg == null) fill.kg = sug.kg ?? p?.kg ?? 0
                        if (cur.reps == null) fill.reps = cur.warmup ? 5 : sug.reps
                      }
                      if (done && isTime && cur.secs == null) fill.secs = p?.secs ?? 60
                      return fill
                    })
                    if (done && !s.warmup) onSetDone()
                  }}><Icon.check /></button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="row">
        <button className="btn ghost sm" onClick={() => {
          onChange((e) => ({ sets: [...e.sets, { kg: e.sets[e.sets.length - 1]?.kg ?? null, reps: null, secs: null, done: false }] }))
        }}><Icon.plus /> Add set</button>
        {we.sets.length > 1 && (
          <button className="btn ghost sm muted" onClick={() => onChange((e) => ({ sets: e.sets.slice(0, -1) }))}>Remove last set</button>
        )}
      </div>
    </section>
  )
}

// ---------- Pickers and editors ----------

export function ExercisePicker({ onPick, onClose }: { onPick: (e: Exercise) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState('')
  const [creating, setCreating] = useState(false)
  const all = useLiveQuery(() => db.exercises.orderBy('name').toArray(), [])
  const list = useMemo(() => (all ?? []).filter((e) => (!muscle || e.muscle === muscle) && e.name.toLowerCase().includes(q.toLowerCase())), [all, q, muscle])
  if (creating) return <NewExercise name={q} onClose={() => setCreating(false)} onSaved={onPick} />
  return (
    <Sheet title="Add exercise" onClose={onClose} full>
      <div className="stack">
        <input className="input" type="search" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={muscle} onChange={(e) => setMuscle(e.target.value)} aria-label="Muscle group">
          <option value="">All muscle groups</option>
          {MUSCLES.map((m) => <option key={m}>{m}</option>)}
        </select>
        <div className="panel">
          <ul className="list">
            {list.map((e) => (
              <li key={e.id}><button className="item" onClick={() => onPick(e)}>
                <div className="grow"><div className="title">{e.name}</div><div className="sub">{e.muscle} · {e.equipment}</div></div>
              </button></li>
            ))}
          </ul>
          {!list.length && <p className="small muted">No exercise by that name yet.</p>}
        </div>
        <button className="btn block" onClick={() => setCreating(true)}><Icon.plus /> Create {q ? `“${q}”` : 'an exercise'}</button>
      </div>
    </Sheet>
  )
}

function NewExercise({ name: n0, onClose, onSaved }: { name: string; onClose: () => void; onSaved: (e: Exercise) => void }) {
  const [name, setName] = useState(n0)
  const [muscle, setMuscle] = useState('Chest')
  const [equipment, setEquipment] = useState('Machine')
  const [kind, setKind] = useState<Exercise['kind']>('weight')
  const [increment, setIncrement] = useState<number | null>(2.5)
  return (
    <Sheet title="New exercise" onClose={onClose} right={
      <button className="btn primary sm" disabled={!name.trim()} onClick={async () => {
        const e: Exercise = { name: name.trim(), muscle, equipment, kind, increment: increment ?? 2.5, custom: 1 }
        e.id = (await db.exercises.add(e)) as number
        onSaved(e)
      }}>Save</button>
    }>
      <div className="stack">
        <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div className="grid2">
          <label className="field"><span>Muscle group</span>
            <select className="input" value={muscle} onChange={(e) => setMuscle(e.target.value)}>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
          </label>
          <label className="field"><span>Equipment</span>
            <select className="input" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
              {['Barbell', 'Dumbbell', 'Machine', 'Cable', 'EZ bar', 'Kettlebell', 'Bodyweight', 'Other'].map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
        </div>
        <div className="seg">
          <button aria-pressed={kind === 'weight'} onClick={() => setKind('weight')}>Weight × reps</button>
          <button aria-pressed={kind === 'bodyweight'} onClick={() => setKind('bodyweight')}>Bodyweight</button>
          <button aria-pressed={kind === 'time'} onClick={() => setKind('time')}>Timed</button>
        </div>
        {kind !== 'time' && (
          <label className="field"><span>Weight to add when you progress (kg)</span><NumInput value={increment} onChange={setIncrement} /></label>
        )}
      </div>
    </Sheet>
  )
}

function RoutineEditor({ routine, exMap, onClose }: { routine: Routine | null; exMap: Map<number, Exercise>; onClose: () => void }) {
  const [name, setName] = useState(routine?.name ?? '')
  const [items, setItems] = useState<RoutineItem[]>(routine?.items ?? [])
  const [picking, setPicking] = useState(false)
  const patch = (i: number, p: Partial<RoutineItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)))
  async function save() {
    if (routine?.id) await db.routines.update(routine.id, { name: name.trim(), items })
    else await db.routines.add({ name: name.trim(), items, order: await db.routines.count() })
    toast('Routine saved')
    onClose()
  }
  return (
    <Sheet title={routine ? 'Edit routine' : 'New routine'} onClose={onClose} full right={<button className="btn primary sm" disabled={!name.trim() || !items.length} onClick={save}>Save</button>}>
      <div className="stack">
        <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Upper A" /></label>
        {items.map((it, i) => (
          <div className="panel" key={i}>
            <div className="spread">
              <h3 className="grow">{exMap.get(it.exerciseId)?.name ?? 'Unknown exercise'}</h3>
              {i > 0 && <button className="btn ghost sm" onClick={() => { const a = [...items];[a[i - 1], a[i]] = [a[i], a[i - 1]]; setItems(a) }}>Move up</button>}
              <button className="iconbtn" aria-label="Remove" onClick={() => setItems(items.filter((_, j) => j !== i))}><Icon.x /></button>
            </div>
            <div className="grid4" style={{ marginTop: 6 }}>
              <label className="field"><span>Sets</span><NumInput value={it.sets} onChange={(v) => v && patch(i, { sets: v })} decimal={false} /></label>
              <label className="field"><span>Min reps</span><NumInput value={it.repMin} onChange={(v) => v && patch(i, { repMin: v })} decimal={false} /></label>
              <label className="field"><span>Max reps</span><NumInput value={it.repMax} onChange={(v) => v && patch(i, { repMax: v })} decimal={false} /></label>
              <label className="field"><span>Rest (s)</span><NumInput value={it.restSec} onChange={(v) => v && patch(i, { restSec: v })} decimal={false} /></label>
            </div>
          </div>
        ))}
        <button className="btn block" onClick={() => setPicking(true)}><Icon.plus /> Add exercise</button>
        <p className="small muted">The app works within each rep range: once you hit the top of the range on every set, it tells you to add weight next time.</p>
        {routine?.id && (
          <button className="btn danger block" onClick={async () => { if (confirm(`Delete the ${routine.name} routine? Past workouts are kept.`)) { await db.routines.delete(routine.id!); onClose() } }}>Delete routine</button>
        )}
      </div>
      {picking && <ExercisePicker onClose={() => setPicking(false)} onPick={(e) => {
        setItems([...items, { exerciseId: e.id!, sets: 3, repMin: 8, repMax: 12, restSec: 120 }]); setPicking(false)
      }} />}
    </Sheet>
  )
}

function WorkoutDetail({ w, exMap, onClose }: { w: Workout; exMap: Map<number, Exercise>; onClose: () => void }) {
  return (
    <Sheet title={w.name} onClose={onClose} full>
      <p className="muted small">{shortDate(w.date)} · {fmtDuration((w.finishedAt ?? w.startedAt) - w.startedAt)} · {r0(volume(w)).toLocaleString('en-GB')} kg total volume</p>
      {w.exercises.map((e, i) => {
        const ex = exMap.get(e.exerciseId)
        const b = bestSet(e.sets)
        return (
          <div className="panel" key={i}>
            <div className="spread"><h3>{ex?.name}</h3>{b && b.kg > 0 && <span className="small muted">est. max {r0(b.e)} kg</span>}</div>
            <div className="small num" style={{ fontSize: 17, marginTop: 4 }}>
              {e.sets.map((s, j) => <span key={j} style={{ marginRight: 12, color: s.warmup ? 'var(--muted)' : undefined }}>{ex?.kind === 'time' ? `${s.secs}s` : `${fmtKg(s.kg)}×${s.reps}`}</span>)}
            </div>
          </div>
        )
      })}
      <button className="btn danger block" onClick={async () => { if (confirm('Delete this workout from your history?')) { await db.workouts.delete(w.id!); onClose() } }}>Delete workout</button>
    </Sheet>
  )
}

function Summary({ w, prs, exMap, onClose }: { w: Workout; prs: PR[]; exMap: Map<number, Exercise>; onClose: () => void }) {
  const sets = w.exercises.reduce((a, e) => a + e.sets.filter((s) => !s.warmup).length, 0)
  return (
    <Sheet title="Workout saved" onClose={onClose}>
      <div className="statline">
        <div><div className="v">{fmtDuration((w.finishedAt ?? 0) - w.startedAt)}</div><div className="l">Time</div></div>
        <div><div className="v">{sets}</div><div className="l">Working sets</div></div>
        <div><div className="v">{r0(volume(w)).toLocaleString('en-GB')}</div><div className="l">kg lifted</div></div>
      </div>
      {prs.length > 0 && (
        <div className="panel" style={{ marginTop: 14 }}>
          <h2 style={{ marginBottom: 6 }}>New personal bests</h2>
          <ul className="list">
            {prs.map((p, i) => (
              <li key={i} className="item"><span className="chip good">PB</span><div className="grow"><div className="title">{exMap.get(p.exerciseId)?.name}</div><div className="sub">{p.detail}</div></div></li>
            ))}
          </ul>
        </div>
      )}
      <button className="btn primary block" style={{ marginTop: 14 }} onClick={onClose}>Done</button>
    </Sheet>
  )
}

function fmtClock(ms: number) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

let ctx: AudioContext | null = null
function beep() {
  try {
    ctx ??= new AudioContext()
    const play = (t: number) => {
      const o = ctx!.createOscillator(); const g = ctx!.createGain()
      o.frequency.value = 880; o.connect(g); g.connect(ctx!.destination)
      g.gain.setValueAtTime(0.25, ctx!.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, ctx!.currentTime + t + 0.25)
      o.start(ctx!.currentTime + t); o.stop(ctx!.currentTime + t + 0.26)
    }
    play(0); play(0.35)
  } catch { /* sound unavailable */ }
  navigator.vibrate?.(300)
}
// Unlock audio on first touch (iOS needs a user gesture)
if (typeof window !== 'undefined') {
  window.addEventListener('touchend', () => { try { ctx ??= new AudioContext(); ctx.resume() } catch { /* ignore */ } }, { once: true })
}
