import { describe, expect, it } from 'vitest'
import { findRoute } from '../route'
import { advanceSteps, displayName, setStepStatus } from '../visitLogic'
import { toCsv } from '../csv'
import { buildDemoSeed } from '../../data/demoSeed'
import type { VisitStep } from '../types'

const seed = buildDemoSeed()

describe('findRoute', () => {
  it('đi từ cổng đến phòng lấy máu tầng 2 bằng thang máy', () => {
    const r = findRoute(seed.places, seed.paths, 'gate', 'r201')!
    expect(r).not.toBeNull()
    expect(r.legs.map((l) => l.to.id)).toEqual(['lobby', 'lift1', 'lift2', 'hall2', 'r201'])
    expect(r.legs[2].icon).toBe('elevator')
  })

  it('dùng chỉ dẫn chiều về khi đi ngược', () => {
    const r = findRoute(seed.places, seed.paths, 'r101', 'cashier')!
    expect(r.legs[0].instruction).toBe('Ra khỏi phòng, rẽ trái.')
    expect(r.legs.at(-1)!.to.id).toBe('cashier')
  })

  it('xe lăn không đi cầu thang', () => {
    const noLift = seed.paths.filter((p) => p.id !== 'p-lift1-2')
    expect(findRoute(seed.places, noLift, 'gate', 'r201')!.legs.some((l) => l.pathId === 'p-stair1-2')).toBe(true)
    expect(findRoute(seed.places, noLift, 'gate', 'r201', true)).toBeNull()
  })

  it('đường một chiều không đi ngược được', () => {
    const oneWay = seed.paths.map((p) => (p.id === 'p-gate-lobby' ? { ...p, reverse_instruction: null } : p))
    expect(findRoute(seed.places, oneWay, 'lobby', 'gate')).toBeNull()
  })

  it('đang ở đúng chỗ thì không có chặng nào', () => {
    expect(findRoute(seed.places, seed.paths, 'r101', 'r101')!.legs).toHaveLength(0)
  })

  it('mọi phòng trong dữ liệu mẫu đều đến được từ cổng', () => {
    for (const p of seed.places) {
      expect(findRoute(seed.places, seed.paths, 'gate', p.id), p.name).not.toBeNull()
    }
  })
})

describe('visit logic', () => {
  const steps: VisitStep[] = [1, 2, 3].map((n) => ({ id: 's' + n, position: n, status: 'pending', note: null, service_id: 'x' }))

  it('bước đầu tiên thành đang làm', () => {
    const r = advanceSteps(steps, 'active')
    expect(r.steps.map((s) => s.status)).toEqual(['current', 'pending', 'pending'])
  })

  it('xong bước hiện tại thì chuyển bước sau, hết bước thì hoàn tất', () => {
    let r = advanceSteps(steps, 'active')
    r = advanceSteps(setStepStatus(r.steps, 's1', 'done'), r.status)
    expect(r.steps[1].status).toBe('current')
    r = advanceSteps(setStepStatus(r.steps, 's2', 'skipped'), r.status)
    r = advanceSteps(setStepStatus(r.steps, 's3', 'done'), r.status)
    expect(r.status).toBe('completed')
    r = advanceSteps(setStepStatus(r.steps, 's3', 'pending'), r.status)
    expect(r.status).toBe('active')
    expect(r.steps[2].status).toBe('current')
  })

  it('chuyển sang một bước khác thì bước đang làm cũ quay về chờ', () => {
    const r = advanceSteps(steps, 'active')
    const s = setStepStatus(r.steps, 's3', 'current')
    expect(s.map((x) => x.status)).toEqual(['pending', 'pending', 'current'])
  })

  it('tên gọi là từ cuối', () => {
    expect(displayName('  Nguyễn Thị   Lan ')).toBe('Lan')
    expect(displayName(null)).toBeNull()
  })
})

describe('csv', () => {
  it('escape dấu phẩy, ngoặc kép và chặn công thức', () => {
    expect(toCsv([['a,b', 'say "hi"', '=SUM(A1)', 5]])).toBe('"a,b","say ""hi""",\'=SUM(A1),5')
  })
})
