# Findoc – Chỉ dẫn khám bệnh trong bệnh viện

Findoc giúp người bệnh không bị lạc trong bệnh viện. Mỗi người có một **lộ trình khám cá nhân** trên điện thoại, chỉ cần quét mã QR, không phải cài app. Lộ trình cho biết phải làm gì tiếp theo và đường đi tới đó, từng chặng một.

Checklist khám bằng QR thì nhiều bệnh viện lớn đã có. Findoc đi thêm một bước:
- **Tự sắp thứ tự khám** cho từng người: xét nghiệm cần nhịn ăn làm trước, siêu âm bụng trước xét nghiệm nước tiểu, xét nghiệm chờ kết quả lâu làm sớm.
- **Tránh phòng đông**: một dịch vụ có nhiều phòng cùng làm thì đưa người bệnh sang phòng vắng nhất, tính lại sau mỗi bước.
- **Gắn vào HIS sẵn có** thay vì làm lại: đọc chỉ định từ file XML chuẩn Bộ Y tế, API, mã QR, mã vạch hoặc ảnh chụp phiếu. Lễ tân không phải nhập tay.

## Giao diện

Phong cách theo concept Sailfish (Figma), bản tinh giản: nền xanh nhạt, thẻ trắng bo mềm, một màu chủ đạo. Xanh lá / đỏ / vàng chỉ dùng để báo trạng thái (đã xong, phòng đông, lưu ý).

> **Demo trực tuyến:** _(dán link Vercel vào đây)_ · Người bệnh: `/v/demo` · Tìm phòng: `/h/demo?tai=lobby` · Bệnh viện: `/app` (đăng nhập bằng email bất kỳ)

### Người bệnh (điện thoại, không cần cài app)

| Việc cần làm bây giờ | Xong bước → tự tính bước kế | Chỉ đường từng chặng | Quét QR tại chỗ để tìm phòng |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/nguoi-benh-viec-can-lam.png" width="200" alt="Màn hình việc cần làm bây giờ"> | <img src="docs/screenshots/nguoi-benh-buoc-tiep-theo.png" width="200" alt="Bước tiếp theo kèm lý do"> | <img src="docs/screenshots/chi-duong.png" width="200" alt="Chỉ đường từng chặng"> | <img src="docs/screenshots/tim-phong.png" width="200" alt="Tìm phòng"> |
| Phòng nào, chờ bao lâu, lưu ý, vì sao làm bước này | Theo quy tắc của bệnh viện và độ đông từng phòng | Mũi tên to, giọng đọc, chế độ xe lăn | Gõ không dấu vẫn tìm được |

### Bệnh viện

**Trang chủ và đăng nhập**

<img src="docs/screenshots/trang-chu.png" width="49%" alt="Trang chủ"> <img src="docs/screenshots/dang-nhap.png" width="49%" alt="Đăng nhập">

**Lượt khám trong ngày và độ đông các phòng**: thanh điều hướng dọc bên trái, xuất Excel.

<img src="docs/screenshots/quan-tri-luot-kham.png" width="100%" alt="Danh sách lượt khám">

**Đọc phiếu chỉ định** (XML chuẩn Bộ Y tế, mã QR / mã vạch, ảnh chụp, dán chữ) rồi **xem thứ tự khám Findoc đề xuất** kèm lý do.

<img src="docs/screenshots/doc-phieu-chi-dinh.png" width="100%" alt="Đọc phiếu chỉ định">

<img src="docs/screenshots/tao-luot-kham-thu-tu-toi-uu.png" width="100%" alt="Tạo lượt khám với thứ tự tối ưu">

**Kết nối HIS**: cấu hình cách đọc phiếu riêng cho từng bệnh viện, thử ngay với phiếu mẫu, và tạo khoá API cho đơn vị HIS.

<img src="docs/screenshots/ket-noi-his.png" width="100%" alt="Cài đặt kết nối HIS">

**Trên điện thoại**: thanh điều hướng chuyển thành thanh ngang ở trên cùng.

