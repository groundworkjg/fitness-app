import { useEffect, useState, type ReactNode } from 'react'

export function Sheet({
  title, onClose, children, right, full,
}: { title: string; onClose: () => void; children: ReactNode; right?: ReactNode; full?: boolean }) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  return (
    <div className="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'sheet' + (full ? ' full' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <button className="btn ghost" onClick={onClose}>Close</button>
          <h2>{title}</h2>
          <div style={{ minWidth: 64, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
        </div>
        {children}
      </div>
    </div>
  )
}

let toastSet: ((s: string | null) => void) | null = null
export function toast(msg: string) { toastSet?.(msg) }
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { toastSet = setMsg; return () => { toastSet = null } }, [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 2200)
    return () => clearTimeout(t)
  }, [msg])
  return msg ? <div className="toast" role="status">{msg}</div> : null
}

/** Numeric input that keeps its own text while typing. */
export function NumInput({
  value, onChange, step = 'any', placeholder, className = 'input', ariaLabel, decimal = true,
}: {
  value: number | null | undefined
  onChange: (v: number | null) => void
  step?: string
  placeholder?: string
  className?: string
  ariaLabel?: string
  decimal?: boolean
}) {
  const [text, setText] = useState(value == null ? '' : String(value))
  useEffect(() => {
    const parsed = text === '' ? null : parseFloat(text.replace(',', '.'))
    if (parsed !== value) setText(value == null ? '' : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      className={className}
      inputMode={decimal ? 'decimal' : 'numeric'}
      step={step}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        if (!/^\d*\.?\d*$/.test(t)) return
        setText(t)
        onChange(t === '' || t === '.' ? null : parseFloat(t))
      }}
    />
  )
}

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
export const Icon = {
  chevL: () => <svg viewBox="0 0 24 24" {...P}><path d="M15 18l-6-6 6-6" /></svg>,
  chevR: () => <svg viewBox="0 0 24 24" {...P}><path d="M9 18l6-6-6-6" /></svg>,
  plus: () => <svg viewBox="0 0 24 24" {...P}><path d="M12 5v14M5 12h14" /></svg>,
  check: () => <svg viewBox="0 0 24 24" {...P} strokeWidth={3}><path d="M5 12.5l4.5 4.5L19 7" /></svg>,
  x: () => <svg viewBox="0 0 24 24" {...P}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  scan: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 9v6M10 9v6M13 9v6M17 9v6" /></svg>,
  food: () => <svg viewBox="0 0 24 24" {...P}><path d="M7 3v8a2 2 0 002 2v8M11 3v8M7 7h4M17 21V3c-2 0-3 3-3 7s1 4 3 4" /></svg>,
  dumbbell: () => <svg viewBox="0 0 24 24" {...P}><path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12" /></svg>,
  chart: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 20V4M4 20h16M8 16l4-5 3 3 5-7" /></svg>,
  cog: () => <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></svg>,
  trash: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>,
  star: (on: boolean) => <svg viewBox="0 0 24 24" {...P} fill={on ? 'currentColor' : 'none'}><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z" /></svg>,
  camera: () => <svg viewBox="0 0 24 24" {...P}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>,
  more: () => <svg viewBox="0 0 24 24" {...P}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>,
}
