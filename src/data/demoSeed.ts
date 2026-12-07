import type { DirIcon, Hospital, JourneyTemplate, OrderingRule, PathEdge, Place, PlaceKind, Service, ServiceCategory, Visit } from '../lib/types'

/** Bệnh viện mẫu cho chế độ Demo. Bệnh viện thật nhập dữ liệu trong trang quản trị. */
export const DEMO_HOSPITAL_ID = 'demo-hospital'
export const DEMO_VISIT_TOKEN = 'demo'

export interface DemoDb {
  hospitals: Hospital[]
  places: Place[]
  paths: PathEdge[]
  services: Service[]
  templates: JourneyTemplate[]
  rules: OrderingRule[]
  visits: Visit[]
  members: { hospital_id: string; user_id: string; email: string; role: 'admin' | 'staff' }[]
}

const H = DEMO_HOSPITAL_ID

function place(id: string, kind: PlaceKind, name: string, floor: string, code: string | null = null, extra: Partial<Place> = {}): Place {
  return {
    id,
    hospital_id: H,
    kind,
    name,
    code,
    building: 'Khu A',
    floor,
    description: null,
    searchable: !['junction', 'elevator', 'stairs'].includes(kind),
    ...extra,
  }
}

function path(
  id: string,
  from: string,
  to: string,
  instruction: string,
  icon: DirIcon,
  reverse: string | null,
  reverseIcon: DirIcon,
  distance: number,
  accessible = true,
): PathEdge {
  return {
    id,
    hospital_id: H,
    from_place_id: from,
    to_place_id: to,
    instruction,
    icon,
    photo_url: null,
    reverse_instruction: reverse,
    reverse_icon: reverseIcon,
    reverse_photo_url: null,
    distance_m: distance,
    accessible,
  }
}

function service(
  id: string,
  name: string,
  category: ServiceCategory,
  placeId: string,
  sort: number,
  preparation: string | null = null,
  extra: Partial<Service> = {},
): Service {
  return {
    id,
    hospital_id: H,
    name,
    category,
    place_id: placeId,
    preparation,
    sort_order: sort,
    his_codes: [],
    aliases: [],
    extra_place_ids: [],
    needs_fasting: false,
    avg_minutes: 10,
    result_minutes: 0,
    ...extra,
  }
}

