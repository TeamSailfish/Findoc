import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { DataApi, NextStep, VisitFilter } from './api'
import type { AuthUser, Hospital, JourneyTemplate, Membership, OrderingRule, PathEdge, Place, PlaceLoad, PublicVisit, Role, Service, Visit, VisitStep } from '../lib/types'

function toUser(u: User | null | undefined): AuthUser | null {
  return u ? { id: u.id, email: u.email ?? '' } : null
}

/** Ném lỗi Supabase thành Error có thông điệp tiếng Việt khi có thể */
function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

function stripId<T extends { id?: string }>(row: T): T {
  if (!row.id) {
    const copy = { ...row }
    delete copy.id
    return copy
  }
  return row
}

// Không dùng select('*') vì cột api_key_hash bị chặn đọc
const HOSPITAL_COLS = 'id, slug, name, address, hotline, his_config'

const VISIT_SELECT =
  'id, hospital_id, token, ticket_no, patient_name, patient_code, patient_phone, patient_birth_year, consent, status, created_at, completed_at, expires_at, steps:visit_steps(id, position, status, note, service_id, place_id)'

function normalizeVisit(v: Visit): Visit {
  return { ...v, steps: [...(v.steps as VisitStep[])].sort((a, b) => a.position - b.position) }
}

export class SupabaseApi implements DataApi {
  readonly mode = 'supabase' as const
  private sb: SupabaseClient

  constructor(url: string, anonKey: string) {
    this.sb = createClient(url, anonKey)
  }

  // --- Công khai ---
  async getHospitalBySlug(slug: string) {
    return check(await this.sb.from('hospitals').select(HOSPITAL_COLS).eq('slug', slug).maybeSingle()) as Hospital | null
  }
  async getHospital(id: string) {
    return check(await this.sb.from('hospitals').select(HOSPITAL_COLS).eq('id', id).maybeSingle()) as Hospital | null
  }
  async getMap(hospitalId: string) {
    const [places, paths, services, rules] = await Promise.all([
      this.sb.from('places').select('*').eq('hospital_id', hospitalId).order('created_at'),
      this.sb.from('paths').select('*').eq('hospital_id', hospitalId),
      this.sb.from('services').select('*').eq('hospital_id', hospitalId).order('sort_order'),
      this.sb.from('ordering_rules').select('*').eq('hospital_id', hospitalId),
    ])
    return {
      places: check(places) as Place[],
      paths: check(paths) as PathEdge[],
      services: check(services) as Service[],
      rules: check(rules) as OrderingRule[],
    }
  }
  async getPlaceLoad(hospitalId: string) {
    const rows = check(await this.sb.rpc('get_place_load', { p_hospital: hospitalId })) as { place_id: string; waiting: number }[]
    const load: PlaceLoad = {}
    for (const r of rows) load[r.place_id] = r.waiting
    return load
  }
  async getVisitByToken(token: string) {
    return check(await this.sb.rpc('get_visit', { p_token: token })) as PublicVisit | null
  }
  async patientCompleteStep(token: string, stepId: string, next?: NextStep | null) {
    check(
      await this.sb.rpc('patient_complete_step', {
        p_token: token,
        p_step: stepId,
        p_next_step: next?.stepId ?? null,
        p_next_place: next?.placeId ?? null,
      }),
    )
  }

