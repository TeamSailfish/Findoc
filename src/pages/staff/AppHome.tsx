import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../data'
import { ErrorBox, Loading, useAction, useLoad } from '../../components/common'
import { StaffTopbar } from './StaffTopbar'

/** Chọn bệnh viện (một tài khoản có thể thuộc nhiều bệnh viện) hoặc tạo bệnh viện mới */
export default function AppHome() {
  const { data, error, loading } = useLoad(() => api.myHospitals(), [])
  const [slug, setSlug] = useState('')
  const [name, setName] = useState('')
  const action = useAction()
  const nav = useNavigate()
  const [params] = useSearchParams()

  if (loading) return <div className="container"><Loading /></div>
  if (data && data.length === 1 && !params.get('tatca')) return <Navigate to={`/app/${data[0].hospital.id}`} replace />

  const create = (e: FormEvent) => {
    e.preventDefault()
    void action.run(async () => {
      const id = await api.createHospital(slug.trim(), name.trim())
      nav(`/app/${id}/diem`)
    })
  }

  return (
    <>
      <StaffTopbar />
      <div className="container">
        <ErrorBox error={error} />
        {data && data.length > 0 && (
          <div className="card">
            <h2>Chọn bệnh viện</h2>
            <ul>
              {data.map((m) => (
                <li key={m.hospital.id}>
                  <Link to={`/app/${m.hospital.id}`}>{m.hospital.name}</Link>{' '}
                  <span className="badge">{m.role === 'admin' ? 'Quản trị' : 'Nhân viên'}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {data && data.length === 0 && (
          <div className="notice">
            Tài khoản của bạn chưa thuộc bệnh viện nào. Nếu bạn là nhân viên, hãy nhờ quản trị viên bệnh viện thêm email của bạn.
            Nếu bạn đại diện bệnh viện mới, tạo bệnh viện bên dưới.
          </div>
        )}
        <div className="card">
          <h2>Tạo bệnh viện mới</h2>
          <ErrorBox error={action.error} />
          <form onSubmit={create}>
            <div className="grid2">
              <label className="field">
                <span>Tên bệnh viện</span>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Bệnh viện Đa khoa tỉnh…" />
              </label>
              <label className="field">
                <span>Mã ngắn (dùng trong đường link)</span>
                <input
                  required
                  pattern="[a-z0-9][a-z0-9\-]{1,40}"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase())}
                  placeholder="bvdk-tinh"
                />
              </label>
            </div>
            <button className="btn primary" disabled={action.busy}>Tạo bệnh viện</button>
          </form>
        </div>
      </div>
    </>
  )
}
