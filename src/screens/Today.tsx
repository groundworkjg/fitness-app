import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSettings, MEALS, type DiaryEntry, type Meal } from '../db'
import { addDays, dayLabel, r0, sum, todayISO } from '../lib/util'
import { Barbell } from '../components/Barbell'
import { Icon, NumInput, Sheet, toast } from '../components/ui'
import { AddFood, FoodAmount } from './food'

export function Today({ onBackup }: { onBackup: () => void }) {
  const [date, setDate] = useState(todayISO())
  const [adding, setAdding] = useState<Meal | null>(null)
  const [editing, setEditing] = useState<DiaryEntry | null>(null)
  const [weighing, setWeighing] = useState(false)
  const settings = useLiveQuery(getSettings, [])
  const entries = useLiveQuery(() => db.diary.where('date').equals(date).sortBy('createdAt'), [date])
  const weight = useLiveQuery(() => db.weights.get(date), [date])
  const editFood = useLiveQuery(async () => (editing?.foodId ? db.foods.get(editing.foodId) : undefined), [editing])

  if (!settings || !entries) return null
  const total = sum(entries.map((e) => e.n))
  const left = settings.kcal - total.kcal
  const backupDue = !settings.lastBackupAt || Date.now() - settings.lastBackupAt > 7 * 864e5
  const hasAnyData = entries.length > 0

  async function copyYesterday(meal: Meal) {
    const prev = await db.diary.where('[date+meal]').equals([addDays(date, -1), meal]).toArray()
    if (!prev.length) { toast('Nothing logged for that meal yesterday'); return }
    await db.diary.bulkAdd(prev.map(({ id: _id, ...e }) => ({ ...e, date, createdAt: Date.now() })))
    toast(`Copied ${prev.length} item${prev.length > 1 ? 's' : ''} from yesterday`)
  }

  return (
    <>
      <div className="topbar">
        <h1>{dayLabel(date)}</h1>
        <div className="daynav">
          <button className="iconbtn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon.chevL /></button>
          {date !== todayISO() && <button className="btn ghost sm" onClick={() => setDate(todayISO())}>Today</button>}
          <button className="iconbtn" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}><Icon.chevR /></button>
        </div>
      </div>

      {backupDue && hasAnyData && (
        <div className="banner">
          <span className="grow">{settings.lastBackupAt ? 'Your last backup was over a week ago.' : 'Your data is only on this phone so far.'}</span>
          <button className="btn sm" onClick={onBackup}>Back up</button>
        </div>
      )}

      <section className="panel" aria-label="Calories and macros">
        <div className="hero">
          <div>
            <div className={'big' + (left < 0 ? ' over' : '')}>{r0(Math.abs(left)).toLocaleString('en-GB')}</div>
            <div className="small muted">{left < 0 ? 'kcal over' : 'kcal left'}</div>
          </div>
          <div className="eq">
            <div>Goal <b>{settings.kcal.toLocaleString('en-GB')}</b></div>
            <div>Eaten <b>{r0(total.kcal).toLocaleString('en-GB')}</b></div>
          </div>
        </div>
        <Barbell eaten={total} goal={settings} />
        <div className="macro-key">
          <div style={{ ['--c' as string]: 'var(--protein)' }}><div className="v">{r0(total.protein)}<span className="muted small"> / {settings.protein} g</span></div><div className="l">Protein</div></div>
          <div style={{ ['--c' as string]: 'var(--carbs)' }}><div className="v">{r0(total.carbs)}<span className="muted small"> / {settings.carbs} g</span></div><div className="l">Carbs</div></div>
          <div style={{ ['--c' as string]: 'var(--fat)' }}><div className="v">{r0(total.fat)}<span className="muted small"> / {settings.fat} g</span></div><div className="l">Fat</div></div>
        </div>
      </section>

      {MEALS.map((m) => {
        const list = entries.filter((e) => e.meal === m.id)
        const kc = list.reduce((a, e) => a + e.n.kcal, 0)
        return (
          <section className="panel" key={m.id} aria-label={m.label}>
            <div className="meal-head">
              <h2>{m.label}</h2>
              {list.length > 0 && <span className="kc">{r0(kc)} kcal</span>}
            </div>
            <ul className="list">
              {list.map((e) => (
                <li key={e.id}>
                  <button className="item" onClick={() => setEditing(e)}>
                    <div className="grow">
                      <div className="title">{e.name}</div>
                      <div className="sub">{e.grams ? [e.brand, e.amountLabel].filter(Boolean).join(', ') : `P ${r0(e.n.protein)} · C ${r0(e.n.carbs)} · F ${r0(e.n.fat)}`}</div>
                    </div>
                    <div className="kcal">{r0(e.n.kcal)}</div>
                  </button>
                </li>
              ))}
            </ul>
            <div className="row" style={{ marginTop: 4 }}>
              <button className="btn ghost add-line" onClick={() => setAdding(m.id)}><Icon.plus /> Add food</button>
              {list.length === 0 && <button className="btn ghost add-line small" onClick={() => copyYesterday(m.id)}>Copy yesterday</button>}
            </div>
          </section>
        )
      })}

      <section className="panel">
        <div className="spread">
          <div>
            <h3>Body weight</h3>
            <div className="small muted">{weight ? `${weight.kg} kg logged` : 'Not logged for this day'}</div>
          </div>
          <button className="btn sm" onClick={() => setWeighing(true)}>{weight ? 'Change' : 'Log weight'}</button>
        </div>
      </section>

      {adding && <AddFood date={date} meal={adding} onClose={() => setAdding(null)} />}
      {editing && (editing.foodId ? editFood : true) && (
        editing.foodId && editFood ? (
          <FoodAmount food={editFood} date={date} meal={editing.meal} entry={editing} onBack={() => setEditing(null)} onDone={() => setEditing(null)} />
        ) : (
          <Sheet title="Quick add" onClose={() => setEditing(null)}>
            <p>{editing.name}: {r0(editing.n.kcal)} kcal</p>
            <button className="btn danger block" onClick={async () => { await db.diary.delete(editing.id!); setEditing(null) }}><Icon.trash /> Remove from diary</button>
          </Sheet>
        )
      )}
      {weighing && <WeighIn date={date} current={weight?.kg} onClose={() => setWeighing(false)} />}
    </>
  )
}

export function WeighIn({ date, current, onClose }: { date: string; current?: number; onClose: () => void }) {
  const [kg, setKg] = useState<number | null>(current ?? null)
  const last = useLiveQuery(() => db.weights.orderBy('date').last(), [])
  return (
    <Sheet title="Body weight" onClose={onClose} right={
      <button className="btn primary sm" disabled={!kg} onClick={async () => { await db.weights.put({ date, kg: kg! }); toast('Weight logged'); onClose() }}>Save</button>
    }>
      <div className="stack">
        <label className="field"><span>Weight on {dayLabel(date).toLowerCase()} (kg)</span>
          <NumInput value={kg} onChange={setKg} placeholder={last ? String(last.kg) : '80.0'} />
        </label>
        <p className="small muted">Weigh in first thing in the morning for the steadiest trend.</p>
        {current && (
          <button className="btn danger block" onClick={async () => { await db.weights.delete(date); onClose() }}>Delete this weigh-in</button>
        )}
      </div>
    </Sheet>
  )
}