  // --- Đăng nhập ---
  async currentUser() {
    const { data } = await this.sb.auth.getSession()
    return toUser(data.session?.user)
  }
  onAuthChange(cb: (u: AuthUser | null) => void) {
    const { data } = this.sb.auth.onAuthStateChange((_e, session) => cb(toUser(session?.user)))
    return () => data.subscription.unsubscribe()
  }
  async signIn(email: string, password: string) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password })
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Sai email hoặc mật khẩu' : error.message)
  }
  async signUp(email: string, password: string) {
    const { data, error } = await this.sb.auth.signUp({ email, password })
    if (error) throw new Error(error.message)
    return { needsConfirm: !data.session }
  }
  async signOut() {
    await this.sb.auth.signOut()
  }

  // --- Bệnh viện & thành viên ---
  async myHospitals(): Promise<Membership[]> {
    const user = await this.currentUser()
    if (!user) return []
    const rows = check(
      await this.sb.from('hospital_members').select(`role, hospital:hospitals(${HOSPITAL_COLS})`).eq('user_id', user.id),
    ) as unknown as { role: Role; hospital: Hospital }[]
    return rows.filter((r) => r.hospital).map((r) => ({ role: r.role, hospital: r.hospital }))
  }
  async createHospital(slug: string, name: string) {
    return check(await this.sb.rpc('create_hospital', { p_slug: slug, p_name: name })) as string
  }
  async updateHospital(h: Hospital) {
    check(
      await this.sb.from('hospitals').update({ name: h.name, address: h.address, hotline: h.hotline, his_config: h.his_config ?? {} }).eq('id', h.id),
    )
  }
  async listMembers(hospitalId: string) {
    return check(await this.sb.rpc('list_members', { p_hospital: hospitalId })) as { user_id: string; email: string; role: Role }[]
  }
  async addMember(hospitalId: string, email: string, role: Role) {
    check(await this.sb.rpc('add_member_by_email', { p_hospital: hospitalId, p_email: email, p_role: role }))
  }
  async removeMember(hospitalId: string, userId: string) {
    check(await this.sb.from('hospital_members').delete().eq('hospital_id', hospitalId).eq('user_id', userId))
  }

  // --- Bản đồ & dịch vụ ---
  async savePlace(p: Omit<Place, 'id'> & { id?: string }) {
    return check(await this.sb.from('places').upsert(stripId(p)).select().single()) as Place
  }
  async deletePlace(id: string) {
    check(await this.sb.from('places').delete().eq('id', id))
  }
  async savePath(e: Omit<PathEdge, 'id'> & { id?: string }) {
    return check(await this.sb.from('paths').upsert(stripId(e)).select().single()) as PathEdge
  }
  async deletePath(id: string) {
    check(await this.sb.from('paths').delete().eq('id', id))
  }
  async saveService(s: Omit<Service, 'id'> & { id?: string }) {
    return check(await this.sb.from('services').upsert(stripId(s)).select().single()) as Service
  }
  async deleteService(id: string) {
    const res = await this.sb.from('services').delete().eq('id', id)
    if (res.error?.message.includes('foreign key')) throw new Error('Dịch vụ đã được dùng trong lượt khám, không xoá được')
    check(res)
  }
  async uploadPhoto(hospitalId: string, file: File) {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
    const path = `${hospitalId}/${crypto.randomUUID()}.${ext}`
    check(await this.sb.storage.from('path-photos').upload(path, file, { contentType: file.type }))
    return this.sb.storage.from('path-photos').getPublicUrl(path).data.publicUrl
  }
  async saveRule(r: Omit<OrderingRule, 'id'> & { id?: string }) {
    const res = await this.sb.from('ordering_rules').upsert(stripId(r)).select().single()
    if (res.error?.message.includes('duplicate')) throw new Error('Quy tắc này đã có')
    return check(res) as OrderingRule
  }
  async deleteRule(id: string) {
    check(await this.sb.from('ordering_rules').delete().eq('id', id))
  }
  async rotateApiKey(hospitalId: string) {
    return check(await this.sb.rpc('rotate_api_key', { p_hospital: hospitalId })) as string
  }
  async hasApiKey(hospitalId: string) {
    return check(await this.sb.rpc('has_api_key', { p_hospital: hospitalId })) as boolean
  }
  async listTemplates(hospitalId: string) {
    return check(await this.sb.from('journey_templates').select('*').eq('hospital_id', hospitalId).order('created_at')) as JourneyTemplate[]
  }
  async saveTemplate(t: Omit<JourneyTemplate, 'id'> & { id?: string }) {
    return check(await this.sb.from('journey_templates').upsert(stripId(t)).select().single()) as JourneyTemplate
  }
  async deleteTemplate(id: string) {
    check(await this.sb.from('journey_templates').delete().eq('id', id))
  }

  // --- Lượt khám ---
  async createVisit(input: Parameters<DataApi['createVisit']>[0]) {
    const rows = check(
      await this.sb.rpc('create_visit', {
        p_hospital: input.hospitalId,
        p_service_ids: input.serviceIds,
        p_ticket_no: input.ticketNo ?? null,
        p_consent: input.consent,
        p_patient_name: input.patientName ?? null,
        p_patient_code: input.patientCode ?? null,
        p_patient_phone: input.patientPhone ?? null,
        p_patient_birth_year: input.patientBirthYear ?? null,
        p_first_place: input.firstPlaceId ?? null,
      }),
    ) as { id: string; token: string }[]
    return rows[0]
  }
  async listVisits(hospitalId: string, filter: VisitFilter = {}) {
    let q = this.sb.from('visits').select(VISIT_SELECT).eq('hospital_id', hospitalId).order('created_at', { ascending: false }).limit(1000)
    if (filter.from) q = q.gte('created_at', filter.from)
    if (filter.to) q = q.lt('created_at', filter.to)
    if (filter.status && filter.status !== 'all') q = q.eq('status', filter.status)
    return (check(await q) as unknown as Visit[]).map(normalizeVisit)
  }
  async getVisit(id: string) {
    const v = check(await this.sb.from('visits').select(VISIT_SELECT).eq('id', id).maybeSingle()) as unknown as Visit | null
    return v ? normalizeVisit(v) : null
  }
  async setStepStatus(stepId: string, status: Parameters<DataApi['setStepStatus']>[1], placeId?: string | null) {
    check(await this.sb.rpc('set_step_status', { p_step: stepId, p_status: status, p_place: placeId ?? null }))
  }
  async addVisitStep(visitId: string, serviceId: string) {
    check(await this.sb.rpc('add_visit_step', { p_visit: visitId, p_service: serviceId }))
  }
  async setVisitStatus(visitId: string, status: Parameters<DataApi['setVisitStatus']>[1]) {
    check(await this.sb.from('visits').update({ status }).eq('id', visitId))
  }
}
