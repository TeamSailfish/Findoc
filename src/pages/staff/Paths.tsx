import { useState, type FormEvent } from 'react'
import { api } from '../../data'
import { DirectionIcon, Empty, ErrorBox, ICON_LABEL, useAction } from '../../components/common'
import { useHospital } from './HospitalLayout'
import { placeLabel } from '../../lib/route'
import type { DirIcon, PathEdge } from '../../lib/types'

type Draft = Omit<PathEdge, 'id'> & { id?: string }
const ICONS = Object.keys(ICON_LABEL) as DirIcon[]

function PhotoInput({ value, onChange, hospitalId }: { value: string | null; onChange: (v: string | null) => void; hospitalId: string }) {
  const action = useAction()
  return (
    <div>
      {value && (
        <div className="row" style={{ marginBottom: 6 }}>
          <img src={value} alt="" style={{ height: 80, borderRadius: 8 }} />
          <button type="button" className="btn small danger" onClick={() => onChange(null)}>Bỏ ảnh</button>
        </div>
      )}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void action.run(async () => onChange(await api.uploadPhoto(hospitalId, f)))
        }}
      />
      {action.busy && <span className="muted small">Đang tải ảnh…</span>}
      <ErrorBox error={action.error} />
    </div>
  )
}

export default function Paths() {
  const { hospital, map, reloadMap } = useHospital()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [filter, setFilter] = useState('')
  const action = useAction()
  const places = [...map.places].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  const pName = (id: string) => map.places.find((p) => p.id === id)?.name ?? '?'

  const empty = (): Draft => ({
    hospital_id: hospital.id,
    from_place_id: '',
    to_place_id: '',
    instruction: '',
    icon: 'straight',
    photo_url: null,
    reverse_instruction: '',
    reverse_icon: 'straight',
    reverse_photo_url: null,
    distance_m: 10,
    accessible: true,
  })
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d))

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!draft) return
    void action.run(async () => {
      if (draft.from_place_id === draft.to_place_id) throw new Error('Điểm đầu và điểm cuối phải khác nhau')
      await api.savePath({ ...draft, reverse_instruction: draft.reverse_instruction?.trim() || null })
      await reloadMap()
      setDraft(null)
    })
  }

  const list = map.paths.filter((e) => !filter || (pName(e.from_place_id) + ' ' + pName(e.to_place_id)).toLowerCase().includes(filter.toLowerCase()))

  return (
    <div>
      <div className="row between">
        <h1>Đường đi</h1>
        <button type="button" className="btn primary" onClick={() => setDraft(empty())} disabled={map.places.length < 2}>
          + Nối hai điểm
        </button>
      </div>
      <p className="muted">
        Mỗi đoạn đường nối 2 điểm cạnh nhau. Viết chỉ dẫn như đang dắt người già đi: mốc dễ thấy (biển, màu ghế, quầy), rẽ trái hay phải.
        Chụp ảnh tại chỗ, đứng ở điểm đầu nhìn về hướng đi. Findoc tự ghép các đoạn thành đường ngắn nhất.
      </p>
      <ErrorBox error={action.error} />

      {draft && (
        <form className="card" onSubmit={save}>
          <h3>{draft.id ? 'Sửa đoạn đường' : 'Nối hai điểm'}</h3>
          <div className="grid2">
            <label className="field">
              <span>Từ điểm *</span>
              <select required value={draft.from_place_id} onChange={(e) => set('from_place_id', e.target.value)}>
                <option value="">— chọn —</option>
                {places.map((p) => <option key={p.id} value={p.id}>{placeLabel(p)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Đến điểm *</span>
              <select required value={draft.to_place_id} onChange={(e) => set('to_place_id', e.target.value)}>
                <option value="">— chọn —</option>
                {places.map((p) => <option key={p.id} value={p.id}>{placeLabel(p)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Độ dài (mét, ước lượng)</span>
              <input type="number" min={1} max={4999} value={draft.distance_m} onChange={(e) => set('distance_m', Number(e.target.value) || 1)} />
            </label>
            <label className="check" style={{ alignSelf: 'end' }}>
              <input type="checkbox" checked={draft.accessible} onChange={(e) => set('accessible', e.target.checked)} />
              Xe lăn đi được (bỏ chọn nếu là cầu thang, bậc thềm)
            </label>
          </div>

          <div className="grid2">
            <fieldset className="card flat" style={{ background: 'var(--brand-soft)' }}>
              <legend><b>Chiều đi: {draft.from_place_id ? pName(draft.from_place_id) : 'A'} → {draft.to_place_id ? pName(draft.to_place_id) : 'B'}</b></legend>
              <label className="field">
                <span>Chỉ dẫn *</span>
                <textarea required value={draft.instruction} onChange={(e) => set('instruction', e.target.value)} placeholder="Rẽ trái vào hành lang có biển PHÒNG KHÁM, đi 10 mét." />
              </label>
              <label className="field">
                <span>Mũi tên</span>
                <select value={draft.icon} onChange={(e) => set('icon', e.target.value as DirIcon)}>
                  {ICONS.map((i) => <option key={i} value={i}>{ICON_LABEL[i]}</option>)}
                </select>
              </label>
              <span className="small"><b>Ảnh</b></span>
              <PhotoInput hospitalId={hospital.id} value={draft.photo_url} onChange={(v) => set('photo_url', v)} />
            </fieldset>
            <fieldset className="card flat" style={{ background: '#f3f4f6' }}>
              <legend><b>Chiều về: B → A</b> <span className="muted small">(để trống nếu đường một chiều)</span></legend>
              <label className="field">
                <span>Chỉ dẫn chiều về</span>
                <textarea value={draft.reverse_instruction ?? ''} onChange={(e) => set('reverse_instruction', e.target.value)} placeholder="Ra khỏi hành lang, rẽ phải về sảnh." />
              </label>
              <label className="field">
                <span>Mũi tên</span>
                <select value={draft.reverse_icon} onChange={(e) => set('reverse_icon', e.target.value as DirIcon)}>
                  {ICONS.map((i) => <option key={i} value={i}>{ICON_LABEL[i]}</option>)}
                </select>
              </label>
              <span className="small"><b>Ảnh</b></span>
              <PhotoInput hospitalId={hospital.id} value={draft.reverse_photo_url} onChange={(v) => set('reverse_photo_url', v)} />
            </fieldset>
          </div>
          <div className="row">
            <button className="btn primary" disabled={action.busy}>Lưu</button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>Huỷ</button>
          </div>
        </form>
      )}

      <input placeholder="Lọc theo tên điểm" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginBottom: 10 }} />
      {list.length === 0 ? (
        <Empty>{map.places.length < 2 ? 'Cần ít nhất 2 điểm trước khi nối đường.' : 'Chưa có đoạn đường nào.'}</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Đoạn</th>
                <th>Chiều đi</th>
                <th>Chiều về</th>
                <th>Mét</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td>
                    <b>{pName(e.from_place_id)}</b> ⇄ <b>{pName(e.to_place_id)}</b>
                    {!e.accessible && <div><span className="badge active">Không cho xe lăn</span></div>}
                  </td>
                  <td>
                    <span className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                      <DirectionIcon icon={e.icon} size={20} /> <span className="small">{e.instruction}</span>
                      {e.photo_url && '📷'}
                    </span>
                  </td>
                  <td>
                    {e.reverse_instruction ? (
                      <span className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                        <DirectionIcon icon={e.reverse_icon} size={20} /> <span className="small">{e.reverse_instruction}</span>
                        {e.reverse_photo_url && '📷'}
                      </span>
                    ) : (
                      <span className="muted small">Một chiều</span>
                    )}
                  </td>
                  <td>{e.distance_m}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="btn small" onClick={() => setDraft({ ...e, reverse_instruction: e.reverse_instruction ?? '' })}>Sửa</button>{' '}
                    <button
                      type="button"
                      className="btn small danger"
                      onClick={() => {
                        if (confirm('Xoá đoạn đường này?')) {
                          void action.run(async () => {
                            await api.deletePath(e.id)
                            await reloadMap()
                          })
                        }
                      }}
                    >
                      Xoá
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
