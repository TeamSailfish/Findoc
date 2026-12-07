import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { api, isDemo } from '../../data'
import { ErrorBox, useAction } from '../../components/common'
import { useAuth } from '../../auth'
import { SplitIntro } from '../../components/SplitIntro'

export default function Login() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const next = params.get('sau') || '/app'
  const [email, setEmail] = useState(isDemo ? 'dieuduong@demo.vn' : '')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [info, setInfo] = useState<string | null>(null)
  const action = useAction()

  if (user) return <Navigate to={next} replace />

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setInfo(null)
    void action.run(async () => {
      if (mode === 'in') await api.signIn(email, password)
      else {
        const r = await api.signUp(email, password)
        if (r.needsConfirm) setInfo('Đã gửi email xác nhận. Mở email, bấm xác nhận rồi quay lại đăng nhập.')
      }
    })
  }

  return (
    <div className="split">
      <SplitIntro />
      <main className="split-main">
        <div className="panel">
          <h1>{mode === 'in' ? 'Chào mừng trở lại' : 'Tạo tài khoản'}</h1>
          <p className="muted" style={{ marginBottom: 24 }}>
            {mode === 'in' ? 'Đăng nhập để quản lý lượt khám của bệnh viện.' : 'Tạo tài khoản để quản lý bệnh viện trên Findoc.'}
          </p>
          {isDemo && <div className="notice small">Chế độ Demo: nhập email bất kỳ, không cần mật khẩu.</div>}
          <ErrorBox error={action.error} />
          {info && <div className="success">{info}</div>}
          <form onSubmit={submit}>
            <label className="field">
              <span>Email</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="ten@benhvien.vn" />
            </label>
            {!isDemo && (
              <label className="field">
                <span>Mật khẩu</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                  placeholder="Ít nhất 8 ký tự"
                />
              </label>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
              <button className="btn primary" disabled={action.busy}>
                {mode === 'in' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </button>
            </div>
          </form>
          {!isDemo && (
            <p className="muted" style={{ marginTop: 28, marginBottom: 0 }}>
              {mode === 'in' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
              <button type="button" className="btn ghost small" style={{ padding: '0 4px', minHeight: 0 }} onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
                {mode === 'in' ? 'Đăng ký' : 'Đăng nhập'}
              </button>
            </p>
          )}
          <p className="muted small" style={{ marginTop: 8, marginBottom: 0 }}>Tài khoản dành cho quản trị viên và nhân viên bệnh viện.</p>
        </div>
      </main>
    </div>
  )
}
