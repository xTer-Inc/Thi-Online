# Hướng dẫn cài đặt & triển khai **Thi Online** lên GitHub Pages

## 1. Cấu trúc đường dẫn con (Sub-routes) trên GitHub Pages
Sau khi triển khai lên `https://<ten-github>.github.io/<ten-repo>/`, mỗi chức năng sẽ có một đường dẫn riêng:
- **Trang chủ:** `https://<ten-github>.github.io/<ten-repo>/`
- **Đăng nhập / Đăng ký (Google + OTP) / Quên mật khẩu:** `https://<ten-github>.github.io/<ten-repo>/login/`
- **Trang quản trị Admin:** `https://<ten-github>.github.io/<ten-repo>/admin/`
- **Trang Giáo viên:** `https://<ten-github>.github.io/<ten-repo>/teacher/`
- **Trang Học sinh & Sinh viên:** `https://<ten-github>.github.io/<ten-repo>/student/`
- **Phòng thi trực tuyến (hỗ trợ giao diện SEB):** `https://<ten-github>.github.io/<ten-repo>/exam/?key=MA_KEY`

---

## 2. Cấu hình Firebase (Bắt buộc)

### Bước 2.1: Bật Đăng nhập Email/Mật khẩu & Google
1. Vào [Firebase Console](https://console.firebase.google.com/) → chọn project **`thi-online-22415`**.
2. Vào **Build** → **Authentication** → tab **Sign-in method**:
   - Bật **Email/Password** → **Save**.
   - Bật **Google** (chọn email hỗ trợ của bạn) → **Save**.
3. Vào tab **Settings** → **Authorized domains** → nhấn **Add domain** → thêm tên miền GitHub Pages của bạn (ví dụ: `<ten-github>.github.io`).

### Bước 2.2: Tạo Firestore Database & Dán Rules mới nhất
1. Vào **Build** → **Firestore Database** → **Create database** (chế độ Production).
2. Mở tab **Rules**, dán toàn bộ nội dung từ file `firestore.rules` (đã cập nhật thêm `courses`, `announcements`, `chats`) → nhấn **Publish**.

### Bước 2.3: Tạo tài khoản Admin đầu tiên
1. Vào **Authentication** → **Users** → **Add user** để tạo email/mật khẩu cho Admin và copy **User UID**.
2. Vào **Firestore Database** → tạo collection `users` → tạo document có ID = **User UID**, thêm các field:
   - `uid` (string): dán User UID
   - `email` (string): email Admin
   - `fullName` (string): `Quản trị viên`
   - `role` (string): `admin`

---

## 3. Cấu hình gửi mã OTP qua Email (Cho đăng ký truyền thống)
Đăng ký nhanh bằng **Google** không cần OTP. Riêng đăng ký truyền thống bằng Email có nút **Gửi mã OTP** sử dụng **EmailJS** (miễn phí 200 email/tháng):
1. Đăng ký tài khoản miễn phí tại [https://www.emailjs.com/](https://www.emailjs.com/).
2. Tạo **Email Service** (kết nối Gmail của bạn) để lấy `SERVICE_ID`.
3. Tạo **Email Template** với nội dung có biến `{{otp_code}}` và người nhận `{{to_email}}` để lấy `TEMPLATE_ID`.
4. Vào **Account** lấy `PUBLIC_KEY`.
5. Mở file `assets/js/otp-service.js` và điền 3 giá trị `PUBLIC_KEY`, `SERVICE_ID`, `TEMPLATE_ID` vào đầu file.

---

## 4. Đưa lên GitHub Pages
1. Đẩy toàn bộ nội dung trong thư mục `thi-online` lên repository GitHub (nhánh `main`, `index.html` ở thư mục gốc).
2. Vào **Settings** → **Pages** → chọn **Deploy from a branch** → nhánh `main`, thư mục `/ (root)` → **Save**.
3. Đợi 1–2 phút và truy cập link GitHub Pages của bạn.
