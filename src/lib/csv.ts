import type { Service, Visit } from './types'
import { STEP_STATUS_LABEL, VISIT_STATUS_LABEL } from './visitLogic'

function cell(v: unknown): string {
  if (v === null || v === undefined) return ''
  let s = String(v)
  // Chặn công thức Excel (CSV injection)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

function fmt(iso: string | null) {
  return iso ? new Date(iso).toLocaleString('vi-VN') : ''
}

export function visitsToCsv(visits: Visit[], services: Service[]): string {
  const name = (id: string) => services.find((s) => s.id === id)?.name ?? id
  const header = [
    'Thời gian tạo',
    'Số phiếu',
    'Họ tên',
    'Mã BN / BHYT',
    'Số điện thoại',
    'Năm sinh',
    'Đồng ý lưu thông tin',
    'Trạng thái',
    'Số bước',
    'Đã xong',
    'Các bước',
    'Hoàn tất lúc',
    'Thời gian khám (phút)',
  ]
  const rows = visits.map((v) => {
    const done = v.steps.filter((s) => s.status === 'done').length
    const minutes = v.completed_at ? Math.round((new Date(v.completed_at).getTime() - new Date(v.created_at).getTime()) / 60000) : ''
    return [
      fmt(v.created_at),
      v.ticket_no,
      v.patient_name,
      v.patient_code,
      v.patient_phone,
      v.patient_birth_year,
      v.consent ? 'Có' : 'Không',
      VISIT_STATUS_LABEL[v.status],
      v.steps.length,
      done,
      v.steps.map((s) => `${name(s.service_id)} (${STEP_STATUS_LABEL[s.status]})`).join(' → '),
      fmt(v.completed_at),
      minutes,
    ]
  })
  return toCsv([header, ...rows])
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  // BOM để Excel đọc đúng tiếng Việt
  const blob = new Blob(['﻿' + text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
