import { Link } from 'react-router-dom'
import { isDemo, DemoApi } from '../data'
import { DEMO_VISIT_TOKEN } from '../data/demoSeed'
import { NavIcon } from '../components/common'
import { SplitIntro } from '../components/SplitIntro'

export default function Landing() {
  return (
    <div className="split">
      <SplitIntro />
      <main className="split-main" style={{ alignItems: 'flex-start' }}>
        <div style={{ width: '100%', maxWidth: 760, paddingTop: 24 }}>
          <div className="page-head">
            <div>
              <h1>Dùng thử Findoc</h1>
              <p>Ba góc nhìn: người bệnh, bảng chỉ dẫn tại chỗ, và nhân viên bệnh viện.</p>
            </div>
            <Link className="btn" to="/dang-nhap">Đăng nhập</Link>
          </div>

          {isDemo && (
            <div className="notice small row between">
              <span>Đang chạy <b>chế độ Demo</b>: dữ liệu mẫu lưu trong trình duyệt này.</span>
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  DemoApi.reset()
                  window.location.reload()
                }}
              >
                Đặt lại dữ liệu
              </button>
            </div>
          )}

          <div className="feature-grid">
            <div className="card feature" style={{ marginBottom: 0 }}>
              <div className="ic"><NavIcon name="visits" /></div>
              <h3>Lộ trình khám</h3>
              <p className="muted small">Quét QR trên phiếu: việc cần làm bây giờ, phòng nào, chờ bao lâu, đi đường nào.</p>
              <Link className="btn primary small" to={`/v/${DEMO_VISIT_TOKEN}`}>Xem như người bệnh</Link>
            </div>
            <div className="card feature" style={{ marginBottom: 0 }}>
              <div className="ic"><NavIcon name="places" /></div>
              <h3>Tìm phòng</h3>
              <p className="muted small">QR dán ở sảnh, thang máy. Gõ “lấy máu” là có chỉ đường từng chặng.</p>
              <Link className="btn small" to="/h/demo?tai=lobby">Quét thử ở sảnh</Link>
            </div>
            <div className="card feature" style={{ marginBottom: 0 }}>
              <div className="ic"><NavIcon name="settings" /></div>
              <h3>Bệnh viện</h3>
              <p className="muted small">Đọc chỉ định từ HIS, sắp thứ tự khám tối ưu, in phiếu QR, xem phòng nào đang đông.</p>
              <Link className="btn small" to="/app">Mở trang quản trị</Link>
            </div>
          </div>

          <div className="card" style={{ marginTop: 14 }}>
            <h3>Cách hoạt động</h3>
            <ol className="muted" style={{ margin: 0, paddingLeft: 20 }}>
              <li>Bệnh viện nhập sơ đồ phòng, đường đi và danh mục dịch vụ (kèm mã HIS).</li>
              <li>Lễ tân đọc phiếu chỉ định hoặc dữ liệu HIS. Findoc sắp thứ tự khám và in phiếu QR.</li>
              <li>Người bệnh quét QR, đi theo chỉ dẫn. Xong mỗi bước, Findoc chọn bước tiếp theo và phòng vắng nhất.</li>
            </ol>
          </div>
        </div>
      </main>
    </div>
  )
}
