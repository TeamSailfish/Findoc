import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../../data'
import { ErrorBox, Loading, appUrl, formatTime, useAction, useLoad } from '../../components/common'
import { useHospital } from './HospitalLayout'
import { STEP_STATUS_LABEL, VISIT_STATUS_LABEL } from '../../lib/visitLogic'
import { placeLabel } from '../../lib/route'
import { planNext, servicePlaces } from '../../lib/optimize'
import type { StepStatus } from '../../lib/types'

export default function VisitDetail() {
  const { vid = '' } = useParams()
  const [params] = useSearchParams()
  const { hospital, map } = useHospital()
  const { data: visit, error, loading, reload } = useLoad(() => api.getVisit(vid), [vid])
  const action = useAction()
  const [addPick, setAddPick] = useState('')
  const justCreated = params.get('in') === '1'

  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && void reload(true), 15000)
    return () => clearInterval(t)
  }, [reload])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />
  if (!visit) return <div className="error">Không tìm thấy lượt khám.</div>

  const url = appUrl(`/v/${visit.token}`)
  const act = (fn: () => Promise<unknown>) => action.run(async () => {
    await fn()
    await reload(true)
  })
  const setStatus = (stepId: string, s: StepStatus, placeId?: string | null) => act(() => api.setStepStatus(stepId, s, placeId))
  // Xong một bước: Findoc chọn bước kế tiếp + phòng vắng nhất (giống khi bệnh nhân tự bấm)
  const markDone = (stepId: string) =>
    act(async () => {
      const wasCurrent = visit.steps.find((x) => x.id === stepId)?.status === 'current'
      await api.setStepStatus(stepId, 'done')
      if (!wasCurrent) return
      const load = await api.getPlaceLoad(hospital.id)
      const after = visit.steps.map((x) => (x.id === stepId ? { ...x, status: 'done' as const } : x.status === 'current' ? { ...x, status: 'pending' as const } : x))
      const from = visit.steps.find((x) => x.id === stepId)?.place_id
      const next = planNext(after, map, load, from)
      if (next?.stepId) await api.setStepStatus(next.stepId, 'current', next.placeId)
    })

  return (
    <div>
      <div className="row between no-print">
        <Link to="../..">← Danh sách lượt khám</Link>
        <span className={`badge ${visit.status}`}>{VISIT_STATUS_LABEL[visit.status]}</span>
      </div>
      {justCreated && <div className="success no-print" style={{ marginTop: 10 }}>Đã tạo lượt khám. In phiếu và đưa bệnh nhân.</div>}
      <ErrorBox error={action.error} />

      <div className="grid2" style={{ marginTop: 12, alignItems: 'start' }}>
        {/* Phiếu in cho bệnh nhân */}
        <div className="card qr-slip">
          <div style={{ fontWeight: 800 }}>{hospital.name}</div>
          {visit.ticket_no && <div style={{ fontSize: '2rem', fontWeight: 800, margin: '4px 0' }}>{visit.ticket_no}</div>}
          {visit.patient_name && <div>{visit.patient_name}</div>}
          <QRCodeSVG value={url} level="M" marginSize={2} />
          <p style={{ fontWeight: 700, margin: '6px 0' }}>Quét mã để xem các bước khám và đường đi</p>
          <p className="small muted" style={{ wordBreak: 'break-all' }}>{url}</p>
          <div className="row no-print" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn primary" onClick={() => window.print()}>🖨 In phiếu</button>
            <a className="btn" href={url} target="_blank" rel="noreferrer">Mở như bệnh nhân</a>
          </div>
        </div>

        <div className="no-print">
          <div className="card">
            <h3>Bệnh nhân</h3>
            {visit.consent ? (
              <p>
                <b>{visit.patient_name || '—'}</b>
                {visit.patient_birth_year && <> · {visit.patient_birth_year}</>}
                <br />
                <span className="muted small">
                  Mã: {visit.patient_code || '—'} · SĐT: {visit.patient_phone || '—'}
                </span>
              </p>
            ) : (
              <p className="muted">Ẩn danh (bệnh nhân không đồng ý lưu thông tin)</p>
            )}
            <p className="muted small">Tạo lúc {formatTime(visit.created_at)}{visit.completed_at && <> · Xong lúc {formatTime(visit.completed_at)}</>}</p>
          </div>

          <div className="card">
            <h3>Các bước</h3>
            <ol className="steps">
              {visit.steps.map((s, i) => {
                const sv = map.services.find((x) => x.id === s.service_id)
                const p = map.places.find((x) => x.id === (s.place_id ?? sv?.place_id))
                const rooms = sv ? servicePlaces(sv) : []
                return (
                  <li key={s.id} className={`step ${s.status}`}>
                    <div className="dot">{s.status === 'done' ? '✓' : i + 1}</div>
                    <div className="grow">
                      <div className="row between">
                        <span className="title">{sv?.name ?? '—'}</span>
                        <span className={`badge ${s.status}`}>{STEP_STATUS_LABEL[s.status]}</span>
                      </div>
                      {p && <div className="muted small">{placeLabel(p)}</div>}
                      {s.status === 'current' && rooms.length > 1 && (
                        <label className="small" style={{ display: 'block', marginTop: 4 }}>
                          Đổi phòng:{' '}
                          <select
                            value={s.place_id ?? ''}
                            onChange={(e) => void setStatus(s.id, 'current', e.target.value)}
                            style={{ width: 'auto', minHeight: 32, padding: '2px 8px' }}
                          >
                            {rooms.map((r) => {
                              const pl = map.places.find((x) => x.id === r)
                              return <option key={r} value={r}>{pl?.code ? `P.${pl.code} – ` : ''}{pl?.name}</option>
                            })}
                          </select>
                        </label>
                      )}
                      {visit.status !== 'cancelled' && (
                        <div className="row" style={{ marginTop: 6 }}>
                          {s.status !== 'done' && (
                            <button type="button" className="btn small primary" disabled={action.busy} onClick={() => markDone(s.id)}>Xong</button>
                          )}
                          {s.status !== 'current' && s.status !== 'done' && (
                            <button type="button" className="btn small" disabled={action.busy} onClick={() => setStatus(s.id, 'current')}>Chuyển sang bước này</button>
                          )}
                          {s.status !== 'skipped' && s.status !== 'done' && (
                            <button type="button" className="btn small" disabled={action.busy} onClick={() => setStatus(s.id, 'skipped')}>Bỏ qua</button>
                          )}
                          {(s.status === 'done' || s.status === 'skipped') && (
                            <button type="button" className="btn small" disabled={action.busy} onClick={() => setStatus(s.id, 'pending')}>Hoàn tác</button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
            {visit.status !== 'cancelled' && (
              <div className="row" style={{ marginTop: 10 }}>
                <select value={addPick} onChange={(e) => setAddPick(e.target.value)} style={{ flex: 1, width: 'auto' }}>
                  <option value="">— Bác sĩ chỉ định thêm —</option>
                  {map.services.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn"
                  disabled={!addPick || action.busy}
                  onClick={() => void act(() => api.addVisitStep(visit.id, addPick)).then(() => setAddPick(''))}
                >
                  Thêm bước
                </button>
              </div>
            )}
          </div>

          {visit.status === 'active' && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                if (confirm('Huỷ lượt khám này? Mã QR của bệnh nhân sẽ không dùng được nữa.')) void act(() => api.setVisitStatus(visit.id, 'cancelled'))
              }}
            >
              Huỷ lượt khám
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
