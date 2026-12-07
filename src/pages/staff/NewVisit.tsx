import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../data'
import { ErrorBox, Loading, useAction, useLoad } from '../../components/common'
import { ServiceListEditor } from '../../components/ServiceListEditor'
import { OrderIntake } from '../../components/OrderIntake'
import { useHospital } from './HospitalLayout'
import { planOrder } from '../../lib/optimize'
import { defaultStart } from '../../lib/route'

type Source = 'template' | 'scan'

export default function NewVisit() {
  const { hospital, map, role, reloadMap } = useHospital()
  const templates = useLoad(() => api.listTemplates(hospital.id), [hospital.id])
  const load = useLoad(() => api.getPlaceLoad(hospital.id), [hospital.id])
  const [source, setSource] = useState<Source>('template')
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [optimize, setOptimize] = useState(true)
  const [ticket, setTicket] = useState('')
  const [consent, setConsent] = useState(false)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  const [birth, setBirth] = useState('')
  const action = useAction()
  const nav = useNavigate()

  const start = map.places.find((p) => p.kind === 'counter' && /tiếp đón/i.test(p.name))?.id ?? defaultStart(map.places)?.id ?? null
  const plan = useMemo(() => planOrder(serviceIds, map, load.data ?? {}, start), [serviceIds, map, load.data, start])
  const changed = plan.some((p, i) => p.serviceId !== serviceIds[i])
  const svcName = (id: string) => map.services.find((s) => s.id === id)?.name ?? '?'
  const placeName = (id: string | null) => {
    const p = map.places.find((x) => x.id === id)
    return p ? (p.code ? `P.${p.code}` : p.name) : null
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void action.run(async () => {
      if (!serviceIds.length) throw new Error('Chọn luồng khám, đọc phiếu chỉ định, hoặc thêm ít nhất một bước')
      const ordered = optimize ? plan.map((p) => p.serviceId) : serviceIds
      const r = await api.createVisit({
        hospitalId: hospital.id,
        serviceIds: ordered,
        ticketNo: ticket,
        consent,
        patientName: consent ? name : undefined,
        patientCode: consent ? code : undefined,
        patientPhone: consent ? phone : undefined,
        patientBirthYear: consent && birth ? Number(birth) : null,
        firstPlaceId: optimize ? plan[0]?.placeId ?? null : null,
      })
      nav(`../luot/${r.id}?in=1`, { relative: 'path' })
    })
  }

  return (
    <form onSubmit={submit}>
      <div className="row between">
        <h1>Tạo lượt khám</h1>
        <Link to="..">← Danh sách</Link>
      </div>
      <ErrorBox error={action.error} />

      <div className="card">
        <h3>1. Các bước khám</h3>
        <div className="scan-tabs">
          <button type="button" className={`btn ${source === 'template' ? 'primary' : ''}`} onClick={() => setSource('template')}>
            Chọn luồng khám mẫu
          </button>
          <button type="button" className={`btn ${source === 'scan' ? 'primary' : ''}`} onClick={() => setSource('scan')}>
            Đọc phiếu chỉ định / dữ liệu HIS
          </button>
        </div>

        {source === 'template' && (
          <div className="row">
            {templates.loading && <Loading />}
            {(templates.data ?? []).map((t) => (
              <button
                type="button"
                key={t.id}
                className={`btn small ${templateId === t.id ? 'primary' : ''}`}
                onClick={() => {
                  setTemplateId(t.id)
                  setServiceIds(t.service_ids.filter((id) => map.services.some((s) => s.id === id)))
                }}
              >
                {t.name}
              </button>
            ))}
            {templates.data?.length === 0 && <span className="muted">Chưa có luồng khám mẫu.</span>}
          </div>
        )}

        {source === 'scan' && (
          <OrderIntake
            services={map.services}
            config={hospital.his_config ?? {}}
            isAdmin={role === 'admin'}
            onMappingSaved={reloadMap}
            onResult={({ serviceIds: ids, order }) => {
              setTemplateId(null)
              setServiceIds((cur) => [...cur.filter((x) => !ids.includes(x)), ...ids])
              if (order.ticketNo && !ticket) setTicket(order.ticketNo)
              // Điền sẵn nhưng KHÔNG tự đánh dấu đồng ý: việc đồng ý là của người bệnh
              if (order.patientName || order.patientCode) {
                if (order.patientName) setName(order.patientName)
                if (order.patientCode) setCode(order.patientCode)
              }
            }}
          />
        )}

        <h3 style={{ marginTop: 16 }}>Danh sách bước (có thể sửa)</h3>
        <ServiceListEditor services={map.services} places={map.places} value={serviceIds} onChange={setServiceIds} />
      </div>

      {serviceIds.length > 1 && (
        <div className="card">
          <div className="row between">
            <h3 style={{ margin: 0 }}>2. Thứ tự Findoc đề xuất</h3>
            <label className="check" style={{ margin: 0 }}>
              <input type="checkbox" checked={optimize} onChange={(e) => setOptimize(e.target.checked)} />
              Dùng thứ tự tối ưu
            </label>
          </div>
          <p className="small muted">
            {changed ? 'Đã đổi thứ tự một số xét nghiệm / chụp chiếu để người bệnh ít phải chờ.' : 'Thứ tự hiện tại đã hợp lý.'} Bước khám, đóng tiền, lấy thuốc giữ nguyên.
            Khi người bệnh xong mỗi bước, Findoc tính lại theo độ đông thực tế của từng phòng.
          </p>
          <ol style={{ paddingLeft: 20, opacity: optimize ? 1 : 0.5 }}>
            {plan.map((p, i) => (
              <li key={p.serviceId + i} style={{ marginBottom: 6 }}>
                <b>{svcName(p.serviceId)}</b>
                {placeName(p.placeId) && <span className="muted"> · {placeName(p.placeId)}</span>}
                {p.waiting > 0 && <span className={`chip ${p.waiting >= 4 ? 'busy' : ''}`} style={{ marginLeft: 6 }}>{p.waiting} người đang chờ</span>}
                {p.reasons.length > 0 && (
                  <ul className="why" style={{ marginTop: 2 }}>
                    {p.reasons.map((r) => <li key={r}>{r}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="card">
        <h3>{serviceIds.length > 1 ? '3' : '2'}. Thông tin phiếu</h3>
        <label className="field" style={{ maxWidth: 260 }}>
          <span>Số thứ tự / số phiếu</span>
          <input value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="A015" />
        </label>
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Bệnh nhân <b>đồng ý</b> cho bệnh viện lưu họ tên, mã bệnh nhân, số điện thoại để theo dõi lượt khám.
            <br />
            <span className="muted small">Không đồng ý: vẫn tạo được lộ trình, nhưng không lưu thông tin cá nhân.</span>
          </span>
        </label>
        {!consent && (name || code) && (
          <p className="notice small">Đã đọc được thông tin người bệnh từ phiếu. Chỉ lưu khi người bệnh đồng ý (đánh dấu ô trên).</p>
        )}
        {consent && (
          <div className="grid2">
            <label className="field">
              <span>Họ tên</span>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              <span>Mã bệnh nhân / số thẻ BHYT</span>
              <input value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <label className="field">
              <span>Số điện thoại</span>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <label className="field">
              <span>Năm sinh</span>
              <input type="number" min={1900} max={2100} value={birth} onChange={(e) => setBirth(e.target.value)} />
            </label>
          </div>
        )}
      </div>

      <button className="btn primary huge" disabled={action.busy || !serviceIds.length}>
        Tạo lượt khám & in phiếu QR
      </button>
    </form>
  )
}
