import { useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../../data'
import { ErrorBox, Loading, PinIcon, useLoad } from '../../components/common'
import { placeLabel } from '../../lib/route'

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
}

/** Trang công khai của bệnh viện: tìm phòng / dịch vụ để được chỉ đường. QR dán tại các điểm trỏ về đây kèm ?tai=<điểm> */
export default function HospitalHome() {
  const { slug = '' } = useParams()
  const [params] = useSearchParams()
  const at = params.get('tai')
  const [q, setQ] = useState('')

  const { data, error, loading } = useLoad(async () => {
    const hospital = await api.getHospitalBySlug(slug)
    if (!hospital) return null
    return { hospital, map: await api.getMap(hospital.id) }
  }, [slug])

  const here = data?.map.places.find((p) => p.id === at) ?? null

  const results = useMemo(() => {
    if (!data) return []
    const { places, services } = data.map
    const items: { key: string; placeId: string; title: string; sub: string }[] = []
    for (const s of services) {
      const p = places.find((x) => x.id === s.place_id)
      if (p) items.push({ key: 's' + s.id, placeId: p.id, title: s.name, sub: placeLabel(p) })
    }
    for (const p of places) {
      if (p.searchable) items.push({ key: 'p' + p.id, placeId: p.id, title: p.name, sub: placeLabel(p) })
    }
    const nq = normalize(q.trim())
    if (!nq) return items
    return items.filter((i) => normalize(i.title + ' ' + i.sub).includes(nq))
  }, [data, q])

  if (loading) return <div className="narrow"><Loading /></div>
  if (error) return <div className="narrow"><ErrorBox error={error} /></div>
  if (!data) return <div className="narrow"><div className="error">Không tìm thấy bệnh viện “{slug}”.</div></div>

  const { hospital } = data
  const link = (placeId: string) => `/h/${slug}/den/${placeId}${at ? `?tu=${at}` : ''}`

  return (
    <div className="patient">
      <div className="hero">
        <div className="narrow" style={{ padding: 0 }}>
          <h1>{hospital.name}</h1>
          {here ? <p>Bạn đang ở: <b>{placeLabel(here)}</b></p> : <p>Bạn muốn đến đâu? Gõ tên phòng hoặc dịch vụ.</p>}
        </div>
      </div>
      <div className="narrow">
        <input
          type="search"
          placeholder="Ví dụ: lấy máu, siêu âm, thu ngân, 101…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Tìm phòng hoặc dịch vụ"
          style={{ fontSize: '1.1rem', minHeight: 56, marginBottom: 14, borderRadius: 999, paddingLeft: 22, boxShadow: 'var(--shadow)' }}
          autoFocus
        />
        <ul className="search-results">
          {results.map((r) => (
            <li key={r.key}>
              <Link to={link(r.placeId)}>
                <span style={{ color: 'var(--primary)' }}><PinIcon size={28} /></span>
                <span>
                  <b>{r.title}</b>
                  <br />
                  <span className="muted small">{r.sub}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {results.length === 0 && <p className="muted">Không tìm thấy. Thử từ khác hoặc hỏi quầy tiếp đón.</p>}
        {hospital.hotline && (
          <p className="muted small" style={{ marginTop: 20 }}>
            Cần hỗ trợ? Gọi <a href={`tel:${hospital.hotline.replace(/\s/g, '')}`}>{hospital.hotline}</a>
          </p>
        )}
      </div>
    </div>
  )
}