<img src="docs/screenshots/quan-tri-dien-thoai.png" width="220" alt="Trang quản trị trên điện thoại">

## Tính năng MVP

**Bệnh nhân (không cần đăng nhập)**
- `/v/<mã>`: quét QR trên phiếu khám. Màn hình chỉ có **một việc cần làm bây giờ**: phòng nào, chờ khoảng bao lâu, lưu ý (nhịn ăn, nhịn tiểu…), vì sao làm bước này, và hướng đi đầu tiên. Chỉ đường đầy đủ và cả lộ trình được thu gọn, ai cần thì mở.
- Chỉ đường từng chặng: mũi tên to, ảnh chụp thực tế, nút **Nghe đọc** (giọng tiếng Việt của máy) và tuỳ chọn **xe lăn** để tránh cầu thang. Đường đi ưu tiên thang máy.
- Bệnh nhân tự bấm **"Tôi đã xong bước này"**. Trang tự cập nhật khi nhân viên ghi nhận.
- `/h/<bệnh-viện>?tai=<điểm>`: QR dán ở sảnh, thang máy, ngã rẽ. Quét vào để tìm phòng và dịch vụ (gõ không dấu cũng tìm được).

**Tối ưu thứ tự khám** (`src/lib/optimize.ts`)
- Chỉ đảo thứ tự các bước **xét nghiệm / chẩn đoán hình ảnh nằm liền nhau**. Bước khám, đóng tiền, đọc kết quả, lấy thuốc **giữ nguyên** vị trí.
- **Quy tắc trước-sau** do bệnh viện khai báo (bác sĩ duyệt) là bắt buộc. Sau đó mới đến ưu tiên: cần nhịn ăn → ít phải chờ + ít phải đi bộ → chờ kết quả lâu.
- **Tải phòng** = số người đang ở bước "đang làm" tại mỗi phòng. Findoc tự đếm, không cần HIS.
- Mỗi khi người bệnh xong một bước, bước kế tiếp và phòng được **tính lại** theo độ đông lúc đó. Người bệnh thấy **lý do** ("Làm trước vì cần còn nhịn ăn", "Phòng 203 vắng hơn").

**Tương thích HIS** (`src/lib/his.ts`, Cài đặt → Kết nối HIS)

Mỗi bệnh viện dùng một HIS khác nhau, mã dịch vụ khác nhau. Findoc đưa mọi nguồn về cùng một dạng rồi so khớp qua **bảng ánh xạ của từng bệnh viện** (tab Dịch vụ: ô "Mã dịch vụ trong HIS" và "Tên gọi khác"):

| Nguồn | Cách dùng | Cấu hình |
|---|---|---|
| **File XML chuẩn 130/QĐ-BYT** (và sửa đổi) | Tải file lên khi tạo lượt khám. Đọc MA_BN, HO_TEN (bảng 1), MA_DICH_VU, TEN_DICH_VU (bảng 3), cả file gói có nội dung base64 | Không cần: mọi HIS khám BHYT đều xuất được |
| **API** | HIS gọi `his_create_visit` với khoá API của bệnh viện, nhận lại link lộ trình để in QR lên phiếu | Tạo khoá trong Cài đặt; hướng dẫn cho đơn vị HIS có sẵn trong app |
| **Mã QR / mã vạch trên phiếu** | Quét bằng camera | Ký tự phân cách, mẫu số phiếu (regex) |
| **Ảnh chụp phiếu** | Đọc chữ (OCR tiếng Việt) ngay trên máy | Như trên |
| **Dán chữ / JSON** | Dán vào ô | Như trên |

Dòng nào chưa nhận ra thì nhân viên chọn tay. Quản trị viên bấm **"Ghi nhớ"** để lần sau tự nhận. Tên in sai chính tả (do OCR) vẫn khớp được nhờ so khớp gần đúng, và app báo % để người dùng kiểm tra lại.

