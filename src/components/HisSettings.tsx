import { useMemo, useState } from 'react'
import { api, isDemo } from '../data'
import { ErrorBox, useAction, useLoad } from './common'
import { DEFAULT_CODE_REGEX, matchItems, parseOrderText } from '../lib/his'
import type { HisConfig, Hospital, Service } from '../lib/types'

const SAMPLE = `Số phiếu: A015   Mã BN: BN2612050015
Họ tên: Nguyễn Thị Lan
1  XN-001  Định lượng Glucose
2  CDHA-SA Siêu âm ổ bụng tổng quát
3          Tổng phân tích nước tiểu`

/** Cài đặt kết nối HIS: cấu hình đọc phiếu riêng của bệnh viện + khoá API */
export function HisSettings({ hospital, services, onSaved }: { hospital: Hospital; services: Service[]; onSaved: () => Promise<void> }) {
  const [cfg, setCfg] = useState<HisConfig>(hospital.his_config ?? {})
  const [sample, setSample] = useState(SAMPLE)
  const [saved, setSaved] = useState(false)
  const save = useAction()
  const set = (k: keyof HisConfig, v: string) => setCfg((c) => ({ ...c, [k]: v || undefined }))

  const preview = useMemo(() => {
    try {
      const o = parseOrderText(sample, cfg)
      return { o, m: matchItems(o.items, services) }
    } catch {
      return null
    }
  }, [sample, cfg, services])

  const badRegex = (['code_regex', 'ticket_regex', 'patient_code_regex', 'patient_name_regex'] as const).filter((k) => {
    if (!cfg[k]) return false
    try {
      new RegExp(cfg[k]!)
      return false
    } catch {
      return true
    }
  })

  return (
    <div className="card">
      <h3>Kết nối HIS</h3>
      <p className="muted small">
        Mỗi bệnh viện dùng một phần mềm HIS, mã dịch vụ và cách in phiếu khác nhau. Findoc tương thích theo 3 cách, từ dễ đến sâu:
      </p>
      <ol className="small">
        <li><b>File XML chuẩn Bộ Y tế (QĐ 130/QĐ-BYT)</b>: mọi HIS khám BHYT đều xuất được. Không cần cấu hình.</li>
        <li><b>Đọc phiếu in</b> (mã QR, mã vạch, chụp ảnh, dán chữ): chỉnh cách đọc ở dưới cho khớp mẫu phiếu của bệnh viện.</li>
        <li><b>API</b>: HIS gửi chỉ định thẳng sang Findoc, lễ tân không phải thao tác gì.</li>
      </ol>
      <p className="small">
        Mã dịch vụ của HIS được ánh xạ sang dịch vụ Findoc ở tab <b>Dịch vụ</b> (ô “Mã dịch vụ trong HIS”), hoặc bấm “Ghi nhớ” khi đọc phiếu.
      </p>

      <h4>Cách đọc phiếu in của bệnh viện</h4>
      <ErrorBox error={save.error} />
      {badRegex.length > 0 && <div className="error">Biểu thức không hợp lệ: {badRegex.join(', ')}</div>}
      {saved && <div className="success">Đã lưu cấu hình.</div>}
      <div className="grid2">
        <label className="field">
          <span>Phần mềm HIS đang dùng (ghi chú)</span>
          <input value={cfg.vendor ?? ''} onChange={(e) => set('vendor', e.target.value)} placeholder="VD: HIS của nhà cung cấp X" />
        </label>
        <label className="field">
          <span>Ký tự phân cách dịch vụ trong mã QR</span>
          <input value={cfg.delimiter ?? ''} onChange={(e) => set('delimiter', e.target.value)} placeholder="; hoặc |" maxLength={3} />
        </label>
        <label className="field">
          <span>Mẫu mã dịch vụ (regex)</span>
          <input value={cfg.code_regex ?? ''} onChange={(e) => set('code_regex', e.target.value)} placeholder={DEFAULT_CODE_REGEX} style={{ fontFamily: 'monospace' }} />
        </label>
        <label className="field">
          <span>Mẫu số phiếu (regex, nhóm 1)</span>
          <input value={cfg.ticket_regex ?? ''} onChange={(e) => set('ticket_regex', e.target.value)} placeholder="Số phiếu[:\s]*([A-Z0-9-]+)" style={{ fontFamily: 'monospace' }} />
        </label>
        <label className="field">
          <span>Mẫu mã bệnh nhân (regex, nhóm 1)</span>
          <input value={cfg.patient_code_regex ?? ''} onChange={(e) => set('patient_code_regex', e.target.value)} placeholder="Mã BN[:\s]*([A-Z0-9]+)" style={{ fontFamily: 'monospace' }} />
        </label>
        <label className="field">
          <span>Mẫu họ tên (regex, nhóm 1)</span>
          <input value={cfg.patient_name_regex ?? ''} onChange={(e) => set('patient_name_regex', e.target.value)} placeholder="Họ tên:\s*(.+)" style={{ fontFamily: 'monospace' }} />
        </label>
      </div>
      <p className="small muted">Để trống thì Findoc dùng cách đọc mặc định, hợp với phần lớn mẫu phiếu.</p>

      <label className="field">
        <span>Thử với một phiếu mẫu (dán nội dung phiếu / mã QR của bệnh viện)</span>
        <textarea value={sample} onChange={(e) => setSample(e.target.value)} style={{ minHeight: 120, fontFamily: 'ui-monospace, monospace', fontSize: '.85rem' }} />
      </label>
      {preview && (
        <div className="card flat" style={{ background: '#f3f4f6' }}>
          <p className="small" style={{ marginTop: 0 }}>
            Số phiếu: <b>{preview.o.ticketNo ?? '—'}</b> · Mã BN: <b>{preview.o.patientCode ?? '—'}</b> · Họ tên: <b>{preview.o.patientName ?? '—'}</b>
          </p>
          <ul className="small" style={{ margin: 0 }}>
            {preview.m.map((m, i) => (
              <li key={i}>
                {m.item.code && <code>{m.item.code}</code>} {m.item.name ?? ''} →{' '}
                {m.serviceId ? (
                  <b>{services.find((s) => s.id === m.serviceId)?.name}</b>
                ) : (
                  <span style={{ color: 'var(--danger)' }}>chưa nhận ra</span>
                )}{' '}
                <span className="muted">({m.how === 'code' ? 'mã' : m.how === 'fuzzy' ? `gần đúng ${Math.round(m.confidence * 100)}%` : m.how ? 'tên' : '—'})</span>
              </li>
            ))}
            {preview.m.length === 0 && <li>Không đọc được dịch vụ nào.</li>}
          </ul>
        </div>
      )}
      <button
        type="button"
        className="btn primary"
        disabled={save.busy || badRegex.length > 0}
        onClick={() =>
          void save.run(async () => {
            setSaved(false)
            await api.updateHospital({ ...hospital, his_config: cfg })
            await onSaved()
            setSaved(true)
          })
        }
      >
        Lưu cấu hình đọc phiếu
      </button>

      <ApiKeySection hospitalId={hospital.id} />
    </div>
  )
}

