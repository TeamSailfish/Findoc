# Findoc – Chỉ dẫn khám bệnh trong bệnh viện

Trải nghiệm tại: https://findoc-one.vercel.app/

Findoc giúp người bệnh không bị lạc trong bệnh viện. Mỗi người có một **lộ trình khám cá nhân** trên điện thoại, chỉ cần quét mã QR, không phải cài app. Lộ trình cho biết phải làm gì tiếp theo và đường đi tới đó, từng chặng một.

## Tính năng MVP

**Bệnh nhân (không cần đăng nhập)**
- `/v/<mã>`: quét QR trên phiếu khám để xem checklist các bước, bước đang làm, lưu ý trước khi làm (nhịn ăn, nhịn tiểu…) và chỉ đường tới phòng.
- Chỉ đường từng chặng: mũi tên to, ảnh chụp thực tế, nút **Nghe đọc** (giọng tiếng Việt của máy) và tuỳ chọn **xe lăn** để tránh cầu thang. Đường đi ưu tiên thang máy.
- Bệnh nhân tự bấm **"Tôi đã xong bước này"**. Trang tự cập nhật khi nhân viên ghi nhận.
- `/h/<bệnh-viện>?tai=<điểm>`: QR dán ở sảnh, thang máy, ngã rẽ. Quét vào để tìm phòng và dịch vụ (gõ không dấu cũng tìm được).

**Bệnh viện (`/app`)**
- Tạo lượt khám trong khoảng 10 giây từ **luồng khám mẫu**, sửa thêm hoặc bớt bước, rồi **in phiếu QR**.
- Ghi nhận từng bước: xong, bỏ qua, chuyển bước, hoặc thêm bước khi bác sĩ chỉ định thêm.
- Quản lý **điểm & phòng**, **đường đi** (chỉ dẫn chiều đi và chiều về, kèm ảnh), **dịch vụ**, **luồng khám mẫu**.
- **In mã QR** để dán tại các điểm.
- **Xuất CSV** (mở được bằng Excel) danh sách lượt khám có thông tin bệnh nhân. Chỉ quản trị viên mới xuất được.
- Phân quyền **Quản trị / Nhân viên**. Hệ thống **đa bệnh viện**: mỗi bệnh viện chỉ thấy dữ liệu của mình (Row Level Security).

**Dữ liệu cá nhân**: chỉ lưu họ tên, mã BN, số điện thoại khi bệnh nhân **đồng ý**. Ràng buộc này được kiểm tra ở cả giao diện lẫn database. Trang bệnh nhân chỉ hiện tên gọi (ví dụ "Lan"), không hiện mã BN hay số điện thoại. Mã QR hết hạn sau 24 giờ.

## Chạy thử ngay (chế độ Demo)

```bash
npm install
npm run dev
```

Không cấu hình Supabase thì app tự chạy **chế độ Demo**: có sẵn một bệnh viện mẫu 3 tầng, dữ liệu lưu trong trình duyệt, đăng nhập bằng email bất kỳ. Chế độ này dùng được để đi chào bán cho bệnh viện.

## Chạy với Supabase (thật)

1. Tạo project tại [supabase.com](https://supabase.com).
2. Chạy 2 file migration trong `supabase/migrations/` theo thứ tự, bằng **SQL Editor** hoặc `supabase db push`.
3. Copy `.env.example` thành `.env.local` rồi điền:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
4. `npm run dev`, tạo tài khoản, tạo bệnh viện, rồi nhập điểm → đường đi → dịch vụ → luồng khám.

Nhập dữ liệu một bệnh viện mới theo thứ tự: **Điểm** (bắt đầu từ lối vào) → **Đường đi** (nối các điểm cạnh nhau, chụp ảnh tại chỗ) → **Dịch vụ** (gắn phòng, ghi lưu ý) → **Luồng khám mẫu** → **In mã QR**.

## Triển khai

Đây là web tĩnh (PWA). Có thể deploy lên Vercel hoặc Netlify (đã có sẵn `vercel.json` và `public/_redirects`). Nhớ khai báo 2 biến môi trường `VITE_SUPABASE_*`.

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy local |
| `npm run build` | Build production vào `dist/` |
| `npm test` | Unit test (tìm đường, logic lượt khám, CSV) |
| `npm run typecheck` | Kiểm tra TypeScript |

Test database: `supabase/tests/test.sql` kiểm tra RLS, cách ly giữa các bệnh viện, ràng buộc đồng ý và các RPC. Chạy trên Postgres sau khi nạp `stub.sql` (giả lập `auth`/`storage`) và các migration.

## Cấu trúc

```
src/
  data/        api.ts (interface), demoApi.ts, supabaseApi.ts, demoSeed.ts
  lib/         route.ts (tìm đường Dijkstra), visitLogic.ts, csv.ts, types.ts
  components/  RouteView (chỉ đường), ServiceListEditor, common
  pages/public bệnh nhân: VisitPage, HospitalHome, Directions
  pages/staff  nhân viên/quản trị
supabase/migrations  schema + RLS + RPC
```

## Hướng tiếp theo

- Kết nối HIS/LIS của bệnh viện để tự lấy chỉ định, bỏ bước nhập tay.
- Gọi số thứ tự theo thời gian thực, báo khi sắp đến lượt.
- Đóng gói thành Zalo Mini App, nhắn lịch tái khám.
- Thống kê thời gian chờ ở từng phòng cho ban giám đốc.
- Đa ngôn ngữ (Anh, Hàn, Trung) cho bệnh viện quốc tế.
