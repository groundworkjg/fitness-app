import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { seedIfEmpty } from './lib/seed'
import { shareBackup } from './lib/backup'
import { Icon, ToastHost, toast } from './components/ui'
import { Today } from './screens/Today'
import { Train } from './screens/Train'
import { Progress } from './screens/Progress'
import { Settings } from './screens/Settings'

type Tab = 'food' | 'train' | 'progress' | 'settings'
const TABS: { id: Tab; label: string; icon: () => React.ReactElement }[] = [
  { id: 'food', label: 'Food', icon: Icon.food },
  { id: 'train', label: 'Train', icon: Icon.dumbbell },
  { id: 'progress', label: 'Progress', icon: Icon.chart },
  { id: 'settings', label: 'Settings', icon: Icon.cog },
]

export default function App() {
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem('tab') as Tab) || 'food')
  const [ready, setReady] = useState(false)
  const activeWorkout = useLiveQuery(() => db.workouts.where('status').equals('active').count(), [])
  useEffect(() => {
    seedIfEmpty().then(() => setReady(true))
    navigator.storage?.persist?.()
  }, [])
  useEffect(() => { localStorage.setItem('tab', tab); window.scrollTo(0, 0) }, [tab])
  if (!ready) return null

  return (
    <>
      <main className="app">
        {tab === 'food' && <Today onBackup={async () => { const r = await shareBackup(); if (r !== 'cancelled') toast('Backup made') }} />}
        {tab === 'train' && <Train />}
        {tab === 'progress' && <Progress />}
        {tab === 'settings' && <Settings />}
      </main>
      <div className="tabbar">
        <nav aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
              <t.icon />
              {t.id === 'train' && activeWorkout ? 'Workout on' : t.label}
            </button>
          ))}
        </nav>
      </div>
      <ToastHost />
    </>
  )
}
