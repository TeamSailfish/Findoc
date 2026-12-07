import type { DataApi, NextStep, VisitFilter } from './api'
import { buildDemoSeed, DEMO_HOSPITAL_ID, type DemoDb } from './demoSeed'
import { advanceSteps, displayName, setStepStatus } from '../lib/visitLogic'
import type { AuthUser, Hospital, Membership, PlaceLoad, PublicVisit, Visit } from '../lib/types'

const DB_KEY = 'findoc-demo-db-v2'
const USER_KEY = 'findoc-demo-user'

function uid(): string {
  return crypto.randomUUID()
}

function token(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Dữ liệu Demo lưu trong trình duyệt (localStorage). Nút "Đặt lại dữ liệu demo" xoá nó. */
export class DemoApi implements DataApi {
  readonly mode = 'demo' as const
  private listeners = new Set<(u: AuthUser | null) => void>()

  private load(): DemoDb {
    try {
      const raw = localStorage.getItem(DB_KEY)
      if (raw) return JSON.parse(raw) as DemoDb
    } catch {
      /* bỏ qua, dùng dữ liệu mẫu */
    }
    const seed = buildDemoSeed()
    this.save(seed)
    return seed
  }

  private save(db: DemoDb) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db))
    } catch {
      /* trình duyệt chặn lưu trữ: dữ liệu chỉ sống trong phiên */
    }
  }

  private mutate<T>(fn: (db: DemoDb) => T): T {
    const db = this.load()
    const out = fn(db)
    this.save(db)
    return out
  }

  static reset() {
    try {
      localStorage.removeItem(DB_KEY)
    } catch {
      /* noop */
    }
  }

  private requireUser(): AuthUser {
    const u = this.readUser()
    if (!u) throw new Error('Cần đăng nhập')
    return u
  }

  private readUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY)
      return raw ? (JSON.parse(raw) as AuthUser) : null
    } catch {
      return null
    }
  }

  // --- Công khai ---
  async getHospitalBySlug(slug: string) {
    return this.load().hospitals.find((h) => h.slug === slug) ?? null
  }
  async getHospital(id: string) {
    return this.load().hospitals.find((h) => h.id === id) ?? null
  }
  async getMap(hospitalId: string) {
    const db = this.load()
    return {
      places: db.places.filter((p) => p.hospital_id === hospitalId),
      paths: db.paths.filter((p) => p.hospital_id === hospitalId),
      services: db.services.filter((s) => s.hospital_id === hospitalId).sort((a, b) => a.sort_order - b.sort_order),
      rules: db.rules.filter((r) => r.hospital_id === hospitalId),
    }
  }
  async getPlaceLoad(hospitalId: string): Promise<PlaceLoad> {
    const load: PlaceLoad = {}
    const now = new Date().toISOString()
    for (const v of this.load().visits) {
      if (v.hospital_id !== hospitalId || v.status !== 'active' || v.expires_at < now) continue
      for (const st of v.steps) if (st.status === 'current' && st.place_id) load[st.place_id] = (load[st.place_id] ?? 0) + 1
    }
    return load
  }
  async getVisitByToken(t: string): Promise<PublicVisit | null> {
    const v = this.load().visits.find((x) => x.token === t && x.status !== 'cancelled')
    if (!v) return null
    return {
      id: v.id,
      hospital_id: v.hospital_id,
      ticket_no: v.ticket_no,
      display_name: displayName(v.patient_name),
      status: v.status,
      expired: new Date(v.expires_at) < new Date(),
      created_at: v.created_at,
      steps: v.steps,
    }
  }
  async patientCompleteStep(t: string, stepId: string, next?: NextStep | null) {
    this.mutate((db) => {
      const v = db.visits.find((x) => x.token === t && x.status === 'active')
      if (!v) throw new Error('Lượt khám không còn hiệu lực')
      const step = v.steps.find((s) => s.id === stepId)
      if (!step || step.status !== 'current') throw new Error('Chỉ được đánh dấu xong bước đang làm')
      let steps = setStepStatus(v.steps, stepId, 'done')
      if (next) steps = this.startStep(db, steps, next.stepId, next.placeId)
      this.applySteps(v, steps, db)
    })
  }

  /** Giống start_step trong SQL: kiểm tra phòng hợp lệ rồi chuyển bước thành "đang làm" */
  private startStep(db: DemoDb, steps: Visit['steps'], stepId: string, placeId: string | null) {
    const st = steps.find((s) => s.id === stepId)
    if (!st || st.status !== 'pending') throw new Error('Bước không hợp lệ')
    const svc = db.services.find((s) => s.id === st.service_id)
    if (placeId && svc && svc.place_id !== placeId && !svc.extra_place_ids.includes(placeId)) throw new Error('Phòng không làm dịch vụ này')
    return setStepStatus(steps, stepId, 'current').map((s) => (s.id === stepId ? { ...s, place_id: placeId ?? svc?.place_id ?? null } : s))
  }

  private applySteps(v: Visit, steps: Visit['steps'], db?: DemoDb) {
    const r = advanceSteps(steps, v.status)
    // bước mới thành "đang làm" mà chưa có phòng: dùng phòng chính của dịch vụ
    r.steps = r.steps.map((s) =>
      s.status === 'current' && !s.place_id ? { ...s, place_id: db?.services.find((x) => x.id === s.service_id)?.place_id ?? null } : s,
    )
    v.steps = r.steps
    if (r.status !== v.status) {
      v.status = r.status
      v.completed_at = r.status === 'completed' ? new Date().toISOString() : null
    }
  }

  // --- Đăng nhập (demo: email bất kỳ) ---
  async currentUser() {
    return this.readUser()
  }
  onAuthChange(cb: (u: AuthUser | null) => void) {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }
  private emit() {
    const u = this.readUser()
    this.listeners.forEach((l) => l(u))
  }
  async signIn(email: string) {
    const clean = email.trim().toLowerCase()
    if (!clean.includes('@')) throw new Error('Email không hợp lệ')
    const user: AuthUser = { id: 'demo-' + clean, email: clean }
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    // Ở chế độ demo, ai đăng nhập cũng là quản trị viên của bệnh viện mẫu
    this.mutate((db) => {
      if (!db.members.some((m) => m.user_id === user.id && m.hospital_id === DEMO_HOSPITAL_ID)) {
        db.members.push({ hospital_id: DEMO_HOSPITAL_ID, user_id: user.id, email: clean, role: 'admin' })
      }
    })
    this.emit()
  }
  async signUp(email: string) {
    await this.signIn(email)
    return { needsConfirm: false }
  }
  async signOut() {
    localStorage.removeItem(USER_KEY)
    this.emit()
  }

  // --- Bệnh viện & thành viên ---
  async myHospitals(): Promise<Membership[]> {
    const u = this.readUser()
    if (!u) return []
    const db = this.load()
    return db.members
      .filter((m) => m.user_id === u.id)
      .map((m) => ({ hospital: db.hospitals.find((h) => h.id === m.hospital_id)!, role: m.role }))
      .filter((m) => m.hospital)
  }
  async createHospital(slug: string, name: string) {
    const u = this.requireUser()
    return this.mutate((db) => {
      const s = slug.toLowerCase()
      if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(s)) throw new Error('Mã bệnh viện chỉ gồm chữ thường không dấu, số và dấu gạch ngang')
      if (db.hospitals.some((h) => h.slug === s)) throw new Error('Mã bệnh viện đã tồn tại')
      const id = uid()
      db.hospitals.push({ id, slug: s, name, address: null, hotline: null, his_config: {} })
      db.members.push({ hospital_id: id, user_id: u.id, email: u.email, role: 'admin' })
      return id
    })
  }
  async updateHospital(h: Hospital) {
    this.mutate((db) => {
      const i = db.hospitals.findIndex((x) => x.id === h.id)
      if (i >= 0) db.hospitals[i] = { ...h, slug: db.hospitals[i].slug }
    })
  }
  async listMembers(hospitalId: string) {
    return this.load()
      .members.filter((m) => m.hospital_id === hospitalId)
      .map(({ user_id, email, role }) => ({ user_id, email, role }))
  }
  async addMember(hospitalId: string, email: string, role: 'admin' | 'staff') {
    this.mutate((db) => {
      const clean = email.trim().toLowerCase()
      const id = 'demo-' + clean
      const existing = db.members.find((m) => m.hospital_id === hospitalId && m.user_id === id)
      if (existing) existing.role = role
      else db.members.push({ hospital_id: hospitalId, user_id: id, email: clean, role })
    })
  }
  async removeMember(hospitalId: string, userId: string) {
    this.mutate((db) => {
      db.members = db.members.filter((m) => !(m.hospital_id === hospitalId && m.user_id === userId))
    })
  }

  // --- CRUD chung ---
  private upsert<K extends 'places' | 'paths' | 'services' | 'templates' | 'rules'>(key: K, item: DemoDb[K][number] | (Omit<DemoDb[K][number], 'id'> & { id?: string })) {
    return this.mutate((db) => {
      const list = db[key] as { id: string }[]
      const withId = { ...item, id: item.id || uid() } as DemoDb[K][number]
      const i = list.findIndex((x) => x.id === withId.id)
      if (i >= 0) list[i] = withId
      else list.push(withId)
      return withId
    })
  }

  async savePlace(p: Parameters<DataApi['savePlace']>[0]) {
    return this.upsert('places', p)
  }
  async deletePlace(id: string) {
    this.mutate((db) => {
      db.places = db.places.filter((p) => p.id !== id)
      db.paths = db.paths.filter((e) => e.from_place_id !== id && e.to_place_id !== id)
      db.services.forEach((s) => {
        if (s.place_id === id) s.place_id = null
        s.extra_place_ids = s.extra_place_ids.filter((x) => x !== id)
      })
    })
  }
  async savePath(e: Parameters<DataApi['savePath']>[0]) {
    if (e.from_place_id === e.to_place_id) throw new Error('Điểm đầu và điểm cuối phải khác nhau')
    return this.upsert('paths', e)
  }
  async deletePath(id: string) {
    this.mutate((db) => {
      db.paths = db.paths.filter((e) => e.id !== id)
    })
  }
  async saveService(s: Parameters<DataApi['saveService']>[0]) {
    return this.upsert('services', s)
  }
  async deleteService(id: string) {
    this.mutate((db) => {
      if (db.visits.some((v) => v.steps.some((s) => s.service_id === id))) {
        throw new Error('Dịch vụ đã được dùng trong lượt khám, không xoá được')
      }
      db.services = db.services.filter((s) => s.id !== id)
      db.rules = db.rules.filter((r) => r.before_service_id !== id && r.after_service_id !== id)
      db.templates.forEach((t) => (t.service_ids = t.service_ids.filter((x) => x !== id)))
    })
  }
  async uploadPhoto(_hospitalId: string, file: File) {
    // Demo: chuyển ảnh thành data URL (thu nhỏ để không đầy localStorage)
    return shrinkImage(file, 800)
  }
  async saveRule(r: Parameters<DataApi['saveRule']>[0]) {
    if (r.before_service_id === r.after_service_id) throw new Error('Hai dịch vụ phải khác nhau')
    return this.mutate((db) => {
      if (db.rules.some((x) => x.id !== r.id && x.before_service_id === r.before_service_id && x.after_service_id === r.after_service_id)) {
        throw new Error('Quy tắc này đã có')
      }
      const withId = { ...r, id: r.id || uid() }
      db.rules = [...db.rules.filter((x) => x.id !== withId.id), withId]
      return withId
    })
  }
  async deleteRule(id: string) {
    this.mutate((db) => {
      db.rules = db.rules.filter((r) => r.id !== id)
    })
  }
  async rotateApiKey(hospitalId: string) {
    const key = 'fdk_demo_' + token()
    this.mutate((db) => {
      const h = db.hospitals.find((x) => x.id === hospitalId) as Hospital & { api_key?: string }
      if (h) h.api_key = key
    })
    return key
  }
  async hasApiKey(hospitalId: string) {
    const h = this.load().hospitals.find((x) => x.id === hospitalId) as (Hospital & { api_key?: string }) | undefined
    return !!h?.api_key
  }

  async listTemplates(hospitalId: string) {
    return this.load().templates.filter((t) => t.hospital_id === hospitalId)
  }
  async saveTemplate(t: Parameters<DataApi['saveTemplate']>[0]) {
    return this.upsert('templates', t)
  }
  async deleteTemplate(id: string) {
    this.mutate((db) => {
      db.templates = db.templates.filter((t) => t.id !== id)
    })
  }

  // --- Lượt khám ---
  async createVisit(input: Parameters<DataApi['createVisit']>[0]) {
    const u = this.requireUser()
    if (!input.serviceIds.length) throw new Error('Cần ít nhất một bước')
    void u
    return this.mutate((db) => {
      const now = new Date()
      const c = input.consent
      const v: Visit = {
        id: uid(),
        hospital_id: input.hospitalId,
        token: token(),
        ticket_no: input.ticketNo?.trim() || null,
        patient_name: c ? input.patientName?.trim() || null : null,
        patient_code: c ? input.patientCode?.trim() || null : null,
        patient_phone: c ? input.patientPhone?.trim() || null : null,
        patient_birth_year: c ? input.patientBirthYear ?? null : null,
        consent: c,
        status: 'active',
        created_at: now.toISOString(),
        completed_at: null,
        expires_at: new Date(now.getTime() + 86400000).toISOString(),
        steps: [],
      }
      let steps: Visit['steps'] = input.serviceIds.map((sid, i) => ({ id: uid(), position: i + 1, service_id: sid, status: 'pending', note: null }))
      if (input.firstPlaceId) steps = this.startStep(db, steps, steps[0].id, input.firstPlaceId)
      this.applySteps(v, steps, db)
      db.visits.unshift(v)
      return { id: v.id, token: v.token }
    })
  }
  async listVisits(hospitalId: string, filter: VisitFilter = {}) {
    return this.load().visits.filter((v) => {
      if (v.hospital_id !== hospitalId) return false
      if (filter.from && v.created_at < filter.from) return false
      if (filter.to && v.created_at >= filter.to) return false
      if (filter.status && filter.status !== 'all' && v.status !== filter.status) return false
      return true
    })
  }
  async getVisit(id: string) {
    return this.load().visits.find((v) => v.id === id) ?? null
  }
  async setStepStatus(stepId: string, status: Parameters<DataApi['setStepStatus']>[1], placeId?: string | null) {
    this.mutate((db) => {
      const v = db.visits.find((x) => x.steps.some((s) => s.id === stepId))
      if (!v) throw new Error('Không tìm thấy bước')
      let steps: Visit['steps']
      if (status === 'current') {
        steps = this.startStep(db, setStepStatus(v.steps, stepId, 'pending').map((s) => (s.id === stepId ? { ...s, place_id: null } : s)), stepId, placeId ?? null)
      } else {
        steps = setStepStatus(v.steps, stepId, status).map((s) => (s.id === stepId && status === 'pending' ? { ...s, place_id: null } : s))
      }
      this.applySteps(v, steps, db)
    })
  }
  async addVisitStep(visitId: string, serviceId: string) {
    this.mutate((db) => {
      const v = db.visits.find((x) => x.id === visitId)
      if (!v) throw new Error('Không tìm thấy lượt khám')
      const pos = Math.max(0, ...v.steps.map((s) => s.position)) + 1
      this.applySteps(v, [...v.steps, { id: uid(), position: pos, service_id: serviceId, status: 'pending', note: null }], db)
    })
  }
  async setVisitStatus(visitId: string, status: Parameters<DataApi['setVisitStatus']>[1]) {
    this.mutate((db) => {
      const v = db.visits.find((x) => x.id === visitId)
      if (v) v.status = status
    })
  }
}

function shrinkImage(file: File, maxSize: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = () => reject(new Error('Không đọc được ảnh'))
    img.src = url
  })
}
