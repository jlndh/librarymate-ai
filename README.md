# LibraryMate AI — Trợ Lý Thư Viện Đại Học Thông Minh

Ứng dụng Web Fullstack hỗ trợ sinh viên **tìm kiếm học liệu ngữ nghĩa**, **định vị sơ đồ kệ sách 2D theo tầng**, **phân tích file đề cương môn học (PDF/TXT)** và **đăng ký giữ sách bằng Mã QR** thông qua giao diện trực quan hoặc hội thoại trực tiếp với **LibraryMate AI**.

---

## Tính năng nổi bật

1. **Tra cứu học liệu đa tầng & Kiểm tra tồn kho thực tế:**
   - Tìm kiếm theo tên sách, tác giả, ISBN, mã học phần (`IT3010`, `IT4060`, `MI1111`...) hoặc mô tả tiếng Việt không dấu/có dấu.
   - Phân biệt rõ **Bản cho mượn về nhà (Circulating)** và **Bản đọc tại chỗ (Reference Only)**, kèm ngày dự kiến trả gần nhất.
2. **Sơ đồ Kệ sách 2D Tương tác (3 Tầng):**
   - Hiển thị mặt bằng kiến trúc Tầng 1, Tầng 2, Tầng 3 với đường đi dẫn hướng động từ Quầy Lưu hành/Sảnh thang máy đến đúng kệ sách cần tìm.
3. **Trợ lý LibraryMate AI (Function Calling + RAG):**
   - Tìm sách, tóm tắt chương mục, giải đáp nội quy thư viện và **tạo phiếu giữ sách QR 24h trực tiếp ngay trong khung chat**.
   - Hoạt động ngay lập tức với **Local Smart Agent** tích hợp sẵn (không bắt buộc cấu hình API Key) và hỗ trợ nâng cấp lên **Google Gemini (`gemini-2.5-flash`)** qua `.env.local` hoặc nút Cài đặt AI trên giao diện.
4. **Phân tích Đề cương Môn học (Syllabus-to-Books):**
   - Tải lên tệp `.pdf`, `.txt`, `.md` (hoặc chọn đề cương mẫu có sẵn) để AI trích xuất từng tuần học và đối chiếu ngay sách nào đang còn sẵn trên kệ, sách nào nên đăng ký hàng đợi hoặc dùng tài liệu tương đương.
5. **Phiếu Giữ Sách QR 24h, Gia hạn Online & Hàng đợi Waitlist:**
   - Khóa bản sao vật lý trong 24h kèm mã QR điện tử; gia hạn online +7 ngày; tự động thông báo ưu tiên cho sinh viên trong Waitlist ngay khi có người trả sách.
6. **Cổng Quản trị Thủ thư & AI Demand Insights:**
   - Quầy quét/nhập mã QR xuất sách 1 chạm, nhận trả sách, nhập đầu sách mới gắn kệ 2D và bảng thống kê từ khóa sinh viên hỏi nhiều nhưng kho đang thiếu.

---

## Hướng dẫn Chạy Dự án

```bash
# 1. Cài đặt thư viện (nếu chưa cài)
npm install

# 2. Chạy môi trường phát triển
npm run dev
```

Mở trình duyệt tại địa chỉ: `http://localhost:3000`

*(Tùy chọn)* Để dùng mô hình đám mây Google Gemini, tạo file `.env.local` với `GEMINI_API_KEY=your_api_key` hoặc nhấn biểu tượng **Chìa khóa** ở góc phải khung **LibraryMate AI Copilot**.