export function buildDemoSeed(): DemoDb {
  const places: Place[] = [
    place('gate', 'entrance', 'Cổng chính', '1', null, { description: 'Cổng đường Nguyễn Trãi, có bảo vệ trực' }),
    place('lobby', 'junction', 'Sảnh chính', '1'),
    place('reception', 'counter', 'Quầy tiếp đón & đăng ký', '1', null, { description: 'Lấy số thứ tự, đăng ký khám, xuất trình thẻ BHYT/CCCD' }),
    place('hall-left', 'junction', 'Hành lang trái tầng 1', '1'),
    place('hall-right', 'junction', 'Hành lang phải tầng 1', '1'),
    place('r101', 'room', 'Phòng khám Nội 1', '1', '101'),
    place('r102', 'room', 'Phòng khám Nội 2', '1', '102'),
    place('r105', 'room', 'Phòng khám Tai Mũi Họng', '1', '105'),
    place('cashier', 'counter', 'Quầy thu ngân', '1', null, { description: 'Đóng tạm ứng, thanh toán viện phí' }),
    place('pharmacy', 'pharmacy', 'Nhà thuốc BHYT', '1'),
    place('wc1', 'wc', 'Nhà vệ sinh tầng 1', '1'),
    place('lift1', 'elevator', 'Thang máy tầng 1', '1'),
    place('stair1', 'stairs', 'Cầu thang bộ tầng 1', '1'),
    place('lift2', 'elevator', 'Thang máy tầng 2', '2'),
    place('stair2', 'stairs', 'Cầu thang bộ tầng 2', '2'),
    place('hall2', 'junction', 'Hành lang tầng 2', '2'),
    place('r201', 'room', 'Phòng lấy máu xét nghiệm', '2', '201'),
    place('r202', 'room', 'Phòng nhận mẫu nước tiểu', '2', '202'),
    place('r203', 'room', 'Phòng lấy máu số 2', '2', '203'),
    place('wc2', 'wc', 'Nhà vệ sinh tầng 2', '2'),
    place('lift3', 'elevator', 'Thang máy tầng 3', '3'),
    place('hall3', 'junction', 'Hành lang tầng 3', '3'),
    place('r301', 'room', 'Phòng siêu âm', '3', '301'),
    place('r302', 'room', 'Phòng chụp X-quang', '3', '302'),
  ]

  const paths: PathEdge[] = [
    path('p-gate-lobby', 'gate', 'lobby', 'Đi thẳng qua cổng chính vào sảnh, khoảng 30 bước.', 'enter', 'Đi thẳng ra cổng chính.', 'straight', 25),
    path('p-lobby-recep', 'lobby', 'reception', 'Quầy tiếp đón ngay bên phải sảnh, có biển "TIẾP ĐÓN" màu xanh.', 'right', 'Quay lưng lại quầy, đi ra giữa sảnh.', 'back', 8),
    path('p-lobby-left', 'lobby', 'hall-left', 'Từ giữa sảnh rẽ trái vào hành lang có biển "PHÒNG KHÁM".', 'left', 'Đi về phía cuối hành lang, ra sảnh chính.', 'straight', 12),
    path('p-left-101', 'hall-left', 'r101', 'Phòng 101 là cửa đầu tiên bên tay phải.', 'right', 'Ra khỏi phòng, rẽ trái.', 'left', 5),
    path('p-left-102', 'hall-left', 'r102', 'Đi thẳng 10 mét, phòng 102 bên tay phải, cạnh ghế chờ màu xanh.', 'right', 'Ra khỏi phòng, rẽ trái đi thẳng.', 'left', 12),
    path('p-left-105', 'hall-left', 'r105', 'Đi thẳng đến cuối hành lang, phòng 105 bên tay trái.', 'straight', 'Ra khỏi phòng, rẽ phải đi thẳng về sảnh.', 'right', 25),
    path('p-lobby-right', 'lobby', 'hall-right', 'Từ giữa sảnh rẽ phải, đi qua quầy tiếp đón.', 'right', 'Đi thẳng về sảnh chính.', 'straight', 12),
    path('p-right-cashier', 'hall-right', 'cashier', 'Quầy thu ngân bên tay trái, có màn hình gọi số.', 'left', 'Quay lại hành lang.', 'back', 5),
    path('p-right-pharm', 'hall-right', 'pharmacy', 'Đi thẳng thêm 15 mét, nhà thuốc BHYT ở cuối hành lang.', 'straight', 'Đi thẳng về phía sảnh.', 'straight', 15),
    path('p-right-wc', 'hall-right', 'wc1', 'Nhà vệ sinh bên tay phải, cạnh quầy thu ngân.', 'right', 'Ra khỏi nhà vệ sinh, rẽ trái.', 'left', 6),
    path('p-lobby-lift1', 'lobby', 'lift1', 'Thang máy ở chính giữa phía sau sảnh, đối diện cổng.', 'straight', 'Ra khỏi thang máy, đi thẳng ra sảnh.', 'straight', 15),
    path('p-lobby-stair1', 'lobby', 'stair1', 'Cầu thang bộ bên trái thang máy.', 'left', 'Xuống hết cầu thang, đi thẳng ra sảnh.', 'straight', 15),
    path('p-lift1-2', 'lift1', 'lift2', 'Vào thang máy, bấm số 2.', 'elevator', 'Vào thang máy, bấm số 1.', 'elevator', 20),
    path('p-lift2-3', 'lift2', 'lift3', 'Vào thang máy, bấm số 3.', 'elevator', 'Vào thang máy, bấm số 2.', 'elevator', 20),
    path('p-stair1-2', 'stair1', 'stair2', 'Đi bộ lên 1 tầng (khoảng 24 bậc).', 'up', 'Đi bộ xuống 1 tầng.', 'down', 15, false),
    path('p-lift2-hall', 'lift2', 'hall2', 'Ra khỏi thang máy, rẽ phải vào hành lang khu xét nghiệm.', 'right', 'Đi về cuối hành lang, thang máy bên tay trái.', 'left', 6),
    path('p-stair2-hall', 'stair2', 'hall2', 'Lên hết cầu thang, rẽ phải.', 'right', 'Cầu thang bộ bên tay trái thang máy.', 'left', 6),
    path('p-hall2-201', 'hall2', 'r201', 'Phòng lấy máu 201 bên tay trái, lấy số ở máy cạnh cửa.', 'left', 'Ra khỏi phòng, rẽ phải.', 'right', 6),
    path('p-hall2-202', 'hall2', 'r202', 'Đi thẳng, phòng 202 bên tay trái, cạnh nhà vệ sinh.', 'straight', 'Ra khỏi phòng, rẽ phải đi thẳng.', 'right', 12),
    path('p-hall2-203', 'hall2', 'r203', 'Đi thẳng 8 mét, phòng 203 bên tay phải, đối diện phòng 201.', 'right', 'Ra khỏi phòng, rẽ trái.', 'left', 10),
    path('p-hall2-wc', 'hall2', 'wc2', 'Đi thẳng đến cuối hành lang, nhà vệ sinh bên phải.', 'straight', 'Đi thẳng về phía thang máy.', 'straight', 14),
    path('p-lift3-hall', 'lift3', 'hall3', 'Ra khỏi thang máy, rẽ trái vào khu chẩn đoán hình ảnh.', 'left', 'Đi về cuối hành lang, thang máy bên tay phải.', 'right', 6),
    path('p-hall3-301', 'hall3', 'r301', 'Phòng siêu âm 301 bên tay phải.', 'right', 'Ra khỏi phòng, rẽ trái.', 'left', 6),
    path('p-hall3-302', 'hall3', 'r302', 'Đi thẳng, phòng X-quang 302 cuối hành lang. Có biển cảnh báo bức xạ màu vàng.', 'straight', 'Ra khỏi phòng, đi thẳng về thang máy.', 'straight', 15),
  ]

  // his_codes: mã dịch vụ trong HIS của bệnh viện mẫu (mỗi bệnh viện thật khai báo mã của mình)
  const services: Service[] = [
    service('s-reception', 'Đăng ký khám', 'reception', 'reception', 1, 'Mang theo CCCD và thẻ BHYT (hoặc ứng dụng VNeID).', {
      his_codes: ['TD-001'], avg_minutes: 3,
    }),
    service('s-cashier', 'Thanh toán / tạm ứng', 'payment', 'cashier', 2, 'Có thể thanh toán bằng tiền mặt, thẻ hoặc chuyển khoản QR.', {
      his_codes: ['TN-001'], aliases: ['Thu ngân', 'Đóng tiền'], avg_minutes: 3,
    }),
    service('s-noi', 'Khám Nội tổng quát', 'exam', 'r101', 3, null, {
      his_codes: ['KB-NOI'], aliases: ['Khám nội', 'Khám bệnh nội khoa'], extra_place_ids: ['r102'], avg_minutes: 8,
    }),
    service('s-noi-kq', 'Đọc kết quả với bác sĩ Nội', 'exam', 'r101', 4, 'Chờ đủ kết quả xét nghiệm và siêu âm rồi quay lại phòng khám.', {
      his_codes: ['KB-NOI-KQ'], extra_place_ids: ['r102'], avg_minutes: 5,
    }),
    service('s-tmh', 'Khám Tai Mũi Họng', 'exam', 'r105', 5, null, { his_codes: ['KB-TMH'], aliases: ['Khám TMH'], avg_minutes: 8 }),
    service('s-mau', 'Lấy máu xét nghiệm', 'lab', 'r201', 6, 'Nếu xét nghiệm đường huyết, mỡ máu: nhịn ăn ít nhất 8 tiếng (được uống nước lọc).', {
      his_codes: ['XN-MAU', 'XN-001', 'XN-002', 'XN-003'],
      aliases: ['Tổng phân tích tế bào máu ngoại vi', 'Định lượng Glucose', 'Định lượng Cholesterol toàn phần', 'Định lượng HbA1c', 'Xét nghiệm máu'],
      extra_place_ids: ['r203'], needs_fasting: true, avg_minutes: 4, result_minutes: 60,
    }),
    service('s-nuoctieu', 'Xét nghiệm nước tiểu', 'lab', 'r202', 7, 'Nhận lọ ở phòng 202, lấy nước tiểu giữa dòng ở nhà vệ sinh tầng 2, nộp lại phòng 202.', {
      his_codes: ['XN-NT'], aliases: ['Tổng phân tích nước tiểu'], avg_minutes: 5, result_minutes: 45,
    }),
    service('s-sieuam', 'Siêu âm ổ bụng', 'imaging', 'r301', 8, 'Uống 4–5 cốc nước và nhịn tiểu khoảng 1 tiếng trước khi siêu âm.', {
      his_codes: ['CDHA-SA'], aliases: ['Siêu âm ổ bụng tổng quát', 'Siêu âm bụng'], avg_minutes: 12, result_minutes: 10,
    }),
    service('s-xquang', 'Chụp X-quang ngực', 'imaging', 'r302', 9, 'Tháo dây chuyền, đồ kim loại. Phụ nữ có thai báo ngay cho kỹ thuật viên.', {
      his_codes: ['CDHA-XQ'], aliases: ['Chụp X-quang ngực thẳng', 'Chụp Xquang ngực'], avg_minutes: 5, result_minutes: 30,
    }),
    service('s-thuoc', 'Nhận thuốc BHYT', 'pharmacy', 'pharmacy', 10, 'Mang theo đơn thuốc và thẻ BHYT.', { his_codes: ['THUOC'], avg_minutes: 5 }),
  ]

  // Quy tắc thứ tự do bác sĩ duyệt
  const rules: OrderingRule[] = [
    {
      id: 'rule-sa-nt',
      hospital_id: H,
      before_service_id: 's-sieuam',
      after_service_id: 's-nuoctieu',
      reason: 'siêu âm bụng cần nhịn tiểu, nộp nước tiểu xong sẽ phải chờ lại',
    },
  ]

  const templates: JourneyTemplate[] = [
    {
      id: 't-noi',
      hospital_id: H,
      name: 'Khám Nội tổng quát (có xét nghiệm)',
      description: 'Luồng phổ biến nhất: khám, xét nghiệm máu + nước tiểu, siêu âm, đọc kết quả, lấy thuốc',
      service_ids: ['s-reception', 's-cashier', 's-noi', 's-mau', 's-nuoctieu', 's-sieuam', 's-noi-kq', 's-thuoc'],
    },
    {
      id: 't-tmh',
      hospital_id: H,
      name: 'Khám Tai Mũi Họng',
      description: null,
      service_ids: ['s-reception', 's-cashier', 's-tmh', 's-thuoc'],
    },
    {
      id: 't-xquang',
      hospital_id: H,
      name: 'Khám Nội + chụp X-quang',
      description: null,
      service_ids: ['s-reception', 's-cashier', 's-noi', 's-xquang', 's-noi-kq', 's-thuoc'],
    },
  ]

  const now = new Date()
  const demoVisit: Visit = {
    id: 'v-demo',
    hospital_id: H,
    token: DEMO_VISIT_TOKEN,
    ticket_no: 'A015',
    patient_name: 'Nguyễn Thị Lan',
    patient_code: 'BN2612050015',
    patient_phone: '0912345678',
    patient_birth_year: 1958,
    consent: true,
    status: 'active',
    created_at: now.toISOString(),
    completed_at: null,
    expires_at: new Date(now.getTime() + 365 * 86400000).toISOString(),
    steps: templates[0].service_ids.map((sid, i) => ({
      id: `vs-demo-${i + 1}`,
      position: i + 1,
      service_id: sid,
      note: null,
      status: i < 3 ? 'done' : i === 3 ? 'current' : 'pending',
      place_id: i < 3 ? services.find((x) => x.id === sid)!.place_id : i === 3 ? 'r203' : null,
    })),
  }

  // Vài bệnh nhân ẩn danh khác đang chờ, để demo tính năng tránh phòng đông
  const crowd: [string, string, number][] = [
    ['s-mau', 'r201', 6],
    ['s-mau', 'r203', 1],
    ['s-sieuam', 'r301', 4],
    ['s-nuoctieu', 'r202', 1],
    ['s-noi', 'r101', 5],
    ['s-noi', 'r102', 2],
  ]
  const crowdVisits: Visit[] = crowd.flatMap(([sid, placeId, n]) =>
    Array.from({ length: n }, (_, k) => ({
      id: `v-crowd-${placeId}-${k}`,
      hospital_id: H,
      token: `crowd-${placeId}-${k}`,
      ticket_no: `C${placeId.replace(/\D/g, '')}${k}`,
      patient_name: null,
      patient_code: null,
      patient_phone: null,
      patient_birth_year: null,
      consent: false,
      status: 'active' as const,
      created_at: new Date(now.getTime() - (k + 1) * 600000).toISOString(),
      completed_at: null,
      expires_at: new Date(now.getTime() + 365 * 86400000).toISOString(),
      steps: [{ id: `vs-crowd-${placeId}-${k}`, position: 1, service_id: sid, note: null, status: 'current' as const, place_id: placeId }],
    })),
  )

  return {
    hospitals: [
      {
        id: H,
        slug: 'demo',
        name: 'Bệnh viện Đa khoa Findoc (Demo)',
        address: '123 Nguyễn Trãi, Quận 1, TP.HCM',
        hotline: '1900 0000',
        his_config: {
          vendor: 'HIS mẫu',
          ticket_regex: String.raw`S[ốo] phi[ếe]u[:\s]*([A-Z0-9-]+)`,
        },
      },
    ],
    places,
    paths,
    services,
    templates,
    rules,
    visits: [demoVisit, ...crowdVisits],
    members: [],
  }
}
