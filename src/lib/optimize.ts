import { findRoute } from './route'
import type { HospitalMap, PlaceLoad, Service, VisitStep } from './types'

/**
 * Tối ưu thứ tự khám.
 *
 * Nguyên tắc an toàn: chỉ đảo thứ tự các bước CẬN LÂM SÀNG (xét nghiệm, chẩn đoán hình ảnh)
 * nằm liền nhau. Các bước khám, đóng tiền, đọc kết quả, lấy thuốc giữ nguyên vị trí.
 * Quy tắc trước-sau do bệnh viện khai báo là bắt buộc; các tiêu chí còn lại là ưu tiên:
 *   1. cần nhịn ăn → làm trước (để người bệnh được ăn sớm)
 *   2. ít phải chờ nhất (số người đang chờ × thời gian làm) + ít phải đi bộ
 *   3. chờ kết quả lâu → làm sớm để có kết quả kịp
 */

const WALK_M_PER_MIN = 50 // người lớn tuổi đi chậm
const FASTING_BONUS = 1000
const RESULT_WEIGHT = 0.5

export interface PlaceChoice {
  placeId: string | null
  waiting: number
  waitMinutes: number
  walkMinutes: number
  reason: string | null
}

export interface StepChoice extends PlaceChoice {
  serviceId: string
  stepId?: string
  reasons: string[]
}

export function isFlexible(s: Service | undefined): boolean {
  return !!s && (s.category === 'lab' || s.category === 'imaging')
}

export function servicePlaces(s: Service): string[] {
  return [s.place_id, ...(s.extra_place_ids ?? [])].filter((x, i, arr): x is string => !!x && arr.indexOf(x) === i)
}

function walkMinutes(map: HospitalMap, from: string | null | undefined, to: string): number {
  if (!from || from === to) return 0
  const r = findRoute(map.places, map.paths, from, to)
  return r ? r.distance / WALK_M_PER_MIN : 5
}

/** Chọn phòng ít phải chờ nhất (tính cả quãng đường đi bộ) cho một dịch vụ */
export function choosePlace(service: Service, map: HospitalMap, load: PlaceLoad, from?: string | null): PlaceChoice {
  const ids = servicePlaces(service)
  if (ids.length === 0) return { placeId: null, waiting: 0, waitMinutes: 0, walkMinutes: 0, reason: null }
  const options = ids.map((id) => {
    const waiting = load[id] ?? 0
    const waitMinutes = waiting * service.avg_minutes
    const walk = walkMinutes(map, from, id)
    return { placeId: id, waiting, waitMinutes, walkMinutes: walk, cost: waitMinutes + walk }
  })
  options.sort((a, b) => a.cost - b.cost || ids.indexOf(a.placeId) - ids.indexOf(b.placeId))
  const best = options[0]
  let reason: string | null = null
  if (options.length > 1) {
    const worst = options[options.length - 1]
    const name = map.places.find((p) => p.id === best.placeId)
    const label = name?.code ? `Phòng ${name.code}` : name?.name ?? 'Phòng này'
    reason =
      best.waiting < worst.waiting
        ? `${label} vắng hơn (${best.waiting} người đang chờ, phòng khác ${worst.waiting})`
        : `${label} gần bạn hơn`
  }
  const { cost: _cost, ...rest } = best
  void _cost
  return { ...rest, reason }
}

interface Candidate {
  serviceId: string
  stepId?: string
  order: number
}

function rulePredecessors(map: HospitalMap, serviceId: string): string[] {
  return map.rules.filter((r) => r.after_service_id === serviceId).map((r) => r.before_service_id)
}

/** Chọn bước tốt nhất trong một nhóm cận lâm sàng còn lại */
function pickFromGroup(group: Candidate[], map: HospitalMap, load: PlaceLoad, from: string | null): StepChoice {
  const svc = (id: string) => map.services.find((s) => s.id === id)!
  const inGroup = new Set(group.map((c) => c.serviceId))
  const ready = group.filter((c) => !rulePredecessors(map, c.serviceId).some((b) => b !== c.serviceId && inGroup.has(b)))
  const pool = ready.length ? ready : [group[0]] // quy tắc vòng tròn: giữ thứ tự gốc

  const scored = pool.map((c) => {
    const s = svc(c.serviceId)
    const place = choosePlace(s, map, load, from)
    const score =
      (s.needs_fasting ? -FASTING_BONUS : 0) + place.waitMinutes + place.walkMinutes - s.result_minutes * RESULT_WEIGHT
    return { c, s, place, score }
  })
  scored.sort((a, b) => a.score - b.score || a.c.order - b.c.order)
  const best = scored[0]

  const reasons: string[] = []
  const blocked = group.filter((c) => !ready.includes(c))
  for (const r of map.rules) {
    if (r.before_service_id === best.c.serviceId && blocked.some((b) => b.serviceId === r.after_service_id)) {
      reasons.push(`Bệnh viện quy định làm trước ${svc(r.after_service_id).name}${r.reason ? `: ${r.reason}` : ''}`)
    }
  }
  if (best.s.needs_fasting) reasons.push('Làm trước vì cần còn nhịn ăn, xong là bạn được ăn uống')
  if (scored.length > 1 && !best.s.needs_fasting) {
    const others = scored.slice(1)
    if (best.s.result_minutes >= 30 && others.every((o) => o.s.result_minutes < best.s.result_minutes)) {
      reasons.push(`Làm sớm vì phải chờ kết quả khoảng ${best.s.result_minutes} phút, trong lúc chờ bạn làm việc khác`)
    } else if (others.every((o) => o.place.waitMinutes > best.place.waitMinutes)) {
      reasons.push('Đang ít người chờ hơn các bước khác')
    }
  }
  if (best.place.reason) reasons.push(best.place.reason)
  return { ...best.place, serviceId: best.c.serviceId, stepId: best.c.stepId, reasons }
}

