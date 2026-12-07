export type Role = 'admin' | 'staff'

export interface Hospital {
  id: string
  slug: string
  name: string
  address: string | null
  hotline: string | null
  his_config: HisConfig
}

/** Cấu hình đọc phiếu chỉ định riêng của từng bệnh viện (mỗi HIS in phiếu một kiểu) */
export interface HisConfig {
  /** Tên phần mềm HIS, chỉ để ghi chú */
  vendor?: string
  /** Biểu thức chính quy bắt mã dịch vụ trong chữ trên phiếu / nội dung QR */
  code_regex?: string
  /** Biểu thức bắt số phiếu (nhóm 1) */
  ticket_regex?: string
  /** Biểu thức bắt mã bệnh nhân (nhóm 1) */
  patient_code_regex?: string
  /** Biểu thức bắt họ tên (nhóm 1) */
  patient_name_regex?: string
  /** Ký tự phân cách các dịch vụ trong nội dung QR, ví dụ ";" hoặc "|" */
  delimiter?: string
}

export interface Membership {
  hospital: Hospital
  role: Role
}

export interface Member {
  user_id: string
  email: string
  role: Role
}

export type PlaceKind =
  | 'entrance'
  | 'room'
  | 'counter'
  | 'junction'
  | 'elevator'
  | 'stairs'
  | 'wc'
  | 'pharmacy'
  | 'other'

export interface Place {
  id: string
  hospital_id: string
  kind: PlaceKind
  name: string
  code: string | null
  building: string | null
  floor: string | null
  description: string | null
  searchable: boolean
}

export type DirIcon = 'straight' | 'left' | 'right' | 'back' | 'up' | 'down' | 'elevator' | 'stairs' | 'enter'

export interface PathEdge {
  id: string
  hospital_id: string
  from_place_id: string
  to_place_id: string
  instruction: string
  icon: DirIcon
  photo_url: string | null
  reverse_instruction: string | null
  reverse_icon: DirIcon
  reverse_photo_url: string | null
  distance_m: number
  accessible: boolean
}

export type ServiceCategory = 'reception' | 'exam' | 'lab' | 'imaging' | 'payment' | 'pharmacy' | 'other'

export interface Service {
  id: string
  hospital_id: string
  name: string
  category: ServiceCategory
  place_id: string | null
  preparation: string | null
  sort_order: number
  /** Mã dịch vụ trong HIS của bệnh viện (mã nội bộ và/hoặc mã danh mục dùng chung của Bộ Y tế) */
  his_codes: string[]
  /** Tên gọi khác in trên phiếu chỉ định */
  aliases: string[]
  /** Các phòng khác cùng làm dịch vụ này (ngoài place_id) */
  extra_place_ids: string[]
  needs_fasting: boolean
  /** Thời gian làm trung bình mỗi người (phút) */
  avg_minutes: number
  /** Thời gian chờ có kết quả (phút) */
  result_minutes: number
}

export interface OrderingRule {
  id: string
  hospital_id: string
  before_service_id: string
  after_service_id: string
  reason: string | null
}

/** Số người đang chờ / đang làm ở mỗi phòng */
export type PlaceLoad = Record<string, number>

export interface JourneyTemplate {
  id: string
  hospital_id: string
  name: string
  description: string | null
  service_ids: string[]
}

export type StepStatus = 'pending' | 'current' | 'done' | 'skipped'
export type VisitStatus = 'active' | 'completed' | 'cancelled'

export interface VisitStep {
  id: string
  position: number
  status: StepStatus
  note: string | null
  service_id: string
  /** Phòng được chọn cho bước này (khi dịch vụ có nhiều phòng) */
  place_id?: string | null
}

export interface Visit {
  id: string
  hospital_id: string
  token: string
  ticket_no: string | null
  patient_name: string | null
  patient_code: string | null
  patient_phone: string | null
  patient_birth_year: number | null
  consent: boolean
  status: VisitStatus
  created_at: string
  completed_at: string | null
  expires_at: string
  steps: VisitStep[]
}

/** Phần lượt khám bệnh nhân được xem (không có mã BN, SĐT, năm sinh) */
export interface PublicVisit {
  id: string
  hospital_id: string
  ticket_no: string | null
  display_name: string | null
  status: VisitStatus
  expired: boolean
  created_at: string
  steps: VisitStep[]
}

export interface NewVisitInput {
  hospitalId: string
  serviceIds: string[]
  ticketNo?: string
  consent: boolean
  patientName?: string
  patientCode?: string
  patientPhone?: string
  patientBirthYear?: number | null
  /** Phòng chọn cho bước đầu tiên (phòng vắng nhất) */
  firstPlaceId?: string | null
}

export interface HospitalMap {
  places: Place[]
  paths: PathEdge[]
  services: Service[]
  rules: OrderingRule[]
}

export interface AuthUser {
  id: string
  email: string
}