function ApiKeySection({ hospitalId }: { hospitalId: string }) {
  const has = useLoad(() => api.hasApiKey(hospitalId), [hospitalId])
  const [key, setKey] = useState<string | null>(null)
  const action = useAction()
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://<project>.supabase.co'

  const example = `curl -X POST '${url}/rest/v1/rpc/his_create_visit' \\
  -H 'apikey: <SUPABASE_ANON_KEY>' -H 'Content-Type: application/json' \\
  -d '{
    "p_api_key": "${key ?? 'fdk_...'}",
    "p_payload": {
      "so_phieu": "A015", "dong_y": true,
      "benh_nhan": { "ho_ten": "Nguyễn Thị Lan", "ma_bn": "BN001", "nam_sinh": 1958 },
      "dich_vu": [ { "ma": "XN-001", "ten": "Định lượng Glucose" }, { "ma": "CDHA-SA" } ]
    }
  }'
# Trả về: { "token": "...", "url_path": "/v/...", "unmatched": [] }
# HIS in mã QR trỏ tới <địa chỉ Findoc>/v/<token> lên phiếu chỉ định.`

  return (
    <div style={{ marginTop: 20 }}>
      <h4>Khoá API cho HIS</h4>
      <ErrorBox error={action.error || has.error} />
      {isDemo && <p className="notice small">Chế độ Demo: khoá chỉ để xem thử, API chỉ hoạt động khi chạy với Supabase.</p>}
      <p className="small">
        {has.data ? 'Bệnh viện đã có khoá API. Tạo khoá mới sẽ vô hiệu khoá cũ.' : 'Chưa có khoá API.'}{' '}
        <button
          type="button"
          className="btn small"
          disabled={action.busy}
          onClick={() => {
            if (has.data && !confirm('Tạo khoá mới? HIS đang dùng khoá cũ sẽ ngừng kết nối được.')) return
            void action.run(async () => {
              setKey(await api.rotateApiKey(hospitalId))
              await has.reload(true)
            })
          }}
        >
          {has.data ? 'Tạo khoá mới' : 'Tạo khoá API'}
        </button>
      </p>
      {key && (
        <div className="success small" style={{ wordBreak: 'break-all' }}>
          Khoá mới (chỉ hiện <b>một lần</b>, hãy gửi cho đơn vị HIS qua kênh an toàn): <code>{key}</code>
        </div>
      )}
      <details>
        <summary className="small" style={{ cursor: 'pointer' }}>Hướng dẫn cho đơn vị cung cấp HIS</summary>
        <pre className="small" style={{ background: '#0f172a', color: '#e2e8f0', padding: 12, borderRadius: 10, overflowX: 'auto' }}>{example}</pre>
        <p className="small muted">
          “ma” có thể là mã nội bộ hoặc mã danh mục dùng chung của Bộ Y tế (trường MA_DICH_VU trong XML 130). Mã nào chưa ánh xạ sẽ trả về trong “unmatched”.
        </p>
      </details>
    </div>
  )
}
