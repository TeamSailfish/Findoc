import { useState, type FormEvent } from 'react'
import { api } from '../../data'
import { Empty, ErrorBox, Loading, useAction, useLoad } from '../../components/common'
import { ServiceListEditor } from '../../components/ServiceListEditor'
import { useHospital } from './HospitalLayout'
import type { JourneyTemplate } from '../../lib/types'

type Draft = Omit<JourneyTemplate, 'id'> & { id?: string }

export default function Templates() {
  const { hospital, map } = useHospital()
  const { data, error, loading, reload } = useLoad(() => api.listTemplates(hospital.id), [hospital.id])
  const [draft, setDraft] = useState<Draft | null>(null)
  const action = useAction()
  const svc = (id: string) => map.services.find((s) => s.id === id)?.name ?? '(đã xoá)'

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!draft) return
    void action.run(async () => {
      if (!draft.service_ids.length) throw new Error('Luồng khám cần ít nhất một bước')
      await api.saveTemplate(draft)
      await reload(true)
      setDraft(null)
    })
  }

  return (
    <div>
      <div className="row between">
        <h1>Luồng khám mẫu</h1>
        <button type="button" className="btn primary" onClick={() => setDraft({ hospital_id: hospital.id, name: '', description: null, service_ids: [] })}>
          + Thêm luồng
        </button>
      </div>
      <p className="muted">Các luồng khám hay gặp. Nhân viên tiếp đón chọn một luồng là có sẵn các bước, chỉ cần sửa nếu khác.</p>
      <ErrorBox error={action.error || error} />

      {draft && (
        <form className="card" onSubmit={save}>
          <label className="field">
            <span>Tên luồng *</span>
            <input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Khám sức khoẻ tổng quát" />
          </label>
          <label className="field">
            <span>Mô tả</span>
            <input value={draft.description ?? ''} onChange={(e) => setDraft({ ...draft, description: e.target.value || null })} />
          </label>
          <h3>Các bước</h3>
          <ServiceListEditor services={map.services} places={map.places} value={draft.service_ids} onChange={(ids) => setDraft({ ...draft, service_ids: ids })} />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary" disabled={action.busy}>Lưu</button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>Huỷ</button>
          </div>
        </form>
      )}

      {loading && <Loading />}
      {data?.length === 0 && <Empty>Chưa có luồng khám mẫu.</Empty>}
      {data?.map((t) => (
        <div className="card" key={t.id}>
          <div className="row between">
            <h3 style={{ margin: 0 }}>{t.name}</h3>
            <span className="row">
              <button type="button" className="btn small" onClick={() => setDraft({ ...t })}>Sửa</button>
              <button
                type="button"
                className="btn small danger"
                onClick={() => {
                  if (confirm(`Xoá luồng “${t.name}”?`)) {
                    void action.run(async () => {
                      await api.deleteTemplate(t.id)
                      await reload(true)
                    })
                  }
                }}
              >
                Xoá
              </button>
            </span>
          </div>
          {t.description && <p className="muted small">{t.description}</p>}
          <p className="small" style={{ margin: 0 }}>{t.service_ids.map(svc).join(' → ')}</p>
        </div>
      ))}
    </div>
  )
}
