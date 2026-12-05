import { useState, type FormEvent } from 'react'
import { api } from '../../data'
import { Empty, ErrorBox, useAction } from '../../components/common'
import { useHospital } from './HospitalLayout'
import type { Place, PlaceKind } from '../../lib/types'

export const PLACE_KIND_LABEL: Record<PlaceKind, string> = {
  entrance: 'Lối vào',
  room: 'Phòng',
  counter: 'Quầy',
  junction: 'Ngã rẽ / hành lang',
  elevator: 'Thang máy',
  stairs: 'Cầu thang',
  wc: 'Nhà vệ sinh',
  pharmacy: 'Nhà thuốc',
  other: 'Khác',
}

type Draft = Omit<Place, 'id'> & { id?: string }

export default function Places() {
  const { hospital, map, reloadMap } = useHospital()
  const empty = (): Draft => ({
    hospital_id: hospital.id,
    kind: 'room',
    name: '',
    code: null,
    building: null,
    floor: null,
    description: null,
    searchable: true,
  })
  const [draft, setDraft] = useState<Draft | null>(null)
  const [filter, setFilter] = useState('')
  const action = useAction()

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!draft) return
    void action.run(async () => {
      await api.savePlace(draft)
      await reloadMap()
      setDraft(null)
    })
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d))
  const list = map.places
    .filter((p) => !filter || (p.name + ' ' + (p.code ?? '')).toLowerCase().includes(filter.toLowerCase()))
    .sort((a, b) => (a.building ?? '').localeCompare(b.building ?? '') || (a.floor ?? '').localeCompare(b.floor ?? '') || a.name.localeCompare(b.name, 'vi'))

  return (
    <div>
      <div className="row between">
        <h1>Điểm & phòng</h1>
        <button type="button" className="btn primary" onClick={() => setDraft(empty())}>+ Thêm điểm</button>
      </div>
      <p className="muted">
        Mỗi “điểm” là một nơi trên đường đi: lối vào, phòng khám, quầy, thang máy, ngã rẽ hành lang… Sau khi có điểm, sang tab
        “Đường đi” để nối các điểm với nhau.
      </p>
      <ErrorBox error={action.error} />

      {draft && (
        <form className="card" onSubmit={save}>
          <h3>{draft.id ? 'Sửa điểm' : 'Thêm điểm'}</h3>
          <div className="grid2">
            <label className="field">
              <span>Tên *</span>
              <input required value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Phòng khám Nội 1" />
            </label>
            <label className="field">
              <span>Loại</span>
              <select value={draft.kind} onChange={(e) => set('kind', e.target.value as PlaceKind)}>
                {Object.entries(PLACE_KIND_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Số phòng</span>
              <input value={draft.code ?? ''} onChange={(e) => set('code', e.target.value || null)} placeholder="101" />
            </label>
            <label className="field">
              <span>Khu / toà</span>
              <input value={draft.building ?? ''} onChange={(e) => set('building', e.target.value || null)} placeholder="Khu A" />
            </label>
            <label className="field">
              <span>Tầng</span>
              <input value={draft.floor ?? ''} onChange={(e) => set('floor', e.target.value || null)} placeholder="1" />
            </label>
          </div>
          <label className="field">
            <span>Mô tả thêm (hiện khi bệnh nhân đến nơi)</span>
            <input value={draft.description ?? ''} onChange={(e) => set('description', e.target.value || null)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={draft.searchable} onChange={(e) => set('searchable', e.target.checked)} />
            Cho bệnh nhân tìm thấy điểm này trong ô tìm kiếm
          </label>
          <div className="row">
            <button className="btn primary" disabled={action.busy}>Lưu</button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>Huỷ</button>
          </div>
        </form>
      )}

      <input placeholder="Lọc theo tên hoặc số phòng" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginBottom: 10 }} />
      {list.length === 0 ? (
        <Empty>Chưa có điểm nào. Bắt đầu bằng “Lối vào” (cổng chính) rồi đến các phòng.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Tên</th>
                <th>Loại</th>
                <th>Khu / Tầng</th>
                <th>Số đường nối</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => {
                const links = map.paths.filter((e) => e.from_place_id === p.id || e.to_place_id === p.id).length
                return (
                  <tr key={p.id}>
                    <td>
                      <b>{p.name}</b>
                      {p.code && <span className="muted"> · P.{p.code}</span>}
                    </td>
                    <td>{PLACE_KIND_LABEL[p.kind]}</td>
                    <td>{[p.building, p.floor && `Tầng ${p.floor}`].filter(Boolean).join(' · ') || '—'}</td>
                    <td>{links === 0 ? <span className="badge active">Chưa nối</span> : links}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn small" onClick={() => setDraft({ ...p })}>Sửa</button>{' '}
                      <button
                        type="button"
                        className="btn small danger"
                        onClick={() => {
                          if (confirm(`Xoá “${p.name}”? Các đường đi nối với điểm này cũng bị xoá.`)) {
                            void action.run(async () => {
                              await api.deletePlace(p.id)
                              await reloadMap()
                            })
                          }
                        }}
                      >
                        Xoá
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
