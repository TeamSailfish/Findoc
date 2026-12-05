import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../../data'
import { ErrorBox, Loading, useLoad } from '../../components/common'
import { RouteView } from '../../components/RouteView'
import { placeLabel } from '../../lib/route'

export default function Directions() {
  const { slug = '', placeId = '' } = useParams()
  const [params] = useSearchParams()
  const from = params.get('tu')

  const { data, error, loading } = useLoad(async () => {
    const hospital = await api.getHospitalBySlug(slug)
    if (!hospital) return null
    return { hospital, map: await api.getMap(hospital.id) }
  }, [slug])

  if (loading) return <div className="narrow"><Loading /></div>
  if (error) return <div className="narrow"><ErrorBox error={error} /></div>
  if (!data) return <div className="narrow"><div className="error">Không tìm thấy bệnh viện.</div></div>

  const dest = data.map.places.find((p) => p.id === placeId)
  return (
    <div className="patient">
      <div className="hero">
        <div className="narrow" style={{ padding: 0 }}>
          <Link to={`/h/${slug}${from ? `?tai=${from}` : ''}`} style={{ color: '#fff' }}>← Tìm nơi khác</Link>
          <h1 style={{ marginTop: 8 }}>Đường đến {dest ? placeLabel(dest) : '…'}</h1>
          <p>{data.hospital.name}</p>
        </div>
      </div>
      <div className="narrow">
        <RouteView key={placeId + from} map={data.map} destinationId={placeId} startId={from} />
      </div>
    </div>
  )
}
