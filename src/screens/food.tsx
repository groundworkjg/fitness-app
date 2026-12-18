import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, MEALS, type DiaryEntry, type Food, type Meal, type Nutrients } from '../db'
import { lookupBarcode, searchFoods, type OffResult } from '../lib/off'
import { r0, r1, scale } from '../lib/util'
import { Icon, NumInput, Sheet, toast } from '../components/ui'
const Scanner = lazy(() => import('../components/Scanner').then((m) => ({ default: m.Scanner })))

type Draft = Omit<Food, 'id' | 'useCount' | 'lastUsed'> & { id?: number }

function macroLine(n: Nutrients) {
  return `P ${r0(n.protein)} · C ${r0(n.carbs)} · F ${r0(n.fat)}`
}

/** "1 pot (150 g)", or just "150 g" when the label already says the weight. */
export function servingText(f: { servingG?: number; servingLabel?: string }) {
  const g = `${r0(f.servingG ?? 0)} g`
  const l = (f.servingLabel || '').trim()
  if (!l) return g
  return /\d\s*(g|ml)\b/i.test(l) ? l : `${l} (${g})`
}

function describe(f: Draft) {
  const bits = [f.brand, f.servingG ? servingText(f) : 'per 100 g'].filter(Boolean)
  return bits.join(', ')
}

/** Save (or refresh) a food in the local library and return its id. */
async function upsertFood(d: Draft): Promise<number> {
  if (d.id) return d.id
  if (d.barcode) {
    const ex = await db.foods.where('barcode').equals(d.barcode).first()
    if (ex) {
      await db.foods.update(ex.id!, { ...d, id: ex.id })
      return ex.id!
    }
  }
  return (await db.foods.add({ ...d, useCount: 0, lastUsed: 0 })) as number
}

// ---------- Add food ----------

