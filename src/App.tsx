import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { AuthProvider, RequireAuth } from './auth'
import { Loading } from './components/common'
import Landing from './pages/Landing'
import HospitalHome from './pages/public/HospitalHome'
import Directions from './pages/public/Directions'
import VisitPage from './pages/public/VisitPage'

// Trang nhân viên tải riêng để trang bệnh nhân nhẹ, mở nhanh trên mạng yếu
const Login = lazy(() => import('./pages/staff/Login'))
const AppHome = lazy(() => import('./pages/staff/AppHome'))
const HospitalLayout = lazy(() => import('./pages/staff/HospitalLayout'))
const Visits = lazy(() => import('./pages/staff/Visits'))
const NewVisit = lazy(() => import('./pages/staff/NewVisit'))
const VisitDetail = lazy(() => import('./pages/staff/VisitDetail'))
const Places = lazy(() => import('./pages/staff/Places'))
const Paths = lazy(() => import('./pages/staff/Paths'))
const Services = lazy(() => import('./pages/staff/Services'))
const Templates = lazy(() => import('./pages/staff/Templates'))
const QrCodes = lazy(() => import('./pages/staff/QrCodes'))
const Settings = lazy(() => import('./pages/staff/Settings'))

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <Suspense fallback={<div className="container"><Loading /></div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/v/:token" element={<VisitPage />} />
            <Route path="/h/:slug" element={<HospitalHome />} />
            <Route path="/h/:slug/den/:placeId" element={<Directions />} />
            <Route path="/dang-nhap" element={<Login />} />
            <Route path="/app" element={<RequireAuth><AppHome /></RequireAuth>} />
            <Route path="/app/:hid" element={<RequireAuth><HospitalLayout /></RequireAuth>}>
              <Route index element={<Visits />} />
              <Route path="moi" element={<NewVisit />} />
              <Route path="luot/:vid" element={<VisitDetail />} />
              <Route path="diem" element={<Places />} />
              <Route path="duong-di" element={<Paths />} />
              <Route path="dich-vu" element={<Services />} />
              <Route path="luong-kham" element={<Templates />} />
              <Route path="ma-qr" element={<QrCodes />} />
              <Route path="cai-dat" element={<Settings />} />
            </Route>
            <Route
              path="*"
              element={
                <div className="narrow">
                  <h1>Không tìm thấy trang</h1>
                  <Link to="/">Về trang chủ</Link>
                </div>
              }
            />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
