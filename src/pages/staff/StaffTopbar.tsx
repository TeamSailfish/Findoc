import { Link } from 'react-router-dom'
import { api, isDemo } from '../../data'
import { useAuth } from '../../auth'
import { Logo } from '../../components/common'

export function StaffTopbar({ title }: { title?: string }) {
  const { user } = useAuth()
  return (
    <div className="topbar no-print">
      <Link to="/app" className="brand row" style={{ gap: 10 }}><Logo size={36} />Findoc</Link>
      {title && <span>· {title}</span>}
      {isDemo && <span className="badge">DEMO</span>}
      <span className="spacer" />
      {user && <small>{user.email}</small>}
      {user && (
        <button type="button" className="btn small" onClick={() => void api.signOut()}>
          Đăng xuất
        </button>
      )}
    </div>
  )
}
