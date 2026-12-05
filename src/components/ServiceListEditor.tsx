import { useState } from 'react'
import type { Place, Service } from '../lib/types'

interface Props {
  services: Service[]
  places: Place[]
  value: string[]
  onChange: (ids: string[]) => void
}

/** Chọn và sắp xếp các bước (dịch vụ) của một lượt khám / luồng khám */
export function ServiceListEditor({ services, places, value, onChange }: Props) {
  const [pick, setPick] = useState('')
  const name = (id: string) => services.find((s) => s.id === id)
  const room = (s?: Service) => places.find((p) => p.id === s?.place_id)

  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= value.length) return
    const next = [...value]
    ;[next[i], next[j]] = [next[j], next[i]]
    onChange(next)
  }

  return (
    <div>
      {value.length === 0 && <p className="muted">Chưa có bước nào.</p>}
      <ol style={{ paddingLeft: 20 }}>
        {value.map((id, i) => {
          const s = name(id)
          const r = room(s)
          return (
            <li key={id + i} style={{ marginBottom: 6 }}>
              <div className="row between">
                <span>
                  <b>{s?.name ?? 'Dịch vụ đã xoá'}</b>
                  {r && <span className="muted small"> · {r.name}{r.code ? ` (P.${r.code})` : ''}</span>}
                </span>
                <span className="row">
                  <button type="button" className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Lên">↑</button>
                  <button type="button" className="btn small" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Xuống">↓</button>
                  <button type="button" className="btn small danger" onClick={() => onChange(value.filter((_, k) => k !== i))} aria-label="Xoá">✕</button>
                </span>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="row">
        <select className="grow" value={pick} onChange={(e) => setPick(e.target.value)} style={{ width: 'auto', flex: 1 }}>
          <option value="">— Thêm bước —</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <button
          type="button"
          className="btn"
          disabled={!pick}
          onClick={() => {
            onChange([...value, pick])
            setPick('')
          }}
        >
          Thêm
        </button>
      </div>
    </div>
  )
}
