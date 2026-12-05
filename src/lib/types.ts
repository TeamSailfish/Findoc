export type Role = 'admin' | 'staff'

export interface Hospital {
  id: string
  slug: string
  name: string
  address: string | null
  hotline: string | null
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
}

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
}

export interface HospitalMap {
  places: Place[]
  paths: PathEdge[]
  services: Service[]
}

export interface AuthUser {
  id: string
  email: string
}
