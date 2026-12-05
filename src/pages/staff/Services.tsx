import { useState, type FormEvent } from 'react'
import { api } from '../../data'
import { Empty, ErrorBox, useAction } from '../../components/common'
import { useHospital } from './HospitalLayout'
import { placeLabel } from '../../lib/route'
import type { Service, ServiceCategory } from '../../lib/types'

const CATEGORY_LABEL: Record<ServiceCategory, string> = {
  reception: 'Tiếp đón',
  exam: 'Khám',
  lab: 'Xét nghiệm',
  imaging: 'Chẩn đoán hình ảnh',
  payment: 'Thanh toán',
  pharmacy: 'Thuốc',
  other: 'Khác',
}

type Draft = Omit<Service, 'id'> & { id?: string }

export default function Services() {
  const { hospital, map, reloadMap } = useHospital()
  const [draft, setDraft] = useState<Draft | null>(null)
  const action = useAction()
  const places = [...map.places].sort((a, b) => a.name.localeCompare(b.name, 'vi'))

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d))
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!draft) return
    void action.run(async () => {
      await api.saveService(draft)
      await reloadMap()
      setDraft(null)
    })
  }

  return (
    <div>
      <div className="row between">
        <h1>Dịch vụ</h1>
        <button
          type="button"
          className="btn primary"
          onClick={() =>
            setDraft({
              hospital_id: hospital.id,
              name: '',
              category: 'exam',
              place_id: null,
              preparation: null,
              sort_order: (map.services.at(-1)?.sort_order ?? 0) + 1,
            })
          }
        >
          + Thêm dịch vụ
        </button>
      </div>
      <p className="muted">Dịch vụ là một bước trong lượt khám (khám Nội, lấy máu, siêu âm…). Mỗi dịch vụ gắn với một phòng để Findoc chỉ đường.</p>
      <ErrorBox error={action.error} />

      {draft && (
        <form className="card" onSubmit={save}>
          <h3>{draft.id ? 'Sửa dịch vụ' : 'Thêm dịch vụ'}</h3>
          <div className="grid2">
            <label className="field">
              <span>Tên dịch vụ *</span>
              <input required value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Lấy máu xét nghiệm" />
            </label>
            <label className="field">
              <span>Nhóm</span>
              <select value={draft.category} onChange={(e) => set('category', e.target.value as ServiceCategory)}>
                {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Làm tại</span>
              <select value={draft.place_id ?? ''} onChange={(e) => set('place_id', e.target.value || null)}>
                <option value="">— chưa gắn phòng —</option>
                {places.map((p) => <option key={p.id} value={p.id}>{placeLabel(p)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Thứ tự hiển thị</span>
              <input type="number" value={draft.sort_order} onChange={(e) => set('sort_order', Number(e.target.value) || 0)} />
            </label>
          </div>
          <label className="field">
            <span>Lưu ý cho bệnh nhân trước khi làm</span>
            <textarea value={draft.preparation ?? ''} onChange={(e) => set('preparation', e.target.value || null)} placeholder="Nhịn ăn ít nhất 8 tiếng, được uống nước lọc." />
          </label>
          <div className="row">
            <button className="btn primary" disabled={action.busy}>Lưu</button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>Huỷ</button>
          </div>
        </form>
      )}

      {map.services.length === 0 ? (
        <Empty>Chưa có dịch vụ nào.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Dịch vụ</th>
                <th>Nhóm</th>
                <th>Làm tại</th>
                <th>Lưu ý</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {map.services.map((s) => {
                const p = map.places.find((x) => x.id === s.place_id)
                return (
                  <tr key={s.id}>
                    <td><b>{s.name}</b></td>
                    <td>{CATEGORY_LABEL[s.category]}</td>
                    <td>{p ? placeLabel(p) : <span className="badge active">Chưa gắn phòng</span>}</td>
                    <td className="small">{s.preparation || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn small" onClick={() => setDraft({ ...s })}>Sửa</button>{' '}
                      <button
                        type="button"
                        className="btn small danger"
                        onClick={() => {
                          if (confirm(`Xoá dịch vụ “${s.name}”?`)) {
                            void action.run(async () => {
                              await api.deleteService(s.id)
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
