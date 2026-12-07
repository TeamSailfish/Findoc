import { useState, type FormEvent } from 'react'
import { api, isDemo } from '../../data'
import { ErrorBox, Loading, appUrl, useAction, useLoad } from '../../components/common'
import { useHospital } from './HospitalLayout'
import { useAuth } from '../../auth'
import { HisSettings } from '../../components/HisSettings'
import type { Role } from '../../lib/types'

export default function Settings() {
  const { hospital, reloadHospital, map } = useHospital()
  const { user } = useAuth()
  const [h, setH] = useState(hospital)
  const [saved, setSaved] = useState(false)
  const info = useAction()
  const members = useLoad(() => api.listMembers(hospital.id), [hospital.id])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('staff')
  const mem = useAction()

  const saveInfo = (e: FormEvent) => {
    e.preventDefault()
    setSaved(false)
    void info.run(async () => {
      await api.updateHospital({ ...h, his_config: hospital.his_config })
      await reloadHospital()
      setSaved(true)
    })
  }

  const addMember = (e: FormEvent) => {
    e.preventDefault()
    void mem.run(async () => {
      await api.addMember(hospital.id, email, role)
      setEmail('')
      await members.reload(true)
    })
  }

  return (
    <div>
      <div className="page-head"><h1>Cài đặt</h1></div>
      <form className="card" onSubmit={saveInfo}>
        <h3>Thông tin bệnh viện</h3>
        <ErrorBox error={info.error} />
        {saved && <div className="success">Đã lưu.</div>}
        <div className="grid2">
          <label className="field">
            <span>Tên bệnh viện</span>
            <input required value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} />
          </label>
          <label className="field">
            <span>Đường dây hỗ trợ</span>
            <input value={h.hotline ?? ''} onChange={(e) => setH({ ...h, hotline: e.target.value || null })} />
          </label>
        </div>
        <label className="field">
          <span>Địa chỉ</span>
          <input value={h.address ?? ''} onChange={(e) => setH({ ...h, address: e.target.value || null })} />
        </label>
        <p className="small muted">
          Trang công khai cho bệnh nhân: <a href={appUrl(`/h/${hospital.slug}`)} target="_blank" rel="noreferrer">{appUrl(`/h/${hospital.slug}`)}</a>
        </p>
        <button className="btn primary" disabled={info.busy}>Lưu</button>
      </form>

      <HisSettings hospital={hospital} services={map.services} onSaved={reloadHospital} />

      <div className="card">
        <h3>Thành viên</h3>
        <p className="muted small">
          <b>Quản trị</b>: sửa sơ đồ, dịch vụ, luồng khám, thành viên, xuất dữ liệu. <b>Nhân viên</b>: tạo và cập nhật lượt khám.
          {!isDemo && ' Người được thêm phải tạo tài khoản Findoc bằng email đó trước.'}
        </p>
        <ErrorBox error={mem.error || members.error} />
        {members.loading && <Loading />}
        <table className="table">
          <tbody>
            {members.data?.map((m) => (
              <tr key={m.user_id}>
                <td>{m.email}</td>
                <td>
                  <select
                    value={m.role}
                    disabled={m.user_id === user?.id}
                    onChange={(e) =>
                      void mem.run(async () => {
                        await api.addMember(hospital.id, m.email, e.target.value as Role)
                        await members.reload(true)
                      })
                    }
                  >
                    <option value="admin">Quản trị</option>
                    <option value="staff">Nhân viên</option>
                  </select>
                </td>
                <td>
                  {m.user_id !== user?.id && (
                    <button
                      type="button"
                      className="btn small danger"
                      onClick={() => {
                        if (confirm(`Gỡ ${m.email} khỏi bệnh viện?`)) {
                          void mem.run(async () => {
                            await api.removeMember(hospital.id, m.user_id)
                            await members.reload(true)
                          })
                        }
                      }}
                    >
                      Gỡ
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form className="row" onSubmit={addMember} style={{ marginTop: 12 }}>
          <input type="email" required placeholder="email@benhvien.vn" value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 2, width: 'auto' }} />
          <select value={role} onChange={(e) => setRole(e.target.value as Role)} style={{ flex: 1, width: 'auto' }}>
            <option value="staff">Nhân viên</option>
            <option value="admin">Quản trị</option>
          </select>
          <button className="btn primary" disabled={mem.busy}>Thêm</button>
        </form>
      </div>
    </div>
  )
}
