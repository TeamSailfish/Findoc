import { createContext, useContext } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { api, isDemo } from '../../data'
import { ErrorBox, Loading, Logo, NavIcon, useLoad } from '../../components/common'
import { StaffTopbar } from './StaffTopbar'
import { useAuth } from '../../auth'
import type { Hospital, HospitalMap, Role } from '../../lib/types'

interface HospitalCtx {
  hospital: Hospital
  role: Role
  map: HospitalMap
  reloadMap: () => Promise<void>
  reloadHospital: () => Promise<void>
}

const Ctx = createContext<HospitalCtx | null>(null)

export function useHospital() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useHospital ngoài HospitalLayout')
  return c
}

export default function HospitalLayout() {
  const { hid = '' } = useParams()
  const { user } = useAuth()
  const info = useLoad(async () => {
    const list = await api.myHospitals()
    return list.find((m) => m.hospital.id === hid) ?? null
  }, [hid])
  const map = useLoad(() => api.getMap(hid), [hid])

  if (info.loading || map.loading) return <div className="container"><Loading /></div>
  if (info.error || map.error) return <div className="container"><ErrorBox error={info.error || map.error} /></div>
  if (!info.data) {
    return (
      <>
        <StaffTopbar />
        <div className="container"><div className="error">Bạn không có quyền truy cập bệnh viện này.</div></div>
      </>
    )
  }

  const { hospital, role } = info.data
  const isAdmin = role === 'admin'
  const tabs: [string, string, string, boolean][] = [
    ['', 'Lượt khám', 'visits', true],
    ['diem', 'Điểm & phòng', 'places', isAdmin],
    ['duong-di', 'Đường đi', 'paths', isAdmin],
    ['dich-vu', 'Dịch vụ', 'services', isAdmin],
    ['luong-kham', 'Luồng khám', 'templates', isAdmin],
    ['ma-qr', 'Mã QR', 'qr', true],
    ['cai-dat', 'Cài đặt', 'settings', isAdmin],
  ]

  return (
    <Ctx.Provider
      value={{
        hospital,
        role,
        map: map.data!,
        reloadMap: () => map.reload(true),
        reloadHospital: () => info.reload(true),
      }}
    >
      <div className="app-shell">
        <nav className="rail no-print" aria-label="Điều hướng">
          <Link to={`/app/${hid}`} title="Findoc">
            <Logo />
          </Link>
          {tabs
            .filter(([, , , show]) => show)
            .map(([path, label, icon]) => (
              <NavLink key={path} to={`/app/${hid}${path ? '/' + path : ''}`} end={path === ''} className={({ isActive }) => `rail-item${isActive ? ' active' : ''}`}>
                <span className="ic"><NavIcon name={icon} /></span>
                {label}
              </NavLink>
            ))}
          <div className="rail-foot">
            <Link to="/app?tatca=1" className="rail-item" title="Đổi bệnh viện">
              <span className="ic"><NavIcon name="switch" /></span>
              Đổi BV
            </Link>
            <button type="button" className="rail-item" onClick={() => void api.signOut()} title={user?.email}>
              <span className="ic"><NavIcon name="logout" /></span>
              Đăng xuất
            </button>
          </div>
        </nav>
        <main className="app-main">
          <p className="hospital-name" style={{ marginTop: 6 }}>
            {hospital.name}
            {isDemo && <span className="badge" style={{ marginLeft: 8 }}>DEMO</span>}
          </p>
          <Outlet />
        </main>
      </div>
    </Ctx.Provider>
  )
}
