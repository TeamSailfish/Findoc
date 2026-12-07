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

const NAV_ICONS: Record<string, ReactNode> = {
  visits: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3" />
    </>
  ),
  places: (
    <>
      <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
      <circle cx="12" cy="9" r="2.5" />
    </>
  ),
  paths: <path d="M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h5a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h5" />,
  services: (
    <>
      <path d="M9 3h6v4H9zM5 5h4M15 5h4v16H5V5" />
      <path d="M9 12h6M9 16h4" />
    </>
  ),
  templates: <path d="M4 6h16M4 12h10M4 18h6M17 15l3 3-3 3" />,
  qr: (
    <>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </>
  ),
  switch: <path d="M7 7h12l-3-3M17 17H5l3 3" />,
  logout: <path d="M10 17l-5-5 5-5M5 12h11M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />,
}

export function NavIcon({ name, size = 22 }: { name: keyof typeof NAV_ICONS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {NAV_ICONS[name]}
    </svg>
  )
}

/** Logo Findoc: ghim vị trí + dấu thập */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none">
        <path d="M12 22s-7.5-6.6-7.5-12.5a7.5 7.5 0 0 1 15 0C19.5 15.4 12 22 12 22z" fill="currentColor" />
        <path d="M11 6h2v2.5h2.5v2H13V13h-2v-2.5H8.5v-2H11z" fill="#fff" />
      </svg>
    </span>
  )
}
