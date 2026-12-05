import { createContext, useContext } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { api } from '../../data'
import { ErrorBox, Loading, useLoad } from '../../components/common'
import { StaffTopbar } from './StaffTopbar'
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
  const tabs: [string, string, boolean][] = [
    ['', 'Lượt khám', true],
    ['diem', 'Điểm & phòng', isAdmin],
    ['duong-di', 'Đường đi', isAdmin],
    ['dich-vu', 'Dịch vụ', isAdmin],
    ['luong-kham', 'Luồng khám mẫu', isAdmin],
    ['ma-qr', 'In mã QR', true],
    ['cai-dat', 'Cài đặt', isAdmin],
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
      <StaffTopbar title={hospital.name} />
      <nav className="tabs no-print">
        {tabs
          .filter(([, , show]) => show)
          .map(([path, label]) => (
            <NavLink key={path} to={`/app/${hid}${path ? '/' + path : ''}`} end={path === ''}>
              {label}
            </NavLink>
          ))}
        <Link to="/app?tatca=1">Đổi bệnh viện</Link>
      </nav>
      <div className="container">
        <Outlet />
      </div>
    </Ctx.Provider>
  )
}
