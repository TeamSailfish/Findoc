import type { HisConfig, Service } from './types'

/**
 * Lớp tương thích HIS.
 *
 * Mỗi bệnh viện dùng một phần mềm HIS khác nhau, mã dịch vụ và cách in phiếu khác nhau.
 * Findoc không phụ thuộc vào HIS nào: mọi nguồn dữ liệu được đưa về cùng một dạng
 * (ParsedOrder), rồi so khớp với danh mục dịch vụ của bệnh viện qua bảng ánh xạ
 * (services.his_codes + services.aliases).
 *
 * Nguồn hỗ trợ:
 *  1. File XML theo chuẩn dữ liệu đầu ra của Bộ Y tế (QĐ 130/QĐ-BYT và sửa đổi): mọi HIS
 *     khám chữa bệnh BHYT đều phải xuất được. Đọc MA_BN, HO_TEN (bảng 1) và
 *     MA_DICH_VU, TEN_DICH_VU (bảng 3). Hỗ trợ cả file gói có nội dung mã hoá base64.
 *  2. Nội dung JSON (từ mã QR hoặc API của HIS).
 *  3. Chữ trên phiếu: nội dung QR/mã vạch, chữ đọc bằng OCR, hoặc dán tay.
 *     Mã được bắt bằng biểu thức chính quy cấu hình riêng cho từng bệnh viện.
 */

export interface OrderItem {
  code: string | null
  name: string | null
  /** Dòng chữ gốc (để nhân viên đối chiếu) */
  raw: string
}

export interface ParsedOrder {
  source: 'xml' | 'json' | 'text'
  ticketNo: string | null
  patientCode: string | null
  patientName: string | null
  items: OrderItem[]
}

export interface MatchResult {
  item: OrderItem
  serviceId: string | null
  /** 1 = khớp mã chính xác; 0.6–0.99 = khớp tên gần đúng */
  confidence: number
  how: 'code' | 'name' | 'alias' | 'fuzzy' | null
}

// ---------------------------------------------------------------- chuẩn hoá

export function normText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function normCode(s: string): string {
  return s.replace(/\s+/g, '').toUpperCase()
}

// ---------------------------------------------------------------- XML 130/QĐ-BYT

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .trim()
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64.replace(/\s+/g, ''))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8').decode(bytes)
}

/** Lấy các phần tử lá <TEN>giá trị</TEN> theo đúng thứ tự xuất hiện */
function leafElements(xml: string): [string, string][] {
  const out: [string, string][] = []
  const re = /<([A-Za-z_][\w.-]*)(?:\s[^>]*)?>((?:(?!<[A-Za-z_/])[\s\S])*?|<!\[CDATA\[[\s\S]*?\]\]>)<\/\1>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) out.push([m[1].toUpperCase(), decodeEntities(m[2])])
  return out
}

export function looksLikeXml(text: string): boolean {
  return /^\s*(<\?xml|<[A-Za-z_])/.test(text) && /<\/[A-Za-z_]/.test(text)
}

/**
 * Đọc XML theo chuẩn 130/QĐ-BYT. Không phụ thuộc tên thẻ bao ngoài (mỗi HIS đặt có thể
 * khác nhau), chỉ dựa vào tên chỉ tiêu chuẩn: MA_BN, HO_TEN, MA_LK, MA_DICH_VU, TEN_DICH_VU.
 * Bỏ qua dòng vật tư y tế (có MA_VAT_TU, không có MA_DICH_VU).
 */
export function parseXml130(xml: string): ParsedOrder {
  // File gói (giám định): nội dung từng bảng nằm trong NOIDUNGFILE dạng base64
  const embedded = [...xml.matchAll(/<NOIDUNGFILE>\s*([A-Za-z0-9+/=\s]+?)\s*<\/NOIDUNGFILE>/gi)]
  if (embedded.length) {
    const parts = embedded.map((m) => {
      try {
        return parseXml130(base64ToUtf8(m[1]))
      } catch {
        return null
      }
    })
    return mergeOrders(parts.filter((p): p is ParsedOrder => !!p), 'xml')
  }

  const leaves = leafElements(xml)
  const first = (tag: string) => leaves.find(([t, v]) => t === tag && v)?.[1] ?? null
  const items: OrderItem[] = []
  let cur: OrderItem | null = null
  for (const [tag, value] of leaves) {
    if (tag === 'MA_DICH_VU') {
      if (!value) {
        cur = null
        continue
      }
      cur = { code: value, name: null, raw: value }
      items.push(cur)
    } else if (tag === 'TEN_DICH_VU' && cur && !cur.name) {
      cur.name = value || null
      cur.raw = `${cur.code} – ${value}`
    } else if ((tag === 'MA_VAT_TU' || tag === 'MA_THUOC') && value) {
      cur = null
    }
  }
  return {
    source: 'xml',
    ticketNo: first('MA_LK'),
    patientCode: first('MA_BN'),
    patientName: first('HO_TEN'),
    items: dedupe(items),
  }
}

