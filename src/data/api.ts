import type {
  AuthUser,
  Hospital,
  HospitalMap,
  JourneyTemplate,
  Member,
  Membership,
  NewVisitInput,
  OrderingRule,
  PlaceLoad,
  PathEdge,
  Place,
  PublicVisit,
  Role,
  Service,
  StepStatus,
  Visit,
  VisitStatus,
} from '../lib/types'

export interface NextStep {
  stepId: string
  placeId: string | null
}

export interface VisitFilter {
  from?: string // ISO
  to?: string // ISO
  status?: VisitStatus | 'all'
}

/** Mọi thao tác dữ liệu đi qua interface này: chế độ Demo (localStorage) hoặc Supabase */
export interface DataApi {
  readonly mode: 'demo' | 'supabase'

  // --- Công khai (bệnh nhân) ---
  getHospitalBySlug(slug: string): Promise<Hospital | null>
  getHospital(id: string): Promise<Hospital | null>
  getMap(hospitalId: string): Promise<HospitalMap>
  getVisitByToken(token: string): Promise<PublicVisit | null>
  /** Số người đang chờ ở mỗi phòng (chỉ số đếm) */
  getPlaceLoad(hospitalId: string): Promise<PlaceLoad>
  /** Bệnh nhân xong bước hiện tại; next = bước kế tiếp và phòng do bộ tối ưu chọn */
  patientCompleteStep(token: string, stepId: string, next?: NextStep | null): Promise<void>

  // --- Đăng nhập ---
  currentUser(): Promise<AuthUser | null>
  onAuthChange(cb: (user: AuthUser | null) => void): () => void
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string): Promise<{ needsConfirm: boolean }>
  signOut(): Promise<void>

  // --- Bệnh viện & thành viên ---
  myHospitals(): Promise<Membership[]>
  createHospital(slug: string, name: string): Promise<string>
  updateHospital(h: Hospital): Promise<void>
  listMembers(hospitalId: string): Promise<Member[]>
  addMember(hospitalId: string, email: string, role: Role): Promise<void>
  removeMember(hospitalId: string, userId: string): Promise<void>

  // --- Bản đồ & dịch vụ (admin) ---
  savePlace(p: Omit<Place, 'id'> & { id?: string }): Promise<Place>
  deletePlace(id: string): Promise<void>
  savePath(e: Omit<PathEdge, 'id'> & { id?: string }): Promise<PathEdge>
  deletePath(id: string): Promise<void>
  saveService(s: Omit<Service, 'id'> & { id?: string }): Promise<Service>
  deleteService(id: string): Promise<void>
  uploadPhoto(hospitalId: string, file: File): Promise<string>

  saveRule(r: Omit<OrderingRule, 'id'> & { id?: string }): Promise<OrderingRule>
  deleteRule(id: string): Promise<void>
  /** Tạo khoá API mới cho HIS (chỉ hiện một lần) */
  rotateApiKey(hospitalId: string): Promise<string>
  hasApiKey(hospitalId: string): Promise<boolean>

  listTemplates(hospitalId: string): Promise<JourneyTemplate[]>
  saveTemplate(t: Omit<JourneyTemplate, 'id'> & { id?: string }): Promise<JourneyTemplate>
  deleteTemplate(id: string): Promise<void>

  // --- Lượt khám (nhân viên) ---
  createVisit(input: NewVisitInput): Promise<{ id: string; token: string }>
  listVisits(hospitalId: string, filter?: VisitFilter): Promise<Visit[]>
  getVisit(id: string): Promise<Visit | null>
  setStepStatus(stepId: string, status: StepStatus, placeId?: string | null): Promise<void>
  addVisitStep(visitId: string, serviceId: string): Promise<void>
  setVisitStatus(visitId: string, status: VisitStatus): Promise<void>
}
