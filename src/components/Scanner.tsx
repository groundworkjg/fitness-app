import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { Icon } from './ui'

const hints = new Map()
hints.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128,
])
hints.set(DecodeHintType.TRY_HARDER, true)

/**
 * Three ways in, because camera access from home-screen web apps on iPhone can be unreliable:
 * live camera, a photo of the barcode, or typing the number.
 */
export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'starting' | 'live' | 'failed'>('starting')
  const [typed, setTyped] = useState('')
  const [photoMsg, setPhotoMsg] = useState('')
  const done = useRef(false)

  useEffect(() => {
    const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 })
    let controls: IScannerControls | undefined
    let cancelled = false
    reader
      .decodeFromConstraints(
        { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        video.current!,
        (res) => {
          if (res && !done.current) {
            done.current = true
            controls?.stop()
            onCode(res.getText())
          }
        },
      )
      .then((c) => {
        controls = c
        if (cancelled) c.stop()
        else setState('live')
      })
      .catch(() => setState('failed'))
    // Safari sometimes starts the stream but never shows frames in home-screen apps
    const t = setTimeout(() => {
      const v = video.current
      if (v && v.readyState < 2) setState('failed')
    }, 4000)
    return () => {
      cancelled = true
      clearTimeout(t)
      controls?.stop()
    }
  }, [onCode])

  async function fromPhoto(f: File | undefined) {
    if (!f) return
    setPhotoMsg('Reading barcode…')
    const url = URL.createObjectURL(f)
    try {
      const reader = new BrowserMultiFormatReader(hints)
      const res = await reader.decodeFromImageUrl(url)
      onCode(res.getText())
    } catch {
      setPhotoMsg('No barcode found in that photo. Get closer and fill the frame with the barcode, or type the number.')
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  return (
    <div className="stack">
      <div className="scanner">
        <video ref={video} playsInline muted autoPlay />
        <div className="reticle" />
        <div className="msg">
          {state === 'starting' && 'Starting camera…'}
          {state === 'live' && 'Line the barcode up in the box'}
          {state === 'failed' && 'Camera unavailable here. Take a photo or type the number below.'}
        </div>
      </div>
      <label className="btn block">
        <Icon.camera /> Take a photo of the barcode
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => fromPhoto(e.target.files?.[0])} />
      </label>
      {photoMsg && <p className="small muted">{photoMsg}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (typed.trim().length >= 6) onCode(typed.trim()) }}>
        <input className="input grow" inputMode="numeric" placeholder="Or type the barcode number" value={typed}
          onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} />
        <button className="btn" disabled={typed.length < 6}>Look up</button>
      </form>
    </div>
  )
}
