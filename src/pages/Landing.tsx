import { Link } from 'react-router-dom'
import { isDemo, DemoApi } from '../data'
import { DEMO_VISIT_TOKEN } from '../data/demoSeed'

export default function Landing() {
  return (
    <div>
      <div className="landing-hero">
        <h1>Findoc</h1>
        <p>Chỉ dẫn khám bệnh trong bệnh viện. Bệnh nhân quét mã QR là biết bước tiếp theo phải làm gì và đi đường nào, không cần cài ứng dụng.</p>
        <div className="row" style={{ justifyContent: 'center', marginTop: 20 }}>
          <Link className="btn" to="/dang-nhap">Đăng nhập cho bệnh viện</Link>
        </div>
      </div>

      <div className="container">
        {isDemo && (
          <div className="notice">
            Đang chạy <b>chế độ Demo</b>: dữ liệu lưu trong trình duyệt này, đăng nhập bằng email bất kỳ.{' '}
            <button
              type="button"
              className="btn small"
              onClick={() => {
                DemoApi.reset()
                window.location.reload()
              }}
            >
              Đặt lại dữ liệu demo
            </button>
          </div>
        )}

        <div className="grid2" style={{ marginTop: 16 }}>
          <div className="card">
            <h3>👵 Bệnh nhân: lộ trình khám</h3>
            <p className="muted">Phiếu khám có mã QR. Quét vào là thấy danh sách các bước, bước đang làm và đường đi tới phòng.</p>
            <Link className="btn primary" to={`/v/${DEMO_VISIT_TOKEN}`}>Xem thử lộ trình mẫu</Link>
          </div>
          <div className="card">
            <h3>🧭 Bệnh nhân: tìm phòng</h3>
            <p className="muted">QR dán ở sảnh, thang máy, ngã rẽ. Quét vào, gõ “lấy máu” là có chỉ đường từng chặng.</p>
            <Link className="btn primary" to="/h/demo?tai=lobby">Thử quét QR ở sảnh</Link>
          </div>
          <div className="card">
            <h3>👩‍⚕️ Nhân viên tiếp đón</h3>
            <p className="muted">Tạo lượt khám trong 10 giây từ luồng khám mẫu, in phiếu QR, đánh dấu các bước đã xong, xuất danh sách.</p>
            <Link className="btn primary" to="/app">Mở trang quản trị</Link>
          </div>
        </div>

        <div className="card" style={{ marginTop: 8 }}>
          <h3>Cách hoạt động</h3>
          <ol>
            <li>Bệnh viện nhập sơ đồ: các điểm (phòng, quầy, thang máy) và đoạn đường nối chúng, kèm ảnh chụp thực tế.</li>
            <li>Nhân viên tiếp đón tạo lượt khám, chọn luồng khám và in phiếu có mã QR.</li>
            <li>Bệnh nhân quét QR, đi theo chỉ dẫn. Mỗi bước xong, bác sĩ/điều dưỡng hoặc bệnh nhân bấm “Đã xong”.</li>
            <li>Bệnh viện xem thống kê và xuất danh sách lượt khám (CSV/Excel).</li>
          </ol>
        </div>
      </div>
    </div>
  )
}
