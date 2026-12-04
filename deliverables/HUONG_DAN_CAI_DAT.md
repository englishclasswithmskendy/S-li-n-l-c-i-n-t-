# Hướng dẫn cài đặt Sổ liên lạc điện tử (Dành cho giáo viên không rành kỹ thuật)

Tài liệu này hướng dẫn từng bước để cô tự triển khai ứng dụng **Ms Phụng · Sổ liên lạc** trên Google Sheets miễn phí, an toàn, dùng được trên cả điện thoại và máy tính.

---

## Phần 1: Chuẩn bị Google Sheets và dán mã nguồn

### Bước 1: Tạo bảng tính Google Sheets
1. Truy cập [sheets.google.com](https://sheets.google.com) và đăng nhập tài khoản Google của cô.
2. Bấm dấu **+** để tạo một bảng tính mới.
3. Đặt tên bảng tính ở góc trên bên trái, ví dụ: `Sổ liên lạc lớp 5I3`.
4. **Quan trọng**: Giữ chế độ chia sẻ của Google Sheets ở mức **Riêng tư (Chỉ mình tôi)**. Không chia sẻ link Google Sheets cho phụ huynh.

### Bước 2: Mở trình soạn thảo Apps Script
1. Trên thanh menu của Google Sheets, chọn **Tiện ích mở rộng (Extensions)** → **Apps Script**.
2. Một tab mới mở ra với file mặc định tên `Mã.gs` (hoặc `Code.gs`).

### Bước 3: Dán file `Code.gs`
1. Xóa sạch dòng `function myFunction() {}` đang có sẵn trong `Code.gs`.
2. Mở file `deliverables/apps-script/Code.gs`, sao chép toàn bộ nội dung và dán vào.
3. Nếu muốn đổi tên hiển thị của ứng dụng, sửa ngay dòng `APP_TITLE: 'Ms Phụng · Sổ liên lạc'` ở đầu file.
4. Bấm biểu tượng **Lưu (Ctrl + S)**.

### Bước 4: Tạo và dán file `Index.html`
1. Ở cột bên trái mục **Tệp (Files)**, bấm dấu **+** → chọn **HTML**.
2. Gõ đúng tên là `Index` (chữ `I` viết hoa, không cần gõ `.html`) rồi nhấn Enter.
3. Xóa hết nội dung mẫu trong `Index.html`, dán toàn bộ nội dung từ file `deliverables/apps-script/Index.html`.
4. Bấm **Lưu (Ctrl + S)**.

---

## Phần 2: Khởi tạo bảng và cấp quyền lần đầu

### Bước 5: Tải lại Google Sheets và chạy menu khởi tạo
1. Quay lại tab Google Sheets của cô và bấm **Tải lại trang (F5)**.
2. Đợi khoảng 3–5 giây, trên thanh menu sẽ xuất hiện mục mới: **📚 Sổ liên lạc**.
3. Chọn **📚 Sổ liên lạc** → **1. Khởi tạo các bảng dữ liệu (Sheets)**.
4. Lần đầu chạy, Google sẽ hỏi cấp quyền:
   - Bấm **OK / Tiếp tục** → chọn tài khoản Google của cô.
   - Nếu thấy màn hình *"Google chưa xác minh ứng dụng này"*, bấm chữ nhỏ **Nâng cao (Advanced)** → bấm **Đi tới ... (không an toàn)** → bấm **Cho phép (Allow)**.
   - *Lưu ý*: Đây là thông báo mặc định của Google cho mọi script tự viết của cá nhân; mã chỉ chạy trong tài khoản Google của chính cô.
5. Chạy lại **📚 Sổ liên lạc** → **1. Khởi tạo các bảng dữ liệu (Sheets)**. Hệ thống sẽ tạo đủ 7 sheet (`DanhSach`, `Students`, `Teachers`, `Grades`, `Comments`, `Tasks`, `Photos`).

### Bước 6: Tạo tài khoản học sinh từ file Excel mẫu `DanhSach_5I3.xlsx`
1. Mở file mẫu `DanhSach_5I3.xlsx` (gồm 4 cột: `ClassId`, `StudentId`, `FullName`, `Password`).
2. Dán các dòng học sinh vào sheet **`DanhSach`** trong Google Sheets:
   - Cột `StudentId` phải trùng với phần trước ký tự `@` trong email học sinh trên file điểm của trường (ví dụ: `minhanh.5i3`).
   - Cột `Password`: có thể để trống (hệ thống tự tạo 6 chữ số ngẫu nhiên an toàn) hoặc gõ sẵn 4–8 chữ số không dễ đoán.
3. Chọn menu **📚 Sổ liên lạc** → **2. Tạo tài khoản học sinh từ sheet DanhSach**.
4. Một cửa sổ hiện danh sách Password **MỘT LẦN DUY NHẤT** để cô sao chép gửi riêng cho từng phụ huynh. Đồng thời, cột `Password` gốc trên sheet `DanhSach` sẽ **tự động bị xóa sạch** sau khi mã hóa.

### Bước 7: Tạo tài khoản giáo viên
1. Chọn menu **📚 Sổ liên lạc** → **3. Tạo tài khoản giáo viên**.
2. Nhập lần lượt: Mã lớp (`5I3`), Tên đăng nhập (`msphung`), Tên hiển thị (`Cô Phụng`).
3. Ghi lại **mật khẩu tạm** (chỉ hiện 1 lần). Khi đăng nhập lần đầu trên web, hệ thống sẽ bắt cô đổi sang mật khẩu riêng.

---

## Phần 3: Triển khai thành Ứng dụng Web (Web App)

### Bước 8: Xuất bản Web App
1. Quay lại tab **Apps Script**, bấm nút xanh **Triển khai (Deploy)** ở góc trên bên phải → **Tùy chọn triển khai mới (New deployment)**.
2. Bấm biểu tượng bánh răng chọn loại **Ứng dụng web (Web app)**.
3. Thiết lập chính xác 2 mục sau:
   - **Thực thi dưới dạng (Execute as)**: `Tôi (Me)`
   - **Người có quyền truy cập (Who has access)**: `Bất kỳ ai (Anyone)`
4. Bấm **Triển khai (Deploy)** → sao chép đường dẫn **URL ứng dụng web** (có dạng `https://script.google.com/macros/s/.../exec`).

> **Mẹo cập nhật sau này**: Nếu cô sửa mã nguồn, nhớ chọn **Triển khai → Quản lý các bản triển khai → biểu tượng bút chì → Phiên bản mới → Triển khai** để giữ nguyên đường link cũ không phải gửi lại phụ huynh.

---

## Phần 4: Cài lên màn hình chính điện thoại / laptop (PWA Wrapper)

### Vì sao cần thư mục `pwa-wrapper`?
- **Giới hạn của Google Apps Script**: Apps Script không thể tự phục vụ file `manifest.json` và Service Worker (`sw.js`) ở thư mục gốc với đúng header bảo mật, nên trình duyệt không tự hiện nút *"Cài đặt ứng dụng (Install App)"* trực tiếp từ link `script.google.com`.
- **Giải pháp**: Đưa 6 file trong thư mục `deliverables/pwa-wrapper/` (`index.html`, `manifest.json`, `sw.js`, `icon.svg`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, `apple-touch-icon.png`) lên một host tĩnh miễn phí như **GitHub Pages**, **Cloudflare Pages** hoặc **Netlify**.

### Bước 9: Gắn link Apps Script vào `pwa-wrapper/index.html`
1. Mở file `deliverables/pwa-wrapper/index.html`.
2. Tìm dòng `https://script.google.com/macros/s/THAY_MA_TRIEN_KHAI_CUA_CO_VAO_DAY/exec` và thay bằng URL Web App cô vừa sao chép ở Bước 8.
3. Tải thư mục `pwa-wrapper` lên Cloudflare Pages / Netlify (kéo thả thư mục) hoặc GitHub Pages để nhận một đường link ngắn đẹp (ví dụ `https://msphung-5i3.pages.dev`).

### Bước 10: Hướng dẫn phụ huynh thêm vào màn hình chính
- **Trên iPhone (Safari)**: Mở link → bấm nút **Chia sẻ (ô vuông có mũi tên lên)** → chọn **Thêm vào MH chính (Add to Home Screen)** → bấm **Thêm**.
- **Trên Android (Chrome)**: Mở link → bấm nút **Cài đặt** ngay trên thanh đầu trang (hoặc menu `⋮` → **Cài đặt ứng dụng**).
- **Trên máy tính (Chrome / Edge)**: Bấm biểu tượng cài đặt ứng dụng ở cuối thanh địa chỉ.

---

## Phần 5: Bảo mật và Giới hạn hệ thống

### Các lớp bảo mật đã áp dụng
1. **Phân quyền tuyệt đối ở máy chủ (`Code.gs`)**: Mọi yêu cầu xem điểm, nhận xét, ảnh của phụ huynh đều lấy `ClassId` và `StudentId` từ phiên đăng nhập trên `CacheService`, bỏ qua mọi tham số giả mạo từ trình duyệt. Phụ huynh bé A không bao giờ xem được dữ liệu bé B và không thể gọi các hàm của giáo viên.
2. **Mật khẩu băm có muối (Salted SHA-256)**: Mỗi tài khoản có muối (salt) ngẫu nhiên riêng, băm lặp nhiều vòng và so sánh theo thời gian cố định. Hệ thống không bao giờ lưu hoặc hiển thị lại Password bản gốc.
3. **Chống dò mật khẩu**: Nhập sai 5 lần liên tiếp sẽ tự khóa riêng tài khoản đó trong 15 phút. Giáo viên bấm **Đặt lại Password** là mở khóa ngay.
4. **Ảnh riêng tư qua máy chủ**: Ảnh nén cạnh dài 1280px, lưu trong thư mục Google Drive riêng tư (`SoLienLac_AnhRiengTu`) không bật chia sẻ công khai. Máy chủ chỉ giải mã trả ảnh khi bé được gắn thẻ trong ảnh đó.
5. **Chặn gọi hàm quản trị từ web**: Các hàm tạo bảng, tạo tài khoản, đặt lại mật khẩu giáo viên đều kiểm tra `SpreadsheetApp.getUi()` nên chỉ chạy được từ menu trong Google Sheets.
6. **Chống XSS**: Toàn bộ dữ liệu hiển thị đều được escape HTML trước khi đưa ra DOM.

### Giới hạn kỹ thuật cần lưu ý
1. **PWA trên Google Apps Script**: Như đã nêu ở Phần 4, Google Apps Script không tự phục vụ `manifest.json` và `sw.js`, do đó cần lớp bọc `pwa-wrapper` trên host tĩnh để hỗ trợ cài đặt như ứng dụng gốc.
2. **Hạn mức Google Apps Script miễn phí**: Phù hợp tốt cho quy mô lớp học (25–50 học sinh, vài trăm lượt truy cập/ngày). Thời gian chạy mỗi yêu cầu tối đa 6 phút; phiên đăng nhập `CacheService` tối đa 6 giờ (sau 6 giờ phụ huynh đăng nhập lại).
3. **Dung lượng ảnh**: Mỗi lần gửi nên chọn tối đa 5–8 ảnh (đã nén tự động xuống cạnh dài 1280px ở trình duyệt) để tốc độ tải nhanh và tránh chạm giới hạn kích thước gọi `google.script.run`.
4. **Chế độ ngoại tuyến (Offline)**: Vì dữ liệu học sinh bảo mật trên Google Sheets, Service Worker chỉ lưu khung giao diện vỏ ứng dụng, không lưu cache dữ liệu điểm/ảnh riêng tư xuống thiết bị công cộng; khi mở lại cần có mạng để xác thực phiên.
