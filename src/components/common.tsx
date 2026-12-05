import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { DirIcon } from '../lib/types'

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const fnRef = useRef(fn)
  useLayoutEffect(() => {
    fnRef.current = fn
  })

  const reload = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      setData(await fnRef.current())
      setError(null)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, error, loading, reload, setData }
}

export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message
  return String(e)
}

/** Chạy một thao tác, hiển thị lỗi nếu có */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    } finally {
      setBusy(false)
    }
  }, [])
  return { busy, error, run, setError }
}

export function Loading({ text = 'Đang tải…' }: { text?: string }) {
  return <p className="muted" role="status">{text}</p>
}

export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null
  return <div className="error" role="alert">{error}</div>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card muted" style={{ textAlign: 'center' }}>{children}</div>
}

const ICON_PATHS: Record<DirIcon, ReactNode> = {
  straight: <path d="M12 20V5M6 11l6-6 6 6" />,
  left: <path d="M18 20v-7a4 4 0 0 0-4-4H5M10 4 5 9l5 5" />,
  right: <path d="M6 20v-7a4 4 0 0 1 4-4h9M14 4l5 5-5 5" />,
  back: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  up: <path d="M4 20h4v-4h4v-4h4V8h4M14 4h6v6" />,
  down: <path d="M4 4h4v4h4v4h4v4h4M14 20h6v-6" />,
  elevator: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="m9 9 3-3 3 3M9 15l3 3 3-3" />
    </>
  ),
  stairs: <path d="M4 20h4v-4h4v-4h4V8h4V4" />,
  enter: <path d="M10 17l5-5-5-5M15 12H3M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />,
}

export const ICON_LABEL: Record<DirIcon, string> = {
  straight: 'Đi thẳng',
  left: 'Rẽ trái',
  right: 'Rẽ phải',
  back: 'Quay lại',
  up: 'Lên cầu thang',
  down: 'Xuống cầu thang',
  elevator: 'Thang máy',
  stairs: 'Cầu thang',
  enter: 'Đi vào',
}

export function DirectionIcon({ icon, size = 34 }: { icon: DirIcon; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-label={ICON_LABEL[icon]} role="img">
      {ICON_PATHS[icon]}
    </svg>
  )
}

export function PinIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  )
}

/** Đọc to bằng giọng tiếng Việt của máy (Web Speech API) */
export function speak(text: string) {
  try {
    const synth = window.speechSynthesis
    if (!synth) return false
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'vi-VN'
    u.rate = 0.9
    const vi = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'))
    if (vi) u.voice = vi
    synth.speak(u)
    return true
  } catch {
    return false
  }
}

export function SpeakButton({ text, label = 'Nghe đọc' }: { text: string; label?: string }) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window
  if (!supported) return null
  return (
    <button type="button" className="btn small no-print" onClick={() => speak(text)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
      </svg>
      {label}
    </button>
  )
}

export function appUrl(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  return `${window.location.origin}${base}${path}`
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
}
