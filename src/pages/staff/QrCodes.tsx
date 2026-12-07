import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { appUrl } from '../../components/common'
import { useHospital } from './HospitalLayout'
import { placeLabel } from '../../lib/route'
import { PLACE_KIND_LABEL } from './Places'

/** In mã QR dán tại các điểm (sảnh, thang máy, ngã rẽ). Quét vào: bệnh nhân biết mình đang ở đâu và tìm đường. */
export default function QrCodes() {
  const { hospital, map } = useHospital()
  const sorted = [...map.places].sort((a, b) => (a.floor ?? '').localeCompare(b.floor ?? '') || a.name.localeCompare(b.name, 'vi'))
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(map.places.filter((p) => ['entrance', 'junction', 'elevator', 'stairs', 'counter'].includes(p.kind)).map((p) => p.id)),
  )
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const general = appUrl(`/h/${hospital.slug}`)

  return (
    <div>
      <div className="no-print">
        <div className="page-head" style={{ marginTop: 0 }}><h1>In mã QR</h1></div>
        <p className="muted">
          Dán mã QR ở sảnh, cửa thang máy, ngã rẽ hành lang. Bệnh nhân quét là biết mình đang đứng ở đâu và tìm được đường đến nơi cần đến.
          Chọn các điểm cần in rồi bấm In.
        </p>
        <div className="card">
          <div className="row" style={{ marginBottom: 8 }}>
            <button type="button" className="btn small" onClick={() => setSelected(new Set(map.places.map((p) => p.id)))}>Chọn tất cả</button>
            <button type="button" className="btn small" onClick={() => setSelected(new Set())}>Bỏ chọn</button>
            <span className="grow" />
            <button type="button" className="btn primary" onClick={() => window.print()}>In {selected.size + 1} mã</button>
          </div>
          <div className="grid2" style={{ gap: 4 }}>
            {sorted.map((p) => (
              <label key={p.id} className="check" style={{ marginBottom: 0 }}>
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} />
                <span>{p.name} <span className="muted small">· {PLACE_KIND_LABEL[p.kind]}{p.floor ? ` · T${p.floor}` : ''}</span></span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="place-qr-grid">
        <div className="place-qr">
          <b>{hospital.name}</b>
          <QRCodeSVG value={general} level="M" marginSize={2} />
          <div style={{ fontWeight: 800 }}>TÌM PHÒNG KHÁM</div>
          <div className="small">Quét mã để được chỉ đường</div>
        </div>
        {sorted
          .filter((p) => selected.has(p.id))
          .map((p) => (
            <div className="place-qr" key={p.id}>
              <b>{hospital.name}</b>
              <QRCodeSVG value={appUrl(`/h/${hospital.slug}?tai=${p.id}`)} level="M" marginSize={2} />
              <div style={{ fontWeight: 800 }}>BẠN ĐANG Ở: {p.name.toUpperCase()}</div>
              <div className="small">{placeLabel(p)}</div>
              <div className="small">Quét mã để tìm đường đến phòng khác</div>
            </div>
          ))}
      </div>
    </div>
  )
}