/**
 * Sắp xếp toàn bộ danh sách dịch vụ khi tạo lượt khám.
 * Mô phỏng: chọn lần lượt, sau mỗi bước người bệnh đứng ở phòng vừa làm.
 */
export function planOrder(serviceIds: string[], map: HospitalMap, load: PlaceLoad, start?: string | null): StepChoice[] {
  const svc = (id: string) => map.services.find((s) => s.id === id)
  const out: StepChoice[] = []
  const simLoad: PlaceLoad = { ...load }
  let at: string | null = start ?? null
  const group: Candidate[] = []

  const flush = () => {
    while (group.length) {
      const choice = pickFromGroup(group, map, simLoad, at)
      out.push(choice)
      group.splice(
        group.findIndex((c) => c.serviceId === choice.serviceId),
        1,
      )
      if (choice.placeId) at = choice.placeId
    }
  }

  serviceIds.forEach((id, order) => {
    const s = svc(id)
    if (!s) return
    if (isFlexible(s)) {
      group.push({ serviceId: id, order })
      return
    }
    flush()
    const place = choosePlace(s, map, simLoad, at)
    out.push({ ...place, serviceId: id, reasons: place.reason ? [place.reason] : [] })
    if (place.placeId) at = place.placeId
  })
  flush()
  return out
}

/**
 * Chọn bước kế tiếp cho một lượt khám đang diễn ra (gọi khi người bệnh vừa xong một bước).
 * Trả về null nếu không còn bước chờ.
 */
export function planNext(steps: VisitStep[], map: HospitalMap, load: PlaceLoad, from?: string | null): StepChoice | null {
  const svc = (id: string) => map.services.find((s) => s.id === id)
  const pending = [...steps].filter((s) => s.status === 'pending').sort((a, b) => a.position - b.position)
  if (!pending.length) return null
  const first = pending[0]
  const firstSvc = svc(first.service_id)
  if (!firstSvc) return { serviceId: first.service_id, stepId: first.id, placeId: null, waiting: 0, waitMinutes: 0, walkMinutes: 0, reason: null, reasons: [] }

  if (!isFlexible(firstSvc)) {
    const place = choosePlace(firstSvc, map, load, from)
    return { ...place, serviceId: first.service_id, stepId: first.id, reasons: place.reason ? [place.reason] : [] }
  }

  // Nhóm cận lâm sàng liền nhau còn chờ (dừng ở bước không linh hoạt đầu tiên)
  const group: Candidate[] = []
  for (const s of pending) {
    if (!isFlexible(svc(s.service_id))) break
    group.push({ serviceId: s.service_id, stepId: s.id, order: s.position })
  }
  return pickFromGroup(group, map, load, from ?? null)
}

/** Giải thích vì sao bước đang làm được xếp ở đây (hiện cho người bệnh) */
export function explainStep(steps: VisitStep[], current: VisitStep, map: HospitalMap, load: PlaceLoad): string[] {
  const svc = (id: string) => map.services.find((s) => s.id === id)
  const s = svc(current.service_id)
  if (!s) return []
  const reasons: string[] = []
  const pendingIds = new Set(steps.filter((x) => x.status === 'pending').map((x) => x.service_id))
  for (const r of map.rules) {
    if (r.before_service_id === s.id && pendingIds.has(r.after_service_id)) {
      reasons.push(`Làm trước ${svc(r.after_service_id)?.name ?? 'bước sau'}${r.reason ? `: ${r.reason}` : ''}`)
    }
  }
  if (isFlexible(s) && s.needs_fasting) reasons.push('Làm trước vì cần còn nhịn ăn, xong là bạn được ăn uống')
  else if (isFlexible(s) && s.result_minutes >= 30) reasons.push(`Làm sớm vì phải chờ kết quả khoảng ${s.result_minutes} phút`)
  const places = servicePlaces(s)
  if (places.length > 1 && current.place_id) {
    const mine = load[current.place_id] ?? 0
    const others = places.filter((p) => p !== current.place_id).map((p) => load[p] ?? 0)
    const p = map.places.find((x) => x.id === current.place_id)
    if (others.some((o) => o > mine)) reasons.push(`${p?.code ? 'Phòng ' + p.code : p?.name} đang vắng hơn phòng khác cùng làm dịch vụ này`)
  }
  return reasons
}

/** Ước lượng thời gian chờ ở phòng (phút) */
export function estimateWait(service: Service | undefined, placeId: string | null | undefined, load: PlaceLoad): number | null {
  if (!service || !placeId) return null
  return Math.max(0, (load[placeId] ?? 0) - 1) * service.avg_minutes
}
