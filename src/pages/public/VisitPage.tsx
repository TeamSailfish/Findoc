import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../../data'
import { DirectionIcon, ErrorBox, Loading, PinIcon, SpeakButton, useAction, useLoad } from '../../components/common'
import { RouteView } from '../../components/RouteView'
import { defaultStart, findRoute, placeLabel } from '../../lib/route'
import { estimateWait, explainStep, planNext } from '../../lib/optimize'
import type { HospitalMap, VisitStep } from '../../lib/types'

const POLL_MS = 15000

/** Trang bệnh nhân mở khi quét QR trên phiếu: chỉ một việc cần làm bây giờ, mọi thứ khác thu gọn */
export default function VisitPage() {
  const { token = '' } = useParams()
  const { data, error, loading, reload } = useLoad(async () => {
    const visit = await api.getVisitByToken(token)
    if (!visit) return null
    const [hospital, map, load] = await Promise.all([
      api.getHospital(visit.hospital_id),
      api.getMap(visit.hospital_id),
      api.getPlaceLoad(visit.hospital_id),
    ])
    return { visit, hospital, map, load }
  }, [token])
  const action = useAction()
  const [showRoute, setShowRoute] = useState(false)
  const [confirming, setConfirming] = useState(false)

  // Tự cập nhật khi nhân viên đánh dấu bước
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void reload(true)
    }, POLL_MS)
    return () => clearInterval(t)
  }, [reload])

  const derived = useMemo(() => {
    if (!data) return null
    const { visit, map, load } = data
    const steps = [...visit.steps].sort((a, b) => a.position - b.position)
    const svc = (s: VisitStep) => map.services.find((x) => x.id === s.service_id)
    const placeOf = (s: VisitStep) => map.places.find((p) => p.id === (s.place_id ?? svc(s)?.place_id))
    const current = steps.find((s) => s.status === 'current')
    const startId = current ? previousPlaceId(steps, current, map) ?? defaultStart(map.places)?.id ?? null : null
    const currentPlace = current ? placeOf(current) : undefined
    const route = current && currentPlace && startId ? findRoute(map.places, map.paths, startId, currentPlace.id) : null
    return {
      steps,
      svc,
      placeOf,
      current,
      currentSvc: current ? svc(current) : undefined,
      currentPlace,
      startId,
      route,
      reasons: current ? explainStep(steps, current, map, load) : [],
      wait: current ? estimateWait(svc(current), current.place_id, load) : null,
      upcoming: current ? planNext(steps, map, load, currentPlace?.id) : null,
      doneCount: steps.filter((s) => s.status === 'done' || s.status === 'skipped').length,
    }
  }, [data])

  if (loading) return <div className="narrow"><Loading /></div>
  if (error) return <div className="narrow"><ErrorBox error={error} /></div>
  if (!data || !derived) {
    return (
      <div className="narrow">
        <div className="error">Không tìm thấy lộ trình khám. Mã QR có thể đã bị huỷ, vui lòng hỏi quầy tiếp đón.</div>
      </div>
    )
  }

  const { visit, hospital, map } = data
  const { steps, svc, placeOf, current, currentSvc, currentPlace, startId, route, reasons, wait, upcoming, doneCount } = derived
  const canAct = visit.status === 'active' && !visit.expired
  const upcomingSvc = upcoming ? map.services.find((s) => s.id === upcoming.serviceId) : undefined
  const firstLeg = route?.legs[0]

  const complete = async () => {
    if (!current) return
    const ok = await action.run(async () => {
      // Chọn bước kế tiếp và phòng vắng nhất theo số người đang chờ lúc này
      const freshLoad = await api.getPlaceLoad(visit.hospital_id)
      const after = steps.map((s) => (s.id === current.id ? { ...s, status: 'done' as const } : s))
      const next = planNext(after, map, freshLoad, currentPlace?.id)
      await api.patientCompleteStep(token, current.id, next?.stepId ? { stepId: next.stepId, placeId: next.placeId } : null)
    })
    setConfirming(false)
    if (ok) {
      setShowRoute(false)
      await reload(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const speakText = currentSvc
    ? `Việc cần làm bây giờ: ${currentSvc.name}${currentPlace ? ', tại ' + placeLabel(currentPlace) : ''}. ${currentSvc.preparation ?? ''} ${firstLeg ? 'Đường đi: ' + firstLeg.instruction : ''}`
    : ''

  return (
    <div className="patient">
      <div className="hero">
        <div className="narrow" style={{ padding: 0 }}>
          <p className="hospital-name">{hospital?.name}</p>
          <h1>{visit.display_name ? `Xin chào ${visit.display_name}` : 'Lộ trình khám của bạn'}</h1>
          <p>
            {visit.ticket_no && <>Phiếu <b>{visit.ticket_no}</b> · </>}
            Đã xong {doneCount}/{steps.length} bước
          </p>
          <div className="progress" role="progressbar" aria-valuenow={doneCount} aria-valuemin={0} aria-valuemax={steps.length}>
            <div style={{ width: `${(doneCount / Math.max(1, steps.length)) * 100}%` }} />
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
            <div className="feature" style={{ display: 'flex', justifyContent: 'center' }}><span className="ic" style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--ok-soft)', color: 'var(--ok)', fontSize: 28 }}>✓</span></div>
            <h2>Bạn đã hoàn tất lượt khám</h2>
            <p className="muted">Chúc bạn mau khoẻ. Nếu bác sĩ hẹn tái khám, nhớ mang theo phiếu hẹn và thẻ BHYT.</p>
          </div>
        )}

        {current && currentSvc && (
          <div className="card now-card">
            <div className="row between">
              <span className="label">Bây giờ bạn cần</span>
              <SpeakButton text={speakText} label="Nghe" />
            </div>
            <h2 style={{ margin: '6px 0 0' }}>{currentSvc.name}</h2>
            {currentPlace && (
              <div className="where">
                <span style={{ color: 'var(--primary)', verticalAlign: '-3px', marginRight: 6 }}><PinIcon size={26} /></span>{currentPlace.code ? `Phòng ${currentPlace.code}` : currentPlace.name}
                <small>{[currentPlace.code ? currentPlace.name : null, currentPlace.floor ? `Tầng ${currentPlace.floor}` : null, currentPlace.building].filter(Boolean).join(' · ')}</small>
              </div>
            )}
            {wait !== null && (
              <span className={`chip ${wait >= 30 ? 'busy' : 'ok'}`}>{wait === 0 ? 'Gần như không phải chờ' : `Chờ khoảng ${wait} phút`}</span>
            )}

            {currentSvc.preparation && <div className="prep"><b>Lưu ý:</b> {currentSvc.preparation}</div>}

            {reasons.length > 0 && (
              <ul className="why" aria-label="Vì sao làm bước này">
                {reasons.map((r) => <li key={r}>{r}</li>)}
              </ul>
            )}

            {firstLeg && !showRoute && (
              <button type="button" className="first-leg" style={{ width: '100%', border: 'none', textAlign: 'left', cursor: 'pointer', font: 'inherit' }} onClick={() => setShowRoute(true)}>
                <span className="icon"><DirectionIcon icon={firstLeg.icon} size={30} /></span>
                <span className="grow">
                  <b>{firstLeg.instruction}</b>
                  <br />
                  <span className="small muted">Xem đủ {route!.legs.length} chặng đường đi ›</span>
                </span>
              </button>
            )}
            {route && route.legs.length === 0 && <div className="success" style={{ marginTop: 10, marginBottom: 0 }}>Bạn đang ở đúng phòng này.</div>}

            {canAct && !confirming && (
              <button type="button" className="btn huge primary" style={{ marginTop: 12 }} onClick={() => setConfirming(true)}>
                ✓ Tôi đã xong bước này
              </button>
            )}
            {canAct && confirming && (
              <div className="card" style={{ marginTop: 12, marginBottom: 0 }}>
                <p><b>Bạn đã làm xong “{currentSvc.name}”?</b></p>
                <div className="row">
                  <button type="button" className="btn primary grow" disabled={action.busy} onClick={() => void complete()}>
                    Đúng, đã xong
                  </button>
                  <button type="button" className="btn grow" onClick={() => setConfirming(false)}>Chưa</button>
                </div>
              </div>
            )}

            {upcomingSvc && <p className="next-up">Tiếp theo: <b>{upcomingSvc.name}</b></p>}
          </div>
        )}

        {current && currentPlace && showRoute && (
          <section aria-label="Chỉ đường" style={{ marginBottom: 12 }}>
            <div className="row between" style={{ marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>Đường đến {currentPlace.code ? `phòng ${currentPlace.code}` : currentPlace.name}</h3>
              <button type="button" className="btn small" onClick={() => setShowRoute(false)}>Thu gọn</button>
            </div>
            <RouteView key={current.id + currentPlace.id} map={map} destinationId={currentPlace.id} startId={startId} />
          </section>
        )}

        <details className="fold">
          <summary>Xem cả lộ trình ({steps.length} bước)</summary>
          <div className="fold-body">
            <ol className="steps">
              {steps.map((s, i) => {
                const sv = svc(s)
                const p = placeOf(s)
                return (
                  <li key={s.id} className={`step ${s.status}`}>
                    <div className="dot">{s.status === 'done' ? '✓' : i + 1}</div>
                    <div>
                      <div className="title">{sv?.name ?? 'Dịch vụ'}</div>
                      {p && <div className="muted small">{placeLabel(p)}</div>}
                      {s.status === 'current' && <span className="badge current">Đang làm</span>}
                      {s.status === 'skipped' && <span className="badge skipped">Bỏ qua</span>}
                    </div>
                  </li>
                )
              })}
            </ol>
            <p className="muted small" style={{ margin: 0 }}>
              Thứ tự các xét nghiệm, chụp chiếu có thể được đổi để bạn ít phải chờ, theo quy định của bệnh viện.
            </p>
          </div>
        </details>

        <p className="muted small" style={{ textAlign: 'center' }}>
          Trang tự cập nhật. Giữ lại phiếu có mã QR để mở lại bất cứ lúc nào.
          {hospital?.hotline && (
            <>
              <br />
              Cần giúp? Gọi <a href={`tel:${hospital.hotline.replace(/\s/g, '')}`}>{hospital.hotline}</a>
            </>
          )}
        </p>
      </div>
    </div>
  )
}

/** Điểm xuất phát = phòng của bước đã xong gần nhất */
function previousPlaceId(steps: VisitStep[], current: VisitStep, map: HospitalMap): string | null {
  const before = steps.filter((s) => s.status === 'done' && s.id !== current.id).sort((a, b) => a.position - b.position)
  for (let i = before.length - 1; i >= 0; i--) {
    const pid = before[i].place_id ?? map.services.find((x) => x.id === before[i].service_id)?.place_id
    if (pid) return pid
  }
  return null
}