**Bệnh viện (`/app`)**
- Tạo lượt khám từ **luồng khám mẫu** hoặc **đọc phiếu chỉ định / dữ liệu HIS**. Xem thứ tự Findoc đề xuất kèm lý do, rồi **in phiếu QR**.
- Ghi nhận từng bước: xong, bỏ qua, chuyển bước, hoặc thêm bước khi bác sĩ chỉ định thêm.
- Quản lý **điểm & phòng**, **đường đi** (chỉ dẫn chiều đi và chiều về, kèm ảnh), **dịch vụ** (nhiều phòng, nhịn ăn, thời gian làm và chờ kết quả, mã HIS), **quy tắc thứ tự**, **luồng khám mẫu**.
- Xem **độ đông các phòng** lúc này.
- **In mã QR** để dán tại các điểm.
- **Xuất CSV** (mở được bằng Excel) danh sách lượt khám có thông tin bệnh nhân. Chỉ quản trị viên mới xuất được.
- Phân quyền **Quản trị / Nhân viên**. Hệ thống **đa bệnh viện**: mỗi bệnh viện chỉ thấy dữ liệu của mình (Row Level Security).

**Dữ liệu cá nhân**: thông tin đọc được từ phiếu chỉ được điền sẵn, không tự lưu. Chỉ lưu họ tên, mã BN, số điện thoại khi bệnh nhân **đồng ý**. Ràng buộc này được kiểm tra ở cả giao diện lẫn database. Trang bệnh nhân chỉ hiện tên gọi (ví dụ "Lan"), không hiện mã BN hay số điện thoại. Mã QR hết hạn sau 24 giờ.

## Chạy thử ngay (chế độ Demo)

```bash
npm install
npm run dev
```

Không cấu hình Supabase thì app tự chạy **chế độ Demo**: có sẵn một bệnh viện mẫu 3 tầng, dữ liệu lưu trong trình duyệt, đăng nhập bằng email bất kỳ. Chế độ này dùng được để đi chào bán cho bệnh viện.

## Chạy với Supabase (thật)

1. Tạo project tại [supabase.com](https://supabase.com).
2. Chạy **các** file migration trong `supabase/migrations/` theo thứ tự tên file, bằng **SQL Editor** hoặc `supabase db push`.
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
| `npm test` | Unit test (tìm đường, tối ưu thứ tự, đọc phiếu/XML/OCR, logic lượt khám, CSV) |
| `npm run typecheck` | Kiểm tra TypeScript |

Test database: `supabase/tests/test.sql` và `test_v2.sql` kiểm tra RLS, cách ly giữa các bệnh viện, ràng buộc đồng ý, chọn phòng, tải phòng, API cho HIS và thứ tự theo quy tắc. Chạy trên Postgres sau khi nạp `stub.sql` (giả lập `auth`/`storage`) và các migration.

## Cấu trúc

```
src/
  data/        api.ts (interface), demoApi.ts, supabaseApi.ts, demoSeed.ts
  lib/         route.ts (tìm đường), optimize.ts (sắp thứ tự, chọn phòng), his.ts (đọc phiếu, XML, so khớp),
               visitLogic.ts, csv.ts, types.ts
  components/  RouteView (chỉ đường), OrderIntake (đọc phiếu), HisSettings, SplitIntro, ServiceListEditor, common
  index.css    toàn bộ giao diện (biến màu, thẻ, nút, thanh điều hướng)
  pages/public bệnh nhân: VisitPage, HospitalHome, Directions
  pages/staff  nhân viên/quản trị
supabase/migrations  schema + RLS + RPC
docs/screenshots     ảnh giao diện dùng trong README
```

## Hướng tiếp theo

- Lấy số người chờ thật từ hệ thống gọi số của bệnh viện (hiện Findoc tự đếm người đang dùng Findoc).
- Tra chỉ định theo số phiếu qua API của từng HIS (khi mã QR trên phiếu chỉ chứa số phiếu).
- Gọi số thứ tự theo thời gian thực, báo khi sắp đến lượt.
- Đóng gói thành Zalo Mini App, nhắn lịch tái khám.
- Thống kê thời gian chờ ở từng phòng cho ban giám đốc.
- Đa ngôn ngữ (Anh, Hàn, Trung) cho bệnh viện quốc tế.
