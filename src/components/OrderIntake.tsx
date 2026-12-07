import { useEffect, useRef, useState } from 'react'
import { api } from '../data'
import { ErrorBox, errorText } from './common'
import { matchItems, parseOrderText, type MatchResult, type ParsedOrder } from '../lib/his'
import type { HisConfig, Service } from '../lib/types'

type Mode = 'camera' | 'photo' | 'xml' | 'paste'

interface Props {
  services: Service[]
  config: HisConfig
  isAdmin: boolean
  /** Gọi khi đã đọc xong phiếu: danh sách dịch vụ (theo thứ tự trên phiếu) + thông tin bệnh nhân */
  onResult: (r: { serviceIds: string[]; order: ParsedOrder }) => void
  /** Sau khi quản trị viên lưu ánh xạ mới */
  onMappingSaved: () => Promise<void>
}

/**
 * Đọc phiếu chỉ định từ mọi nguồn và so khớp với danh mục dịch vụ của bệnh viện.
 * Mục nào chưa nhận ra: nhân viên chọn tay, quản trị viên có thể "ghi nhớ" để lần sau tự nhận.
 */
export function OrderIntake({ services, config, isAdmin, onResult, onMappingSaved }: Props) {
  const [mode, setMode] = useState<Mode>('paste')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [order, setOrder] = useState<ParsedOrder | null>(null)
  const [matches, setMatches] = useState<MatchResult[]>([])
  const [remember, setRemember] = useState<Record<number, boolean>>({})

  const analyze = (raw: string) => {
    setError(null)
    const o = parseOrderText(raw, config)
    if (!o.items.length) {
      setError(
        o.ticketNo || /^[A-Z0-9-]{3,30}$/i.test(raw.trim())
          ? `Mã này chỉ chứa số phiếu (${o.ticketNo ?? raw.trim()}), không có danh sách dịch vụ. Để tự lấy chỉ định theo số phiếu, bệnh viện cần bật kết nối API với HIS (Cài đặt → Kết nối HIS). Tạm thời hãy chụp phiếu hoặc dán nội dung.`
          : 'Không tìm thấy dịch vụ nào trong nội dung này. Kiểm tra lại ảnh / file, hoặc cấu hình đọc phiếu trong Cài đặt.',
      )
      setOrder(null)
      setMatches([])
      return
    }
    setOrder(o)
    setMatches(matchItems(o.items, services))
    setRemember({})
  }

  const setMatch = (i: number, serviceId: string | null) =>
    setMatches((m) => m.map((x, k) => (k === i ? { ...x, serviceId, confidence: serviceId ? 1 : 0, how: serviceId ? 'name' : null } : x)))

  const apply = async () => {
    if (!order) return
    setError(null)
    try {
      // Ghi nhớ ánh xạ mới cho lần sau (chỉ quản trị viên được sửa danh mục)
      const toSave = new Map<string, Service>()
      matches.forEach((m, i) => {
        if (!remember[i] || !m.serviceId) return
        const s = toSave.get(m.serviceId) ?? { ...services.find((x) => x.id === m.serviceId)! }
        if (m.item.code && !s.his_codes.includes(m.item.code)) s.his_codes = [...s.his_codes, m.item.code]
        else if (m.item.name && !s.aliases.includes(m.item.name)) s.aliases = [...s.aliases, m.item.name]
        toSave.set(s.id, s)
      })
      if (toSave.size) {
        for (const s of toSave.values()) await api.saveService(s)
        await onMappingSaved()
      }
      const ids: string[] = []
      for (const m of matches) if (m.serviceId && !ids.includes(m.serviceId)) ids.push(m.serviceId)
      if (!ids.length) throw new Error('Chưa có dịch vụ nào được chọn')
      onResult({ serviceIds: ids, order })
    } catch (e) {
      setError(errorText(e))
    }
  }

  const unmatched = matches.filter((m) => !m.serviceId).length

  return (
    <div>
      <div className="scan-tabs">
        {(
          [
            ['camera', '📷 Quét mã QR / mã vạch'],
            ['photo', '🖼 Chụp phiếu (đọc chữ)'],
            ['xml', '📄 File XML từ HIS'],
            ['paste', '⌨️ Dán nội dung'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button key={m} type="button" className={`btn small ${mode === m ? 'primary' : ''}`} onClick={() => setMode(m)}>
            {label}
          </button>
        ))}
      </div>

      {mode === 'camera' && <CameraScanner onText={analyze} />}

      {mode === 'photo' && (
        <div>
          <p className="small muted">
            Chụp rõ phần danh sách dịch vụ trên phiếu chỉ định. Findoc đọc chữ ngay trên máy (lần đầu cần tải bộ đọc tiếng Việt, khoảng vài MB).
          </p>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              setBusy('Đang đọc chữ trên ảnh… (có thể mất 10–30 giây)')
              setError(null)
              try {
                const { createWorker } = await import('tesseract.js')
                const worker = await createWorker('vie')
                const { data } = await worker.recognize(f)
                await worker.terminate()
                setText(data.text)
                analyze(data.text)
              } catch (err) {
                setError('Không đọc được chữ trên ảnh: ' + errorText(err) + '. Bạn có thể dán nội dung bằng tay.')
              } finally {
                setBusy(null)
              }
            }}
          />
        </div>
      )}

      {mode === 'xml' && (
        <div>
          <p className="small muted">
            File XML theo chuẩn dữ liệu đầu ra của Bộ Y tế (QĐ 130/QĐ-BYT): bảng 1 (thông tin người bệnh) và bảng 3 (dịch vụ kỹ thuật), hoặc file gói giám định.
            Mọi phần mềm HIS khám BHYT đều xuất được định dạng này.
          </p>
          <input
            type="file"
            accept=".xml,text/xml,application/xml"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              const t = await f.text()
              setText(t.slice(0, 20000))
              analyze(t)
            }}
          />
        </div>
      )}

      {mode === 'paste' && (
        <div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Dán nội dung phiếu chỉ định, nội dung mã QR, JSON hoặc XML từ HIS.\nVí dụ:\nSố phiếu: A015\n1  Định lượng Glucose\n2  Siêu âm ổ bụng tổng quát'}
            style={{ minHeight: 140, fontFamily: 'ui-monospace, monospace', fontSize: '.9rem' }}
          />
          <button type="button" className="btn" style={{ marginTop: 8 }} disabled={!text.trim()} onClick={() => analyze(text)}>
            Đọc nội dung
          </button>
        </div>
      )}

      {busy && <p className="notice">{busy}</p>}
      <ErrorBox error={error} />

      {order && (
        <div className="card" style={{ marginTop: 12, marginBottom: 0 }}>
          <div className="row between">
            <h3 style={{ margin: 0 }}>Kết quả đọc phiếu</h3>
            <span className="muted small">
              Nguồn: {order.source === 'xml' ? 'XML chuẩn BYT' : order.source === 'json' ? 'JSON' : 'chữ / mã QR'}
            </span>
          </div>
          {(order.ticketNo || order.patientCode || order.patientName) && (
            <p className="small">
              {order.ticketNo && <>Số phiếu: <b>{order.ticketNo}</b> · </>}
              {order.patientCode && <>Mã BN: <b>{order.patientCode}</b> · </>}
              {order.patientName && <>Họ tên: <b>{order.patientName}</b></>}
            </p>
          )}
          {matches.map((m, i) => (
            <div key={i} className="match-row">
              <div className="small">
                {m.item.code && <code>{m.item.code}</code>} {m.item.name ?? (!m.item.code ? m.item.raw : '')}
                <div>
                  {m.how === 'code' && <span className="chip ok">Khớp mã</span>}
                  {(m.how === 'name' || m.how === 'alias') && <span className="chip ok">Khớp tên</span>}
                  {m.how === 'fuzzy' && <span className="chip">Gần đúng {Math.round(m.confidence * 100)}% – kiểm tra lại</span>}
                  {!m.serviceId && <span className="chip busy">Chưa nhận ra</span>}
                </div>
              </div>
              <div>
                <select value={m.serviceId ?? ''} onChange={(e) => setMatch(i, e.target.value || null)}>
                  <option value="">— Bỏ qua dòng này —</option>
                  {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {isAdmin && m.serviceId && m.how !== 'code' && m.how !== 'alias' && (
                  <label className="check small" style={{ margin: '4px 0 0' }}>
                    <input type="checkbox" checked={!!remember[i]} onChange={(e) => setRemember((r) => ({ ...r, [i]: e.target.checked }))} />
                    Ghi nhớ {m.item.code ? `mã ${m.item.code}` : 'tên này'} cho lần sau
                  </label>
                )}
              </div>
            </div>
          ))}
          {unmatched > 0 && <p className="small muted">{unmatched} dòng chưa nhận ra sẽ bị bỏ qua nếu không chọn dịch vụ.</p>}
          <button type="button" className="btn primary" style={{ marginTop: 10 }} onClick={() => void apply()}>
            Dùng các dịch vụ này
          </button>
        </div>
      )}
    </div>
  )
}

