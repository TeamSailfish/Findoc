import type { DirIcon, PathEdge, Place } from './types'

export interface RouteLeg {
  pathId: string
  from: Place
  to: Place
  instruction: string
  icon: DirIcon
  photoUrl: string | null
  distance: number
}

export interface Route {
  legs: RouteLeg[]
  distance: number
}

const STAIRS_PENALTY = 3

interface Arc {
  to: string
  edge: PathEdge
  reverse: boolean
}

/**
 * Tìm đường ngắn nhất (Dijkstra) giữa hai điểm.
 * Mỗi đoạn đường đi được chiều thuận; chiều ngược chỉ khi có reverse_instruction.
 * accessibleOnly = true: bỏ qua đoạn không đi được bằng xe lăn (ví dụ cầu thang).
 */
export function findRoute(
  places: Place[],
  paths: PathEdge[],
  fromId: string,
  toId: string,
  accessibleOnly = false,
): Route | null {
  const byId = new Map(places.map((p) => [p.id, p]))
  if (!byId.has(fromId) || !byId.has(toId)) return null
  if (fromId === toId) return { legs: [], distance: 0 }

  const adj = new Map<string, Arc[]>()
  const add = (from: string, arc: Arc) => {
    const list = adj.get(from)
    if (list) list.push(arc)
    else adj.set(from, [arc])
  }
  for (const e of paths) {
    if (accessibleOnly && !e.accessible) continue
    add(e.from_place_id, { to: e.to_place_id, edge: e, reverse: false })
    if (e.reverse_instruction && e.reverse_instruction.trim()) {
      add(e.to_place_id, { to: e.from_place_id, edge: e, reverse: true })
    }
  }

  const dist = new Map<string, number>([[fromId, 0]])
  const prev = new Map<string, { node: string; arc: Arc }>()
  const done = new Set<string>()

  // Đồ thị bệnh viện nhỏ (vài trăm điểm), dùng mảng thay vì heap là đủ
  while (true) {
    let cur: string | null = null
    let best = Infinity
    for (const [node, d] of dist) {
      if (!done.has(node) && d < best) {
        best = d
        cur = node
      }
    }
    if (cur === null || cur === toId) break
    done.add(cur)
    for (const arc of adj.get(cur) ?? []) {
      // Ưu tiên thang máy / đường bằng: đoạn có bậc thang tính nặng gấp 3 lần
      const nd = best + Math.max(1, arc.edge.distance_m) * (arc.edge.accessible ? 1 : STAIRS_PENALTY)
      if (nd < (dist.get(arc.to) ?? Infinity)) {
        dist.set(arc.to, nd)
        prev.set(arc.to, { node: cur, arc })
      }
    }
  }

  if (!dist.has(toId)) return null

  const legs: RouteLeg[] = []
  let node = toId
  while (node !== fromId) {
    const step = prev.get(node)!
    const { edge, reverse } = step.arc
    legs.unshift({
      pathId: edge.id,
      from: byId.get(step.node)!,
      to: byId.get(node)!,
      instruction: reverse ? edge.reverse_instruction! : edge.instruction,
      icon: reverse ? edge.reverse_icon : edge.icon,
      photoUrl: reverse ? edge.reverse_photo_url : edge.photo_url,
      distance: edge.distance_m,
    })
    node = step.node
  }
  return { legs, distance: legs.reduce((sum, l) => sum + l.distance, 0) }
}

/** Điểm xuất phát mặc định: lối vào đầu tiên, nếu không có thì điểm đầu tiên */
export function defaultStart(places: Place[]): Place | null {
  return places.find((p) => p.kind === 'entrance') ?? places[0] ?? null
}

export function placeLabel(p: Place): string {
  const parts = [p.name]
  if (p.code) parts[0] = `${p.name} (P.${p.code})`
  const where = [p.building, p.floor ? `Tầng ${p.floor}` : null].filter(Boolean).join(', ')
  if (where) parts.push(where)
  return parts.join(' · ')
}
