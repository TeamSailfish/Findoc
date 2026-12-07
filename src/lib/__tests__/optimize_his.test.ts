import { describe, expect, it } from 'vitest'
import { buildDemoSeed } from '../../data/demoSeed'
import { choosePlace, planNext, planOrder } from '../optimize'
import { matchItems, matchedServiceIds, parseOrderText, parseXml130, similarity } from '../his'
import type { HospitalMap, VisitStep } from '../types'

const seed = buildDemoSeed()
const map: HospitalMap = { places: seed.places, paths: seed.paths, services: seed.services, rules: seed.rules }
const svc = (id: string) => seed.services.find((s) => s.id === id)!

describe('tối ưu thứ tự', () => {
  it('chọn phòng lấy máu vắng hơn', () => {
    const c = choosePlace(svc('s-mau'), map, { r201: 6, r203: 1 }, 'hall2')
    expect(c.placeId).toBe('r203')
    expect(c.reason).toContain('203')
  })

  it('giữ nguyên bước khám / đóng tiền / thuốc, chỉ đảo cận lâm sàng', () => {
    const ids = ['s-reception', 's-cashier', 's-noi', 's-sieuam', 's-nuoctieu', 's-mau', 's-noi-kq', 's-thuoc']
    const order = planOrder(ids, map, {}, 'gate').map((c) => c.serviceId)
    expect(order.slice(0, 3)).toEqual(['s-reception', 's-cashier', 's-noi'])
    expect(order.slice(-2)).toEqual(['s-noi-kq', 's-thuoc'])
    expect(new Set(order.slice(3, 6))).toEqual(new Set(['s-sieuam', 's-nuoctieu', 's-mau']))
  })

  it('nhịn ăn làm trước; quy tắc siêu âm trước nước tiểu luôn được tuân theo', () => {
    const order = planOrder(['s-nuoctieu', 's-sieuam', 's-mau'], map, {}, 'lobby')
    expect(order[0].serviceId).toBe('s-mau')
    expect(order[0].reasons.join(' ')).toContain('nhịn ăn')
    const ids = order.map((c) => c.serviceId)
    expect(ids.indexOf('s-sieuam')).toBeLessThan(ids.indexOf('s-nuoctieu'))
  })

  it('quy tắc thắng cả khi phòng siêu âm rất đông', () => {
    const order = planOrder(['s-nuoctieu', 's-sieuam'], map, { r301: 20 }, 'lobby').map((c) => c.serviceId)
    expect(order).toEqual(['s-sieuam', 's-nuoctieu'])
  })

  it('không có ràng buộc thì ưu tiên chỗ ít chờ', () => {
    const noRules = { ...map, rules: [] }
    const a = planOrder(['s-xquang', 's-sieuam'], noRules, { r301: 0, r302: 10 }, 'lift3')
    expect(a[0].serviceId).toBe('s-sieuam')
    const b = planOrder(['s-xquang', 's-sieuam'], noRules, { r301: 10, r302: 0 }, 'lift3')
    expect(b[0].serviceId).toBe('s-xquang')
  })

  it('planNext chọn trong nhóm cận lâm sàng còn lại, không vượt qua bước đọc kết quả', () => {
    const steps: VisitStep[] = [
      { id: '1', position: 1, service_id: 's-noi', status: 'done', note: null },
      { id: '2', position: 2, service_id: 's-nuoctieu', status: 'pending', note: null },
      { id: '3', position: 3, service_id: 's-sieuam', status: 'pending', note: null },
      { id: '4', position: 4, service_id: 's-noi-kq', status: 'pending', note: null },
      { id: '5', position: 5, service_id: 's-xquang', status: 'pending', note: null },
    ]
    const next = planNext(steps, map, {}, 'r101')!
    expect(next.stepId).toBe('3') // siêu âm trước nước tiểu (quy tắc)
    expect(next.reasons.join(' ')).toContain('Bệnh viện quy định')
    steps[2].status = 'done'
    steps[1].status = 'done'
    expect(planNext(steps, map, {}, 'r301')!.stepId).toBe('4')
  })
})