/** Quét QR / mã vạch bằng camera (thư viện ZXing, tải khi cần) */
function CameraScanner({ onText }: { onText: (t: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    let stop: (() => void) | null = null
    let cancelled = false
    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        const reader = new BrowserMultiFormatReader()
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
          if (result && !cancelled) {
            cancelled = true
            controls.stop()
            setRunning(false)
            onText(result.getText())
          }
        })
        stop = () => controls.stop()
        if (cancelled) stop()
      } catch (e) {
        setError('Không mở được camera: ' + errorText(e))
        setRunning(false)
      }
    })()
    return () => {
      cancelled = true
      stop?.()
    }
  }, [running, onText])

  return (
    <div>
      <ErrorBox error={error} />
      {running ? (
        <>
          <video ref={videoRef} className="scan-video" muted playsInline />
          <div>
            <button type="button" className="btn small" onClick={() => setRunning(false)}>Dừng</button>
          </div>
        </>
      ) : (
        <button type="button" className="btn" onClick={() => { setError(null); setRunning(true) }}>
          Mở camera để quét
        </button>
      )}
      <p className="small muted">Quét mã QR hoặc mã vạch in trên phiếu chỉ định. Nội dung mã được đọc theo cấu hình HIS của bệnh viện.</p>
    </div>
  )
}
