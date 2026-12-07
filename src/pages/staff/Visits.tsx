import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../data'
import { Empty, ErrorBox, Loading, formatTime, useLoad } from '../../components/common'
import { useHospital } from './HospitalLayout'
import { VISIT_STATUS_LABEL } from '../../lib/visitLogic'
import { downloadText, visitsToCsv } from '../../lib/csv'
import type { VisitStatus } from '../../lib/types'

function dayStart(d: string) {
  return new Date(d + 'T00:00:00').toISOString()
}
function nextDay(d: string) {
  const x = new Date(d + 'T00:00:00')
  x.setDate(x.getDate() + 1)
  return x.toISOString()
}
function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function Visits() {
  const { hospital, map, role } = useHospital()
  const [from, setFrom] = useState(today())
  const [to, setTo] = useState(today())
  const [status, setStatus] = useState<VisitStatus | 'all'>('all')
  const [q, setQ] = useState('')

  const { data, error, loading, reload } = useLoad(
    () => api.listVisits(hospital.id, { from: dayStart(from), to: nextDay(to), status }),
    [hospital.id, from, to, status],
  )

  const load = useLoad(() => api.getPlaceLoad(hospital.id), [hospital.id])
  const reloadLoad = load.reload
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void reload(true)
      void reloadLoad(true)
    }, 20000)
    return () => clearInterval(t)
  }, [reload, reloadLoad])
  const busiest = Object.entries(load.data ?? {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id, n]) => ({ place: map.places.find((p) => p.id === id), n }))
    .filter((x) => x.place)

  const svcName = (id: string) => map.services.find((s) => s.id === id)?.name ?? '—'
  const list = (data ?? []).filter((v) => {
    if (!q.trim()) return true
    const hay = [v.ticket_no, v.patient_name, v.patient_code, v.patient_phone].join(' ').toLowerCase()
    return hay.includes(q.trim().toLowerCase())
  })
  const stats = {
    total: data?.length ?? 0,
    active: data?.filter((v) => v.status === 'active').length ?? 0,
    completed: data?.filter((v) => v.status === 'completed').length ?? 0,
  }

  return (
    <div>
      <div className="row between" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}>Lượt khám</h1>
        <div className="row">
          {role === 'admin' && (
            <button
              type="button"
              className="btn"
              disabled={!data?.length}
              onClick={() => downloadText(`findoc-luot-kham-${from}_${to}.csv`, visitsToCsv(list, map.services))}
            >
              ⬇ Xuất CSV (Excel)
            </button>
          )}
          <Link className="btn primary" to="moi">+ Tạo lượt khám</Link>
        </div>
      </div>

      <div className="card">
        <div className="row">
          <label className="field" style={{ marginBottom: 0 }}>
            <span>Từ ngày</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field" style={{ marginBottom: 0 }}>
            <span>Đến ngày</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <label className="field" style={{ marginBottom: 0 }}>
            <span>Trạng thái</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as VisitStatus | 'all')}>
              <option value="all">Tất cả</option>
              <option value="active">Đang khám</option>
              <option value="completed">Hoàn tất</option>
              <option value="cancelled">Đã huỷ</option>
            </select>
          </label>
          <label className="field grow" style={{ marginBottom: 0 }}>
            <span>Tìm</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Số phiếu, tên, mã BN, SĐT" />
          </label>
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          Tổng {stats.total} · Đang khám {stats.active} · Hoàn tất {stats.completed}
        </p>
      </div>

      {busiest.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>Độ đông các phòng lúc này</h3>
          <div className="row">
            {busiest.map(({ place, n }) => (
              <span key={place!.id} className={`chip ${n >= 5 ? 'busy' : n <= 1 ? 'ok' : ''}`}>
                {place!.code ? `P.${place!.code}` : place!.name}: {n} người
              </span>
            ))}
          </div>
          <p className="small muted" style={{ margin: '8px 0 0' }}>Findoc tự đưa người bệnh sang phòng vắng hơn khi một dịch vụ có nhiều phòng cùng làm.</p>
        </div>
      )}

      <ErrorBox error={error} />
      {loading && <Loading />}
      {!loading && list.length === 0 && <Empty>Chưa có lượt khám nào trong khoảng thời gian này.</Empty>}
      {list.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Giờ tạo</th>
                <th>Số phiếu</th>
                <th>Bệnh nhân</th>
                <th>Đang ở bước</th>
                <th>Tiến độ</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {list.map((v) => {
                const cur = v.steps.find((s) => s.status === 'current')
                const done = v.steps.filter((s) => s.status === 'done' || s.status === 'skipped').length
                return (
                  <tr key={v.id}>
                    <td>{formatTime(v.created_at)}</td>
                    <td>
                      <Link to={`luot/${v.id}`}><b>{v.ticket_no || 'Xem'}</b></Link>
                    </td>
                    <td>
                      {v.patient_name || <span className="muted">Ẩn danh</span>}
                      {v.patient_code && <div className="muted small">{v.patient_code}</div>}
                    </td>
                    <td>{cur ? svcName(cur.service_id) : '—'}</td>
                    <td>{done}/{v.steps.length}</td>
                    <td><span className={`badge ${v.status}`}>{VISIT_STATUS_LABEL[v.status]}</span></td>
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
