import { useState, type FormEvent } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { api, isDemo } from '../../data'
import { ErrorBox, useAction } from '../../components/common'
import { useAuth } from '../../auth'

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
    <div className="narrow" style={{ maxWidth: 420, paddingTop: 40 }}>
      <Link to="/">← Findoc</Link>
      <div className="card" style={{ marginTop: 12 }}>
        <h1>{mode === 'in' ? 'Đăng nhập' : 'Tạo tài khoản'}</h1>
        {isDemo && <div className="notice small">Chế độ Demo: nhập email bất kỳ, không cần mật khẩu.</div>}
        <ErrorBox error={action.error} />
        {info && <div className="success">{info}</div>}
        <form onSubmit={submit}>
          <label className="field">
            <span>Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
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
              />
            </label>
          )}
          <button className="btn primary" style={{ width: '100%' }} disabled={action.busy}>
            {mode === 'in' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>
        </form>
        {!isDemo && (
          <p className="small" style={{ marginTop: 12 }}>
            {mode === 'in' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? '}
            <button type="button" className="btn ghost small" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
              {mode === 'in' ? 'Tạo tài khoản' : 'Đăng nhập'}
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
