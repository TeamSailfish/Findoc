import type { StepStatus, VisitStatus, VisitStep } from './types'

/**
 * Giống hàm advance_visit trong SQL: nếu chưa có bước "đang làm" thì chuyển
 * bước chờ đầu tiên thành "đang làm"; hết bước thì lượt khám hoàn tất.
 * Dùng cho chế độ Demo.
 */
export function advanceSteps(steps: VisitStep[], status: VisitStatus): { steps: VisitStep[]; status: VisitStatus } {
  const sorted = [...steps].sort((a, b) => a.position - b.position).map((s) => ({ ...s }))
  if (!sorted.some((s) => s.status === 'current')) {
    const next = sorted.find((s) => s.status === 'pending')
    if (next) next.status = 'current'
  }
  const open = sorted.some((s) => s.status === 'pending' || s.status === 'current')
  let next: VisitStatus = status
  if (!open && status === 'active') next = 'completed'
  if (open && status === 'completed') next = 'active'
  return { steps: sorted, status: next }
}

export function setStepStatus(steps: VisitStep[], stepId: string, status: StepStatus): VisitStep[] {
  return steps.map((s) => {
    if (s.id === stepId) return { ...s, status }
    if (status === 'current' && s.status === 'current') return { ...s, status: 'pending' as StepStatus }
    return s
  })
}

/** Tên gọi hiển thị cho bệnh nhân: từ cuối của họ tên ("Nguyễn Văn An" → "An") */
export function displayName(fullName: string | null): string | null {
  if (!fullName) return null
  const parts = fullName.trim().split(/\s+/)
  return parts[parts.length - 1] || null
}

export const STEP_STATUS_LABEL: Record<StepStatus, string> = {
  pending: 'Chờ',
  current: 'Đang làm',
  done: 'Xong',
  skipped: 'Bỏ qua',
}

export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
  active: 'Đang khám',
  completed: 'Hoàn tất',
  cancelled: 'Đã huỷ',
}