describe('đọc phiếu chỉ định', () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<CHI_TIEU_CHI_TIET_DVKT_VA_VTYT><DSACH_CHI_TIET_DVKT>
  <CHI_TIET_DVKT><MA_LK>LK0001</MA_LK><STT>1</STT><MA_DICH_VU>XN-001</MA_DICH_VU><MA_VAT_TU></MA_VAT_TU><TEN_DICH_VU><![CDATA[Định lượng Glucose [Máu]]]></TEN_DICH_VU></CHI_TIET_DVKT>
  <CHI_TIET_DVKT><MA_LK>LK0001</MA_LK><STT>2</STT><MA_DICH_VU>CDHA-SA</MA_DICH_VU><TEN_DICH_VU>Siêu âm ổ bụng tổng quát</TEN_DICH_VU></CHI_TIET_DVKT>
  <CHI_TIET_DVKT><MA_LK>LK0001</MA_LK><STT>3</STT><MA_DICH_VU></MA_DICH_VU><MA_VAT_TU>VT01</MA_VAT_TU><TEN_VAT_TU>Bơm tiêm</TEN_VAT_TU></CHI_TIET_DVKT>
  <CHI_TIET_DVKT><MA_LK>LK0001</MA_LK><STT>4</STT><MA_DICH_VU>99.9999</MA_DICH_VU><TEN_DICH_VU>Tổng phân tích nước tiểu (10 thông số)</TEN_DICH_VU></CHI_TIET_DVKT>
</DSACH_CHI_TIET_DVKT></CHI_TIEU_CHI_TIET_DVKT_VA_VTYT>`

  it('đọc XML bảng 3 chuẩn 130/QĐ-BYT, bỏ dòng vật tư', () => {
    const o = parseXml130(xml)
    expect(o.ticketNo).toBe('LK0001')
    expect(o.items.map((i) => i.code)).toEqual(['XN-001', 'CDHA-SA', '99.9999'])
    expect(o.items[0].name).toBe('Định lượng Glucose [Máu]')
  })

  it('đọc file gói có nội dung base64 (XML1 + XML3)', () => {
    const xml1 = '<TONG_HOP><MA_LK>LK0001</MA_LK><MA_BN>BN123</MA_BN><HO_TEN>Trần Thị Mai</HO_TEN></TONG_HOP>'
    const b64 = (t: string) => btoa(String.fromCharCode(...new TextEncoder().encode(t)))
    const pkg = `<GIAMDINHHS><THONGTINHOSO><DANHSACHHOSO><HOSO>
      <FILEHOSO><LOAIHOSO>XML1</LOAIHOSO><NOIDUNGFILE>${b64(xml1)}</NOIDUNGFILE></FILEHOSO>
      <FILEHOSO><LOAIHOSO>XML3</LOAIHOSO><NOIDUNGFILE>${b64(xml)}</NOIDUNGFILE></FILEHOSO>
    </HOSO></DANHSACHHOSO></THONGTINHOSO></GIAMDINHHS>`
    const o = parseXml130(pkg)
    expect(o.patientName).toBe('Trần Thị Mai')
    expect(o.patientCode).toBe('BN123')
    expect(o.items).toHaveLength(3)
  })

  it('khớp theo mã HIS, rồi theo tên gọi khác / tên gần đúng', () => {
    const o = parseXml130(xml)
    const m = matchItems(o.items, seed.services)
    expect(m[0]).toMatchObject({ serviceId: 's-mau', how: 'code' })
    expect(m[1]).toMatchObject({ serviceId: 's-sieuam', how: 'code' })
    expect(m[2].serviceId).toBe('s-nuoctieu') // mã lạ nhưng tên khớp tên gọi khác
    expect(m[2].confidence).toBeGreaterThan(0.6)
  })

  it('đọc chữ OCR từ phiếu in, chịu lỗi chính tả nhỏ', () => {
    const ocr = `BỆNH VIỆN ĐA KHOA FINDOC
PHIẾU CHỈ ĐỊNH CẬN LÂM SÀNG
Số phiếu: A015      Mã BN: BN2612050015
Họ tên: Nguyễn Thị Lan
STT  Tên dịch vụ                         SL   Đơn giá
1    Tong phân tích tế bào máu ngoai vi   1    46.200
2    Đinh lượng Glucose                   1    21.500
3    Siêu âm ổ bụng tổng quat             1    43.900
Bác sĩ chỉ định: BS. Trần Văn A`
    const o = parseOrderText(ocr)
    expect(o.ticketNo).toBe('A015')
    expect(o.patientCode).toBe('BN2612050015')
    expect(o.patientName).toBe('Nguyễn Thị Lan')
    const ids = matchedServiceIds(matchItems(o.items, seed.services))
    expect(ids).toEqual(['s-mau', 's-sieuam'])
  })

  it('đọc nội dung QR dạng mã cách nhau bằng dấu ; theo cấu hình bệnh viện', () => {
    const o = parseOrderText('PH:A099;XN-001;XN-NT;CDHA-XQ', { delimiter: ';', ticket_regex: 'PH:([A-Z0-9]+)' })
    expect(o.ticketNo).toBe('A099')
    expect(matchedServiceIds(matchItems(o.items, seed.services))).toEqual(['s-mau', 's-nuoctieu', 's-xquang'])
  })

  it('đọc JSON từ QR / API', () => {
    const o = parseOrderText(JSON.stringify({ so_phieu: 'B1', benh_nhan: { ho_ten: 'A', ma_bn: 'X1' }, dich_vu: [{ ma: 'CDHA-SA' }, { ten: 'Chụp X-quang ngực thẳng' }] }))
    expect(o.patientCode).toBe('X1')
    expect(matchedServiceIds(matchItems(o.items, seed.services))).toEqual(['s-sieuam', 's-xquang'])
  })

  it('nhận mã chỉ có chữ viết hoa (CDHA-SA) nhưng không nhầm chữ thường (X-quang)', () => {
    const o = parseOrderText('1  CDHA-SA  Siêu âm ổ bụng\n2  Chụp X-quang ngực thẳng')
    expect(o.items[0].code).toBe('CDHA-SA')
    expect(o.items[1].code).toBeNull()
    const m = matchItems(o.items, seed.services)
    expect(m[0].how).toBe('code')
    expect(m[1].serviceId).toBe('s-xquang')
  })

  it('cấu hình regex sai không làm sập app', () => {
    expect(() => parseOrderText('XN-001', { code_regex: '([' })).not.toThrow()
  })

  it('độ giống nhau', () => {
    expect(similarity('Siêu âm ổ bụng', 'sieu am o bung')).toBe(1)
    expect(similarity('Siêu âm ổ bụng', 'Chụp X-quang')).toBeLessThan(0.4)
  })
})