export function AddFood({ date, meal: initialMeal, onClose }: { date: string; meal: Meal; onClose: () => void }) {
  const [mode, setMode] = useState<'list' | 'scan'>('list')
  const [q, setQ] = useState('')
  const [remote, setRemote] = useState<OffResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [picked, setPicked] = useState<Draft | null>(null)
  const [editing, setEditing] = useState<Partial<Draft> | null>(null)
  const [quick, setQuick] = useState(false)
  const [meal, setMeal] = useState<Meal>(initialMeal)

  const local = useLiveQuery(async () => {
    const all = await db.foods.toArray()
    const t = q.trim().toLowerCase()
    const list = t
      ? all.filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(t))
      : all.filter((f) => f.useCount > 0 || f.favourite)
    return list.sort((a, b) => (b.favourite ?? 0) - (a.favourite ?? 0) || b.lastUsed - a.lastUsed).slice(0, 40)
  }, [q])

  async function runSearch() {
    if (!q.trim()) return
    setBusy(true); setErr(''); setRemote(null)
    try {
      setRemote(await searchFoods(q.trim()))
    } catch {
      setErr('Couldn’t reach the food database. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const onCode = useCallback(async (code: string) => {
    setMode('list')
    const known = await db.foods.where('barcode').equals(code).first()
    if (known) { setPicked(known); return }
    setBusy(true); setErr('')
    try {
      const r = await lookupBarcode(code)
      if (r === 'notfound') {
        toast('Not in the food database yet')
        setEditing({ barcode: code })
      } else if (!r.complete) {
        toast('Some nutrition values are missing. Check and save')
        setEditing(r.food)
      } else setPicked(r.food)
    } catch {
      setErr('Couldn’t reach the food database. Check your connection, or add the food yourself.')
      setEditing({ barcode: code })
    } finally {
      setBusy(false)
    }
  }, [])

  if (picked) return <FoodAmount food={picked} date={date} meal={meal} onBack={() => setPicked(null)} onDone={onClose} />
  if (editing)
    return (
      <FoodEditor
        initial={editing}
        onCancel={() => setEditing(null)}
        onSaved={(f) => { setEditing(null); setPicked(f) }}
      />
    )
  if (quick) return <QuickAdd date={date} meal={meal} onBack={() => setQuick(false)} onDone={onClose} />

  return (
    <Sheet title={`Add to ${MEALS.find((m) => m.id === meal)!.label.toLowerCase()}`} onClose={onClose} full>
      <div className="stack">
        <select className="input" value={meal} onChange={(e) => setMeal(e.target.value as Meal)} aria-label="Meal">
          {MEALS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
        <div className="seg" role="group" aria-label="How to add">
          <button aria-pressed={mode === 'list'} onClick={() => setMode('list')}>Search</button>
          <button aria-pressed={mode === 'scan'} onClick={() => setMode('scan')}>Scan barcode</button>
        </div>
        {mode === 'scan' ? (
          <Suspense fallback={<p className="muted">Starting scanner…</p>}><Scanner onCode={onCode} /></Suspense>
        ) : (
          <>
            <form className="row" onSubmit={(e) => { e.preventDefault(); runSearch() }}>
              <input className="input grow" type="search" placeholder="Search foods, e.g. Greek yoghurt" value={q}
                onChange={(e) => { setQ(e.target.value); setRemote(null) }} enterKeyHint="search" />
            </form>
            <div className="row">
              <button className="btn sm" onClick={() => setEditing({})}><Icon.plus /> Create food</button>
              <button className="btn sm" onClick={() => setQuick(true)}>Quick add calories</button>
            </div>
          </>
        )}
        {busy && <p className="muted">Looking that up…</p>}
        {err && <p className="small" style={{ color: 'var(--danger)' }}>{err}</p>}

        {mode === 'list' && (
          <>
            <div className="panel">
              <div className="panel-head"><h3>{q ? 'Your foods' : 'Recent and favourites'}</h3></div>
              {local && local.length ? (
                <ul className="list">
                  {local.map((f) => (
                    <li key={f.id}>
                      <button className="item" onClick={() => setPicked(f)}>
                        <div className="grow">
                          <div className="title">{f.favourite ? '★ ' : ''}{f.name}</div>
                          <div className="sub">{describe(f)}</div>
                        </div>
                        <div className="kcal">{r0(f.servingG ? (f.per100.kcal * f.servingG) / 100 : f.per100.kcal)}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="small muted">{q ? 'Nothing saved matches. Search the food database below.' : 'Foods you log will appear here for one-tap adding.'}</p>
              )}
            </div>
            {q.trim() && !remote && !busy && (
              <button className="btn primary block" onClick={runSearch}>Search the food database for “{q.trim()}”</button>
            )}
            {remote && (
              <div className="panel">
                <div className="panel-head"><h3>Food database</h3><span className="small muted">Open Food Facts</span></div>
                {remote.length ? (
                  <ul className="list">
                    {remote.map((r, i) => (
                      <li key={(r.food.barcode ?? '') + i}>
                        <button className="item" onClick={() => (r.complete ? setPicked(r.food) : setEditing(r.food))}>
                          <div className="grow">
                            <div className="title">{r.food.name}</div>
                            <div className="sub">{r.complete ? `${r.food.brand ?? ''} · ${macroLine(r.food.per100)} per 100 g` : `${r.food.brand ?? ''} · some values missing`}</div>
                          </div>
                          <div className="kcal">{r0(r.food.per100.kcal)}</div>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="small muted">No matches. Try fewer words, or create the food yourself.</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  )
}

// ---------- Choose amount ----------

export function FoodAmount({
  food, date, meal: m0, onBack, onDone, entry,
}: { food: Draft; date: string; meal: Meal; onBack: () => void; onDone: () => void; entry?: DiaryEntry }) {
  const hasServing = !!food.servingG
  const [unit, setUnit] = useState<'serving' | 'g'>(entry ? (hasServing && !/^[\d.]+ g$/.test(entry.amountLabel) ? 'serving' : 'g') : hasServing ? 'serving' : 'g')
  const [qty, setQty] = useState<number | null>(
    entry ? (unit === 'serving' && hasServing ? r1(entry.grams / food.servingG!) : r1(entry.grams)) : hasServing ? 1 : 100,
  )
  const [meal, setMeal] = useState<Meal>(entry?.meal ?? m0)
  const [editFood, setEditFood] = useState<Food | null>(null)
  const fav = useLiveQuery(async () => (food.id ? (await db.foods.get(food.id))?.favourite : 0), [food.id])
  const grams = (qty ?? 0) * (unit === 'serving' ? food.servingG! : 1)
  const n = useMemo(() => scale(food.per100, grams), [food.per100, grams])

  async function save() {
    if (!qty) return
    const foodId = await upsertFood(food)
    const f = await db.foods.get(foodId)
    await db.foods.update(foodId, { useCount: (f?.useCount ?? 0) + 1, lastUsed: Date.now() })
    const amountLabel = unit === 'serving' ? qty === 1 ? servingText(food) : `${qty} × ${servingText(food)}` : `${r0(grams)} g`
    const data = { date: entry?.date ?? date, meal, foodId, name: food.name, brand: food.brand, grams, amountLabel, n }
    if (entry) await db.diary.update(entry.id!, data)
    else await db.diary.add({ ...data, createdAt: Date.now() })
    toast(entry ? 'Entry updated' : `Added ${food.name}`)
    onDone()
  }

  return (
    <Sheet title={entry ? 'Edit entry' : 'Add food'} onClose={onBack} right={<button className="btn primary sm" onClick={save} disabled={!qty}>{entry ? 'Save' : 'Add'}</button>}>
      <div className="stack">
        <div className="spread">
          <div className="grow">
            <h2>{food.name}</h2>
            <div className="small muted">{food.brand}</div>
          </div>
          {food.id && (
            <button className="iconbtn" aria-label={fav ? 'Remove from favourites' : 'Add to favourites'}
              onClick={() => db.foods.update(food.id!, { favourite: fav ? 0 : 1 })} style={{ color: fav ? 'var(--carbs)' : undefined }}>
              {Icon.star(!!fav)}
            </button>
          )}
        </div>
        <div className="panel">
          <div className="hero">
            <div><div className="big">{r0(n.kcal)}</div><div className="small muted">kcal</div></div>
            <div className="macro-key" style={{ flex: 1, maxWidth: 240 }}>
              <div style={{ ['--c' as string]: 'var(--protein)' }}><div className="v">{r1(n.protein)}</div><div className="l">Protein g</div></div>
              <div style={{ ['--c' as string]: 'var(--carbs)' }}><div className="v">{r1(n.carbs)}</div><div className="l">Carbs g</div></div>
              <div style={{ ['--c' as string]: 'var(--fat)' }}><div className="v">{r1(n.fat)}</div><div className="l">Fat g</div></div>
            </div>
          </div>
        </div>
        <div className="grid2">
          <label className="field"><span>Amount</span>
            <NumInput value={qty} onChange={setQty} />
          </label>
          <label className="field"><span>Unit</span>
            <select className="input" value={unit} onChange={(e) => {
              const u = e.target.value as 'serving' | 'g'
              setUnit(u)
              setQty(u === 'g' ? r0(grams || 100) : r1(grams / food.servingG!) || 1)
            }}>
              {hasServing && <option value="serving">{servingText(food)}</option>}
              <option value="g">Grams</option>
            </select>
          </label>
        </div>
        <label className="field"><span>Meal</span>
          <select className="input" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>
            {MEALS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        <details className="small muted">
          <summary>More nutrition</summary>
          <p>Fibre {r1(n.fibre ?? 0)} g · Sugar {r1(n.sugar ?? 0)} g · Saturated fat {r1(n.satFat ?? 0)} g · Salt {r1(n.salt ?? 0)} g</p>
          <p>Per 100 g: {r0(food.per100.kcal)} kcal · {macroLine(food.per100)}</p>
          {food.barcode && <p>Barcode {food.barcode}</p>}
        </details>
        {food.id && (
          <button className="btn ghost sm" onClick={async () => {
            const full = await db.foods.get(food.id!)
            if (full) setEditFood(full)
          }}>Edit this food’s details</button>
        )}
        {entry && (
          <button className="btn danger block" onClick={async () => { await db.diary.delete(entry.id!); toast('Entry removed'); onDone() }}>
            <Icon.trash /> Remove from diary
          </button>
        )}
      </div>
      {editFood && <FoodEditor initial={editFood} onCancel={() => setEditFood(null)} onSaved={() => { setEditFood(null); onBack() }} />}
    </Sheet>
  )
}

// ---------- Create / edit a food ----------

export function FoodEditor({
  initial, onCancel, onSaved,
}: { initial: Partial<Draft>; onCancel: () => void; onSaved: (f: Food) => void }) {
  const [name, setName] = useState(initial.name ?? '')
  const [brand, setBrand] = useState(initial.brand ?? '')
  const [barcode, setBarcode] = useState(initial.barcode ?? '')
  const [basis, setBasis] = useState<'100' | 'serving'>(initial.per100 ? '100' : 'serving')
  const [servingG, setServingG] = useState<number | null>(initial.servingG ?? null)
  const [servingLabel, setServingLabel] = useState(initial.servingLabel ?? '')
  const p = initial.per100
  const [v, setV] = useState<Record<keyof Nutrients, number | null>>({
    kcal: p?.kcal ?? null, protein: p?.protein ?? null, carbs: p?.carbs ?? null, fat: p?.fat ?? null,
    fibre: p?.fibre ?? null, sugar: p?.sugar ?? null, satFat: p?.satFat ?? null, salt: p?.salt ?? null,
  })
  const set = (k: keyof Nutrients) => (n: number | null) => setV((o) => ({ ...o, [k]: n }))
  const needsServing = basis === 'serving'
  const ok = name.trim() && v.kcal != null && (!needsServing || (servingG && servingG > 0))
  // Macro check: does kcal roughly match 4/4/9?
  const est = (v.protein ?? 0) * 4 + (v.carbs ?? 0) * 4 + (v.fat ?? 0) * 9
  const off = v.kcal != null && est > 0 && Math.abs(est - v.kcal) / v.kcal > 0.25

  async function save() {
    if (!ok) return
    const factor = needsServing ? 100 / servingG! : 1
    const per100: Nutrients = {
      kcal: (v.kcal ?? 0) * factor, protein: (v.protein ?? 0) * factor, carbs: (v.carbs ?? 0) * factor, fat: (v.fat ?? 0) * factor,
      fibre: v.fibre == null ? undefined : v.fibre * factor,
      sugar: v.sugar == null ? undefined : v.sugar * factor,
      satFat: v.satFat == null ? undefined : v.satFat * factor,
      salt: v.salt == null ? undefined : v.salt * factor,
    }
    const data = {
      name: name.trim(), brand: brand.trim() || undefined, barcode: barcode.trim() || undefined, per100,
      servingG: servingG || undefined, servingLabel: servingLabel.trim() || undefined,
      source: (initial.source ?? 'custom') as Food['source'],
    }
    let id = initial.id
    if (id) await db.foods.update(id, data)
    else {
      const ex = data.barcode ? await db.foods.where('barcode').equals(data.barcode).first() : undefined
      if (ex) { id = ex.id; await db.foods.update(id!, data) }
      else id = (await db.foods.add({ ...data, useCount: 0, lastUsed: 0 })) as number
    }
    toast('Food saved')
    onSaved((await db.foods.get(id!))!)
  }

  const label = needsServing ? 'per serving' : 'per 100 g'
  return (
    <Sheet title={initial.id ? 'Edit food' : 'New food'} onClose={onCancel} full right={<button className="btn primary sm" disabled={!ok} onClick={save}>Save</button>}>
      <div className="stack">
        <label className="field"><span>Name</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chicken breast" /></label>
        <div className="grid2">
          <label className="field"><span>Brand (optional)</span><input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} /></label>
          <label className="field"><span>Barcode (optional)</span><input className="input" inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value.replace(/\D/g, ''))} /></label>
        </div>
        <div className="grid2">
          <label className="field"><span>Serving name</span><input className="input" value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} placeholder="e.g. 1 pot" /></label>
          <label className="field"><span>Serving size (g)</span><NumInput value={servingG} onChange={setServingG} /></label>
        </div>
        <div>
          <div className="small muted" style={{ marginBottom: 4 }}>The label gives values</div>
          <div className="seg">
            <button aria-pressed={basis === '100'} onClick={() => setBasis('100')}>Per 100 g</button>
            <button aria-pressed={basis === 'serving'} onClick={() => setBasis('serving')}>Per serving</button>
          </div>
        </div>
        <div className="panel">
          <div className="grid2">
            <label className="field"><span>Calories (kcal) {label}</span><NumInput value={v.kcal} onChange={set('kcal')} /></label>
            <label className="field"><span>Protein (g)</span><NumInput value={v.protein} onChange={set('protein')} /></label>
            <label className="field"><span>Carbs (g)</span><NumInput value={v.carbs} onChange={set('carbs')} /></label>
            <label className="field"><span>Fat (g)</span><NumInput value={v.fat} onChange={set('fat')} /></label>
          </div>
          {off && <p className="small" style={{ color: 'var(--warn)' }}>The macros add up to about {r0(est)} kcal, which doesn’t match. Worth a second look at the label.</p>}
          <details style={{ marginTop: 10 }}>
            <summary className="small muted">Fibre, sugar, saturates, salt</summary>
            <div className="grid2" style={{ marginTop: 8 }}>
              <label className="field"><span>Fibre (g)</span><NumInput value={v.fibre} onChange={set('fibre')} /></label>
              <label className="field"><span>Sugar (g)</span><NumInput value={v.sugar} onChange={set('sugar')} /></label>
              <label className="field"><span>Saturated fat (g)</span><NumInput value={v.satFat} onChange={set('satFat')} /></label>
              <label className="field"><span>Salt (g)</span><NumInput value={v.salt} onChange={set('salt')} /></label>
            </div>
          </details>
        </div>
        {needsServing && !servingG && <p className="small muted">Add the serving size in grams so the app can work out other amounts.</p>}
      </div>
    </Sheet>
  )
}

// ---------- Quick add ----------

export function QuickAdd({ date, meal, onBack, onDone }: { date: string; meal: Meal; onBack: () => void; onDone: () => void }) {
  const [name, setName] = useState('')
  const [v, setV] = useState<{ kcal: number | null; protein: number | null; carbs: number | null; fat: number | null }>({ kcal: null, protein: null, carbs: null, fat: null })
  const set = (k: keyof typeof v) => (n: number | null) => setV((o) => ({ ...o, [k]: n }))
  async function save() {
    if (!v.kcal) return
    await db.diary.add({
      date, meal, name: name.trim() || 'Quick add', grams: 0, amountLabel: 'Quick add', createdAt: Date.now(),
      n: { kcal: v.kcal, protein: v.protein ?? 0, carbs: v.carbs ?? 0, fat: v.fat ?? 0 },
    })
    toast('Added')
    onDone()
  }
  return (
    <Sheet title="Quick add" onClose={onBack} right={<button className="btn primary sm" disabled={!v.kcal} onClick={save}>Add</button>}>
      <div className="stack">
        <label className="field"><span>What was it? (optional)</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Restaurant dinner" /></label>
        <div className="grid2">
          <label className="field"><span>Calories (kcal)</span><NumInput value={v.kcal} onChange={set('kcal')} /></label>
          <label className="field"><span>Protein (g)</span><NumInput value={v.protein} onChange={set('protein')} /></label>
          <label className="field"><span>Carbs (g)</span><NumInput value={v.carbs} onChange={set('carbs')} /></label>
          <label className="field"><span>Fat (g)</span><NumInput value={v.fat} onChange={set('fat')} /></label>
        </div>
      </div>
    </Sheet>
  )
}