function mergeOrders(parts: ParsedOrder[], source: ParsedOrder['source']): ParsedOrder {
  return {
    source,
    ticketNo: parts.find((p) => p.ticketNo)?.ticketNo ?? null,
    patientCode: parts.find((p) => p.patientCode)?.patientCode ?? null,
    patientName: parts.find((p) => p.patientName)?.patientName ?? null,
    items: dedupe(parts.flatMap((p) => p.items)),
  }
}

function dedupe(items: OrderItem[]): OrderItem[] {
  const seen = new Set<string>()
  return items.filter((i) => {
    const key = i.code ? 'c:' + normCode(i.code) : 'n:' + normText(i.name ?? i.raw)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// ---------------------------------------------------------------- JSON

const CODE_KEYS = ['ma_dich_vu', 'ma_dv', 'ma', 'code', 'service_code', 'madv']
const NAME_KEYS = ['ten_dich_vu', 'ten_dv', 'ten', 'name', 'service_name', 'tendv']

function pick(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const [k, v] of Object.entries(obj)) {
    if (keys.includes(k.toLowerCase()) && (typeof v === 'string' || typeof v === 'number')) return String(v)
  }
  return null
}

function parseJson(data: unknown): ParsedOrder | null {
  const items: OrderItem[] = []
  let ticketNo: string | null = null
  let patientCode: string | null = null
  let patientName: string | null = null

  const walk = (v: unknown, depth: number) => {
    if (depth > 6 || v === null || typeof v !== 'object') return
    if (Array.isArray(v)) {
      v.forEach((x) => {
        if (typeof x === 'string') items.push({ code: x, name: null, raw: x })
        else walk(x, depth + 1)
      })
      return
    }
    const o = v as Record<string, unknown>
    const code = pick(o, CODE_KEYS)
    const name = pick(o, NAME_KEYS)
    if (code || name) {
      if (depth > 0 || !pick(o, ['ma_bn', 'ho_ten'])) items.push({ code, name, raw: [code, name].filter(Boolean).join(' – ') })
    }
    ticketNo ??= pick(o, ['so_phieu', 'ma_lk', 'ticket', 'stt'])
    patientCode ??= pick(o, ['ma_bn', 'patient_code', 'mabn'])
    patientName ??= pick(o, ['ho_ten', 'patient_name', 'hoten'])
    for (const [k, child] of Object.entries(o)) {
      if (typeof child === 'object') walk(child, k.toLowerCase().includes('benh_nhan') ? depth : depth + 1)
    }
  }
  walk(data, 0)
  if (!items.length && !patientCode) return null
  return { source: 'json', ticketNo, patientCode, patientName, items: dedupe(items) }
}

// ---------------------------------------------------------------- chữ (QR, OCR, dán tay)

/** Mã dịch vụ mặc định: cụm chữ-số có dấu chấm/gạch, ví dụ 23.0001.1494, XN-001, CDHA_02 */
export const DEFAULT_CODE_REGEX = String.raw`\b[A-Z0-9]{1,8}(?:[.\-_][A-Z0-9]{1,8}){1,4}\b`

function safeRegex(src: string | undefined, flags: string): RegExp | null {
  if (!src) return null
  try {
    return new RegExp(src, flags)
  } catch {
    return null
  }
}

function capture(text: string, src: string | undefined): string | null {
  const re = safeRegex(src, 'i')
  const m = re?.exec(text)
  return m ? (m[1] ?? m[0]).trim() : null
}

const HEADER_WORDS = /^(so phieu|ma bn|ma benh nhan|ho ten|ho va ten|nam sinh|ngay sinh|dia chi|gioi tinh|chan doan|bac si|khoa|phong|ngay|so the|bhyt|doi tuong|phieu chi dinh|benh vien|stt|ten dich vu|so luong|don gia|thanh tien|tong)/

/** Đọc nội dung QR / mã vạch / chữ OCR / văn bản dán vào */
export function parseOrderText(text: string, config: HisConfig = {}): ParsedOrder {
  const trimmed = text.trim()
  if (looksLikeXml(trimmed)) return parseXml130(trimmed)
  if (/^[[{]/.test(trimmed)) {
    try {
      const j = parseJson(JSON.parse(trimmed))
      if (j) return j
    } catch {
      /* không phải JSON, đọc như chữ */
    }
  }

  const ticketNo = capture(trimmed, config.ticket_regex) ?? capture(trimmed, String.raw`(?:s[ốo]\s*phi[ếe]u|stt|s[ốo]\s*th[ứu]\s*t[ựu])\s*[:#]?\s*([A-Z0-9-]+)`)
  const patientCode = capture(trimmed, config.patient_code_regex) ?? capture(trimmed, String.raw`(?:m[ãa]\s*(?:bn|b[ệe]nh\s*nh[âa]n|y\s*t[ếe]))\s*[:#]?\s*([A-Z0-9-]+)`)
  const patientName = capture(trimmed, config.patient_name_regex) ?? capture(trimmed, String.raw`h[ọo]\s*(?:v[àa]\s*)?t[êe]n\s*(?:ng[ưu][ờo]i\s*b[ệe]nh)?\s*[:]\s*([^\n\r,;|]+)`)

  const codeRe = safeRegex(config.code_regex || DEFAULT_CODE_REGEX, 'gi')!
  const delim = config.delimiter ? new RegExp(`[\\r\\n${config.delimiter.replace(/[\\\]^-]/g, '\\$&')}]+`) : /[\r\n]+/
  const items: OrderItem[] = []

  for (const rawLine of trimmed.split(delim)) {
    const line = rawLine.trim()
    if (!line) continue
    const n = normText(line)
    if (!n || HEADER_WORDS.test(n)) continue
    // Một đoạn chỉ gồm một "từ" dạng mã (thường gặp trong nội dung QR) thì coi là mã, kể cả không có số
    const bareCode = /^[A-Z0-9][A-Z0-9._-]{1,29}$/i.test(line) && /[._-]|\d/.test(line)
    const codes = bareCode ? [line] : [...line.matchAll(codeRe)].map((m) => (m[1] ?? m[0]).trim()).filter((c) => /\d/.test(c) || (c === c.toUpperCase() && /^[A-Z]{2,}(?:[._-][A-Z0-9]{2,})+$/.test(c)))
    // tên = phần chữ còn lại sau khi bỏ mã, số thứ tự đầu dòng, số lượng/đơn giá cuối dòng
    const name = line
      .replace(codeRe, ' ')
      .replace(/^\s*\d{1,3}[.)\s]+/, '')
      .replace(/(\s+\d[\d.,]*)+\s*(đ|vnd)?\s*$/i, '')
      .replace(/[|;:\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
    const hasLetters = /[\p{L}]{3,}/u.test(name)
    if (codes.length) codes.forEach((code, i) => items.push({ code, name: i === 0 && hasLetters ? name : null, raw: line }))
    else if (hasLetters && name.length <= 160) items.push({ code: null, name, raw: line })
  }
  return { source: 'text', ticketNo, patientCode, patientName, items: dedupe(items) }
}

// ---------------------------------------------------------------- so khớp với danh mục

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>()
  const t = ` ${s} `
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2)
    m.set(g, (m.get(g) ?? 0) + 1)
  }
  return m
}

/** Độ giống nhau Dice trên cặp ký tự (0–1), chịu được lỗi OCR nhỏ */
export function similarity(a: string, b: string): number {
  const x = normText(a)
  const y = normText(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const A = bigrams(x)
  const B = bigrams(y)
  let inter = 0
  for (const [g, n] of A) inter += Math.min(n, B.get(g) ?? 0)
  const total = [...A.values()].reduce((s, n) => s + n, 0) + [...B.values()].reduce((s, n) => s + n, 0)
  return (2 * inter) / total
}

const FUZZY_MIN = 0.62

export function matchItems(items: OrderItem[], services: Service[]): MatchResult[] {
  const byCode = new Map<string, string>()
  for (const s of services) for (const c of s.his_codes ?? []) byCode.set(normCode(c), s.id)

  return items.map((item) => {
    if (item.code) {
      const hit = byCode.get(normCode(item.code))
      if (hit) return { item, serviceId: hit, confidence: 1, how: 'code' }
    }
    const text = item.name ?? (item.code ? null : item.raw)
    if (!text) return { item, serviceId: null, confidence: 0, how: null }
    const nt = normText(text)

    let best: MatchResult = { item, serviceId: null, confidence: 0, how: null }
    for (const s of services) {
      const candidates: [string, 'name' | 'alias'][] = [[s.name, 'name'], ...(s.aliases ?? []).map((a): [string, 'alias'] => [a, 'alias'])]
      for (const [label, kind] of candidates) {
        const nl = normText(label)
        if (!nl) continue
        let score = similarity(nt, nl)
        if (nt === nl) score = 0.99
        else if (nl.length >= 6 && (nt.includes(nl) || nl.includes(nt))) score = Math.max(score, 0.9)
        if (score > best.confidence) best = { item, serviceId: s.id, confidence: score, how: score >= 0.99 ? kind : 'fuzzy' }
      }
    }
    return best.confidence >= FUZZY_MIN ? best : { item, serviceId: null, confidence: best.confidence, how: null }
  })
}

/** Ghép kết quả: danh sách dịch vụ không trùng, giữ thứ tự xuất hiện trên phiếu */
export function matchedServiceIds(results: MatchResult[]): string[] {
  const out: string[] = []
  for (const r of results) if (r.serviceId && !out.includes(r.serviceId)) out.push(r.serviceId)
  return out
}
