import { useMemo, useState } from 'react'
import { DirectionIcon, PinIcon, SpeakButton } from './common'
import { defaultStart, findRoute, placeLabel } from '../lib/route'
import type { HospitalMap, Place } from '../lib/types'

interface Props {
  map: HospitalMap
  destinationId: string
  /** Điểm bệnh nhân đang đứng (từ QR tại chỗ hoặc bước trước) */
  startId?: string | null
  /** Cho phép đổi điểm xuất phát */
  allowChangeStart?: boolean
}

/** Danh sách chỉ đường từng chặng, có ảnh, mũi tên to và nút nghe đọc */
export function RouteView({ map, destinationId, startId, allowChangeStart = true }: Props) {
  const startPlaces = useMemo(
    () => [...map.places].sort((a, b) => (a.floor ?? '').localeCompare(b.floor ?? '') || a.name.localeCompare(b.name, 'vi')),
    [map.places],
  )
  const fallback = defaultStart(map.places)
  const [from, setFrom] = useState<string>(startId && map.places.some((p) => p.id === startId) ? startId : fallback?.id ?? '')
  const [accessible, setAccessible] = useState(false)

  const dest = map.places.find((p) => p.id === destinationId)
  const route = useMemo(
    () => (from && dest ? findRoute(map.places, map.paths, from, dest.id, accessible) : null),
    [map, from, dest, accessible],
  )

  if (!dest) return <p className="error">Không tìm thấy nơi cần đến.</p>

  const fullText = route
    ? [...route.legs.map((l, i) => `Bước ${i + 1}. ${l.instruction}`), `Bạn đã đến ${placeLabel(dest)}`].join('. ')
    : ''

  return (
    <div>
      {allowChangeStart && (
        <details className="card no-print options">
          <summary>
            Đang đứng ở: <b>{map.places.find((p) => p.id === from)?.name ?? '—'}</b>
            {accessible && ' · xe lăn'} <span className="muted small">(đổi)</span>
          </summary>
          <label className="field" style={{ marginTop: 10 }}>
            <span>Bạn đang ở đâu?</span>
            <select value={from} onChange={(e) => setFrom(e.target.value)}>
              {startPlaces.map((p: Place) => (
                <option key={p.id} value={p.id}>
                  {placeLabel(p)}
                </option>
              ))}
            </select>
          </label>
          <label className="check" style={{ marginBottom: 0 }}>
            <input type="checkbox" checked={accessible} onChange={(e) => setAccessible(e.target.checked)} />
            Tôi đi xe lăn / không đi được cầu thang
          </label>
        </details>
      )}

      {!route && <div className="notice">Chưa có đường đi từ vị trí này. Vui lòng hỏi nhân viên hoặc quầy tiếp đón.</div>}

      {route && route.legs.length === 0 && (
        <div className="success">Bạn đang ở đúng nơi cần đến: {placeLabel(dest)}</div>
      )}

      {route && route.legs.length > 0 && (
        <>
          <div className="row between" style={{ marginBottom: 10 }}>
            <span className="muted small">
              {route.legs.length} chặng · khoảng {route.distance} m
            </span>
            <SpeakButton text={fullText} label="Đọc chỉ đường" />
          </div>
          <ol className="legs">
            {route.legs.map((leg, i) => (
              <li className="leg" key={leg.pathId + i}>
                <div className="icon">
                  <DirectionIcon icon={leg.icon} />
                </div>
                <div className="grow">
                  <div className="num">Bước {i + 1}</div>
                  <div className="text">{leg.instruction}</div>
                  <div className="muted small">Đến: {leg.to.name}</div>
                  {leg.photoUrl && <img src={leg.photoUrl} alt={`Ảnh chỉ đường bước ${i + 1}`} loading="lazy" />}
                </div>
              </li>
            ))}
            <li className="leg arrive">
              <div className="icon">
                <PinIcon />
              </div>
              <div className="grow">
                <div className="num">Đã đến</div>
                <div className="text">{placeLabel(dest)}</div>
                {dest.description && <div className="muted small">{dest.description}</div>}
              </div>
            </li>
          </ol>
        </>
      )}
    </div>
  )
}
