import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../data'
import { ErrorBox, Loading, useAction, useLoad } from '../../components/common'
import { ServiceListEditor } from '../../components/ServiceListEditor'
import { useHospital } from './HospitalLayout'

export default function NewVisit() {
  const { hospital, map } = useHospital()
  const templates = useLoad(() => api.listTemplates(hospital.id), [hospital.id])
  const [serviceIds, setServiceIds] = useState<string[]>([])
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [ticket, setTicket] = useState('')
  const [consent, setConsent] = useState(false)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  const [birth, setBirth] = useState('')
  const action = useAction()
  const nav = useNavigate()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void action.run(async () => {
      if (!serviceIds.length) throw new Error('Chọn luồng khám hoặc thêm ít nhất một bước')
      const r = await api.createVisit({
        hospitalId: hospital.id,
        serviceIds,
        ticketNo: ticket,
        consent,
        patientName: consent ? name : undefined,
        patientCode: consent ? code : undefined,
        patientPhone: consent ? phone : undefined,
        patientBirthYear: consent && birth ? Number(birth) : null,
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
        <h3>1. Chọn luồng khám</h3>
        {templates.loading && <Loading />}
        <div className="row">
          {(templates.data ?? []).map((t) => (
            <button
              type="button"
              key={t.id}
              className={`btn ${templateId === t.id ? 'primary' : ''}`}
              onClick={() => {
                setTemplateId(t.id)
                setServiceIds(t.service_ids.filter((id) => map.services.some((s) => s.id === id)))
              }}
            >
              {t.name}
            </button>
          ))}
          {templates.data?.length === 0 && <span className="muted">Chưa có luồng khám mẫu. Thêm từng bước bên dưới, hoặc tạo luồng mẫu ở tab “Luồng khám mẫu”.</span>}
        </div>
        <h3 style={{ marginTop: 16 }}>Các bước (có thể sửa)</h3>
        <ServiceListEditor services={map.services} places={map.places} value={serviceIds} onChange={setServiceIds} />
      </div>

      <div className="card">
        <h3>2. Thông tin phiếu</h3>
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
