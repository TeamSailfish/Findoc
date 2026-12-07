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

function lines(text: string): string[] {
  return text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
}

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
      await api.saveService({ ...draft, extra_place_ids: draft.extra_place_ids.filter((x) => x !== draft.place_id) })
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
              his_codes: [],
              aliases: [],
              extra_place_ids: [],
              needs_fasting: false,
              avg_minutes: 10,
              result_minutes: 0,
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
          <fieldset className="card flat" style={{ background: 'var(--brand-soft)' }}>
            <legend><b>Phòng</b></legend>
            <p className="small muted" style={{ marginTop: 0 }}>Nếu nhiều phòng cùng làm dịch vụ này, chọn thêm ở đây. Findoc sẽ đưa người bệnh đến phòng vắng nhất.</p>
            <div className="grid2" style={{ gap: 4 }}>
              {places
                .filter((p) => ['room', 'counter', 'pharmacy', 'other'].includes(p.kind) && p.id !== draft.place_id)
                .map((p) => (
                  <label key={p.id} className="check" style={{ marginBottom: 0 }}>
                    <input
                      type="checkbox"
                      checked={draft.extra_place_ids.includes(p.id)}
                      onChange={(e) =>
                        set('extra_place_ids', e.target.checked ? [...draft.extra_place_ids, p.id] : draft.extra_place_ids.filter((x) => x !== p.id))
                      }
                    />
                    <span>{placeLabel(p)}</span>
                  </label>
                ))}
            </div>
          </fieldset>
          <fieldset className="card flat" style={{ background: '#f3f4f6' }}>
            <legend><b>Để sắp thứ tự khám</b></legend>
            <div className="grid2">
              <label className="field">
                <span>Thời gian làm mỗi người (phút)</span>
                <input type="number" min={1} max={600} value={draft.avg_minutes} onChange={(e) => set('avg_minutes', Math.max(1, Number(e.target.value) || 1))} />
              </label>
              <label className="field">
                <span>Thời gian chờ có kết quả (phút)</span>
                <input type="number" min={0} max={10080} value={draft.result_minutes} onChange={(e) => set('result_minutes', Math.max(0, Number(e.target.value) || 0))} />
              </label>
            </div>
            <label className="check">
              <input type="checkbox" checked={draft.needs_fasting} onChange={(e) => set('needs_fasting', e.target.checked)} />
              Cần nhịn ăn (sẽ được xếp làm sớm trong nhóm xét nghiệm / chẩn đoán hình ảnh)
            </label>
          </fieldset>
          <fieldset className="card flat" style={{ background: '#f3f4f6' }}>
            <legend><b>Ánh xạ HIS</b></legend>
            <p className="small muted" style={{ marginTop: 0 }}>
              Để Findoc đọc được phiếu chỉ định / dữ liệu từ HIS của bệnh viện. Mỗi dòng một mã hoặc một tên.
            </p>
            <div className="grid2">
              <label className="field">
                <span>Mã dịch vụ trong HIS (mã nội bộ, mã danh mục dùng chung BYT…)</span>
                <textarea value={draft.his_codes.join('\n')} onChange={(e) => set('his_codes', lines(e.target.value))} placeholder={'XN-001\n23.0001.1494'} />
              </label>
              <label className="field">
                <span>Tên gọi khác in trên phiếu</span>
                <textarea value={draft.aliases.join('\n')} onChange={(e) => set('aliases', lines(e.target.value))} placeholder={'Định lượng Glucose\nTổng phân tích tế bào máu'} />
              </label>
            </div>
          </fieldset>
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
                <th>Mã HIS</th>
                <th>Tối ưu</th>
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
                    <td>
                      {p ? placeLabel(p) : <span className="badge active">Chưa gắn phòng</span>}
                      {s.extra_place_ids.length > 0 && <div className="muted small">+ {s.extra_place_ids.length} phòng khác</div>}
                    </td>
                    <td className="small">{s.his_codes.length ? s.his_codes.join(', ') : <span className="badge active">Chưa có</span>}</td>
                    <td className="small">
                      {s.needs_fasting && <div>🍽 Nhịn ăn</div>}
                      <div>~{s.avg_minutes} ph/người</div>
                      {s.result_minutes > 0 && <div>KQ sau {s.result_minutes} ph</div>}
                    </td>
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

      <OrderingRules />
    </div>
  )
}

/** Quy tắc thứ tự: dịch vụ A phải làm trước dịch vụ B (bác sĩ duyệt) */
function OrderingRules() {
  const { hospital, map, reloadMap } = useHospital()
  const [before, setBefore] = useState('')
  const [after, setAfter] = useState('')
  const [reason, setReason] = useState('')
  const action = useAction()
  const name = (id: string) => map.services.find((s) => s.id === id)?.name ?? '?'

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h2>Quy tắc thứ tự</h2>
      <p className="muted small">
        Findoc chỉ đổi thứ tự các bước <b>xét nghiệm và chẩn đoán hình ảnh nằm liền nhau</b>; bước khám, đóng tiền, đọc kết quả, lấy thuốc giữ nguyên.
        Trong nhóm đó, quy tắc dưới đây là <b>bắt buộc</b>. Sau đó mới đến ưu tiên: cần nhịn ăn → ít người chờ → chờ kết quả lâu.
      </p>
      <ErrorBox error={action.error} />
      {map.rules.length === 0 ? (
        <p className="muted">Chưa có quy tắc nào.</p>
      ) : (
        <ul>
          {map.rules.map((r) => (
            <li key={r.id} style={{ marginBottom: 6 }}>
              <b>{name(r.before_service_id)}</b> trước <b>{name(r.after_service_id)}</b>
              {r.reason && <span className="muted"> — {r.reason}</span>}{' '}
              <button
                type="button"
                className="btn small danger"
                onClick={() =>
                  void action.run(async () => {
                    await api.deleteRule(r.id)
                    await reloadMap()
                  })
                }
              >
                Xoá
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          void action.run(async () => {
            await api.saveRule({ hospital_id: hospital.id, before_service_id: before, after_service_id: after, reason: reason.trim() || null })
            setBefore('')
            setAfter('')
            setReason('')
            await reloadMap()
          })
        }}
      >
        <select required value={before} onChange={(e) => setBefore(e.target.value)} style={{ flex: 1, width: 'auto' }}>
          <option value="">— Làm trước —</option>
          {map.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <span>trước</span>
        <select required value={after} onChange={(e) => setAfter(e.target.value)} style={{ flex: 1, width: 'auto' }}>
          <option value="">— Làm sau —</option>
          {map.services.filter((s) => s.id !== before).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input placeholder="Lý do (hiện cho người bệnh)" value={reason} onChange={(e) => setReason(e.target.value)} style={{ flex: 2, width: 'auto' }} />
        <button className="btn primary" disabled={action.busy}>Thêm quy tắc</button>
      </form>
    </div>
  )
}
