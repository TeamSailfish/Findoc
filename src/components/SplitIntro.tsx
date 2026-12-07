import { Link } from 'react-router-dom'
import { Logo } from './common'

/** Cột giới thiệu bên trái (trang chủ, đăng nhập) */
export function SplitIntro() {
  return (
    <aside className="split-intro">
      <Link to="/" className="brand">
        <Logo size={44} />
        Findoc
      </Link>
      <h1>Không còn lạc</h1>
      <p className="lead">trong bệnh viện.</p>
      <p>Người bệnh quét mã QR là biết bước tiếp theo phải làm gì, ở phòng nào và đi đường nào. Không cần cài ứng dụng.</p>
    </aside>
  )
}
