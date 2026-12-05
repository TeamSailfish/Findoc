import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../../data'
import { ErrorBox, Loading, SpeakButton, useAction, useLoad } from '../../components/common'
import { RouteView } from '../../components/RouteView'
import { placeLabel } from '../../lib/route'
import type { HospitalMap, Service, VisitStep } from '../../lib/types'

const POLL_MS = 15000

/** Trang bệnh nhân mở khi quét QR trên phiếu: lộ trình khám + chỉ đường đến bước hiện tại */
export default function VisitPage() {
  const { token = '' } = useParams()
  const { data, error, loading, reload } = useLoad(async () => {
    const visit = await api.getVisitByToken(token)
    if (!visit) return null
    const [hospital, map] = await Promise.all([api.getHospital(visit.hospital_id), api.getMap(visit.hospital_id)])
    return { visit, hospital, map }
  }, [token])
  const action = useAction()
  const [showRoute, setShowRoute] = useState(true)
  const [confirming, setConfirming] = useState(false)

  // Tự cập nhật khi nhân viên đánh dấu bước
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void reload(true)
    }, POLL_MS)
    return () => clearInterval(t)
  }, [reload])

  if (loading) return <div className="narrow"><Loading /></div>
  if (error) return <div className="narrow"><ErrorBox error={error} /></div>
  if (!data) {
    return (
      <div className="narrow">
        <div className="error">Không tìm thấy lộ trình khám. Mã QR có thể đã bị huỷ, vui lòng hỏi quầy tiếp đón.</div>
      </div>
    )
  }

  const { visit, hospital, map } = data
  const steps = [...visit.steps].sort((a, b) => a.position - b.position)
  const svc = (s: VisitStep) => map.services.find((x) => x.id === s.service_id)
  const current = steps.find((s) => s.status === 'current')
  const currentSvc = current ? svc(current) : undefined
  const currentPlace = currentSvc ? map.places.find((p) => p.id === currentSvc.place_id) : undefined
  const doneCount = steps.filter((s) => s.status === 'done' || s.status === 'skipped').length
  const startId = current ? previousPlaceId(steps, current, map) : null
  const canAct = visit.status === 'active' && !visit.expired

  const greet = visit.display_name ? `Xin chào ${visit.display_name}` : 'Lộ trình khám của bạn'
  const speakText = currentSvc
    ? `Bước tiếp theo: ${currentSvc.name}${currentPlace ? ', tại ' + placeLabel(currentPlace) : ''}. ${currentSvc.preparation ?? ''}`
    : ''

  return (
    <div className="patient">
      <div className="hero">
        <div className="narrow" style={{ padding: 0 }}>
          <p className="small">{hospital?.name}</p>
          <h1>{greet}</h1>
          <p>
            {visit.ticket_no && <>Số phiếu <b>{visit.ticket_no}</b> · </>}
            Đã xong {doneCount}/{steps.length} bước
          </p>
          <div style={{ height: 8, background: 'rgba(255,255,255,.3)', borderRadius: 99, marginTop: 10 }}>
            <div style={{ height: 8, width: `${(doneCount / Math.max(1, steps.length)) * 100}%`, background: '#fff', borderRadius: 99 }} />
          </div>
        </div>
      </div>

      <div className="narrow">
        <ErrorBox error={action.error} />
        {visit.expired && visit.status === 'active' && (
          <div className="notice">Lộ trình này đã hết hạn. Nếu bạn vẫn đang khám, vui lòng hỏi quầy tiếp đón.</div>
        )}

        {visit.status === 'completed' && (
          <div className="card" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 48 }}>🎉</div>
            <h2>Bạn đã hoàn tất lượt khám</h2>
            <p className="muted">Chúc bạn mau khoẻ. Nếu bác sĩ hẹn tái khám, nhớ mang theo phiếu hẹn và thẻ BHYT.</p>
          </div>
        )}

        {current && currentSvc && (
          <div className="card now-card">
            <div className="row between">
              <span className="label">Việc cần làm bây giờ</span>
              <SpeakButton text={speakText} />
            </div>
            <h2 style={{ margin: '6px 0 2px' }}>{currentSvc.name}</h2>
            {currentPlace && <p className="big" style={{ margin: 0 }}>📍 {placeLabel(currentPlace)}</p>}
            {currentSvc.preparation && <div className="prep">⚠️ {currentSvc.preparation}</div>}

            {currentPlace && (
              <button type="button" className="btn huge" style={{ marginTop: 10 }} onClick={() => setShowRoute((v) => !v)}>
                {showRoute ? 'Ẩn chỉ đường' : 'Xem đường đi'}
              </button>
            )}
            {canAct && !confirming && (
              <button type="button" className="btn huge primary" style={{ marginTop: 10 }} onClick={() => setConfirming(true)}>
                ✓ Tôi đã xong bước này
              </button>
            )}
            {canAct && confirming && (
              <div className="card" style={{ marginTop: 10, marginBottom: 0 }}>
                <p><b>Bạn chắc chắn đã làm xong “{currentSvc.name}”?</b></p>
                <div className="row">
                  <button
                    type="button"
                    className="btn primary grow"
                    disabled={action.busy}
                    onClick={async () => {
                      const ok = await action.run(() => api.patientCompleteStep(token, current.id))
                      setConfirming(false)
                      if (ok) {
                        setShowRoute(true)
                        await reload(true)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }
                    }}
                  >
                    Đúng, đã xong
                  </button>
                  <button type="button" className="btn grow" onClick={() => setConfirming(false)}>
                    Chưa
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {current && currentPlace && showRoute && (
          <section aria-label="Chỉ đường" style={{ marginBottom: 16 }}>
            <RouteView key={current.id} map={map} destinationId={currentPlace.id} startId={startId} />
          </section>
        )}

        <div className="card">
          <h3>Toàn bộ lộ trình</h3>
          <ol className="steps">
            {steps.map((s, i) => {
              const sv = svc(s)
              const p = sv ? map.places.find((x) => x.id === sv.place_id) : undefined
              return (
                <li key={s.id} className={`step ${s.status}`}>
                  <div className="dot">{s.status === 'done' ? '✓' : i + 1}</div>
                  <div>
                    <div className="title">{sv?.name ?? 'Dịch vụ'}</div>
                    {p && <div className="muted small">{placeLabel(p)}</div>}
                    {s.status === 'current' && <span className="badge current">Đang làm</span>}
                    {s.status === 'skipped' && <span className="badge skipped">Bỏ qua</span>}
                    {s.note && <div className="small">{s.note}</div>}
                  </div>
                </li>
              )
            })}
          </ol>
        </div>

        <p className="muted small" style={{ textAlign: 'center' }}>
          Trang tự cập nhật khi nhân viên ghi nhận. Giữ lại phiếu có mã QR để mở lại bất cứ lúc nào.
          {hospital?.hotline && (
            <>
              <br />
              Hỗ trợ: <a href={`tel:${hospital.hotline.replace(/\s/g, '')}`}>{hospital.hotline}</a>
            </>
          )}
        </p>
      </div>
    </div>
  )
}

/** Điểm xuất phát gợi ý = phòng của bước đã xong gần nhất */
function previousPlaceId(steps: VisitStep[], current: VisitStep, map: HospitalMap): string | null {
  const before = steps.filter((s) => s.position < current.position && s.status === 'done')
  for (let i = before.length - 1; i >= 0; i--) {
    const sv: Service | undefined = map.services.find((x) => x.id === before[i].service_id)
    if (sv?.place_id) return sv.place_id
  }
  return null
}
