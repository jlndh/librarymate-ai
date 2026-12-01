# LibraryMate AI — Hệ thống Thư viện Mở Đa Thể Loại tích hợp Trợ lý AI Chatbot

**LibraryMate AI** là ứng dụng Web Full-stack xây dựng bằng **Next.js 15 (App Router, TypeScript)**, **Node.js v24 SQLite (`node:sqlite`)** và **Google Gemini API (`@google/genai`)**, kết hợp trọn bộ kiến trúc AI Production gồm: **LLM Model**, **Workflow Agent (Function Calling)**, **Hybrid RAG (BM25)**, **Guardrails 2 chiều**, **Observability (`ai_traces`)** và **Evals tự động**.

- **Website trực tuyến (AWS EC2 + Caddy HTTPS):** https://librarymate.click
- **Cổng Bạn đọc:** https://librarymate.click/login
- **Cổng Quản trị viên (Thủ thư):** https://librarymate.click/admin/login

---

## Đối chiếu 7/7 yêu cầu hệ thống AI MVP

| Tiêu chí | Triển khai thực tế trong LibraryMate AI | Tệp mã nguồn chính |
| :--- | :--- | :--- |
| **1. MVP chạy được** | Ứng dụng Full-stack tách biệt cổng Bạn đọc & Quản trị viên, đóng gói Docker chạy trực tuyến HTTPS trên AWS EC2. | `src/app/`, `Dockerfile`, `docker-compose.yml` |
| **2. Model LLM** | Tích hợp **Google Gemini** (`gemini-3.5-flash-lite`) kèm chuỗi dự phòng 4 model + `Local Smart Agent`. | `src/lib/ai-engine.ts` |
| **3. Workflow Agent** | Vòng lặp Agentic Function Calling tối đa 4 bước với **06 công cụ** kết nối trực tiếp CSDL SQLite (tự tìm sách → kiểm tra tồn kho → đặt giữ QR 24h / Waitlist). | `src/lib/ai-engine.ts` (`toolDeclarations`, `runWithGemini`) |
| **4. Lớp RAG** | Bộ truy xuất **Hybrid BM25** trên kho tri thức nội quy thư viện (`RAG-01`..`RAG-06`) kết hợp hồ sơ tóm tắt sách động, tự nạp Top-3 đoạn tri thức có mã trích dẫn vào Prompt. | `src/lib/rag.ts` |
| **5. Observability** | Bảng SQLite `ai_traces` ghi nhận tự động `latency_ms`, `prompt_tokens`, `output_tokens`, `model_used`, `rag_sources`, `tools_called`, `guardrail_status` và hiển thị trực tiếp trên **AI Observability Monitor** tại `/admin`. | `src/lib/db.ts`, `src/components/LibrarianAdminView.tsx` |
| **6. Guardrails** | Kiểm soát an toàn 2 chiều: **Input Guardrail** (chặn Prompt Injection tiếng Việt/Anh, chặn lộ API Key/mật khẩu, chặn SQL Injection, giới hạn 1.000 ký tự) & **Output Guardrail** (tự động che mờ chuỗi bí mật). | `src/lib/guardrails.ts` |
| **7. Evals tự động** | Bộ kiểm thử tự động 10 kịch bản (Tool Calling, RAG Policy, Context Grounding, Guardrails) xuất báo cáo định lượng JSON (**Guardrail Block Rate: 100%**, **Avg LLM Latency: ~2.2s**). | `scripts/run-ai-evals.mjs`, `data/ai-evals-report.json` |

---

## Tính năng chính

### 1. Cổng Bạn đọc (`/`, `/login`, `/books/[id]`, `/ai`, `/my-books`)
- **Trang chủ Kệ sách Đa thể loại (`/`):** 48+ đầu sách thuộc **8 thể loại**, kệ **Đang thịnh hành** sắp xếp theo số lượt mượn thực tế, phân trang **Xem thêm**, lọc *Chỉ sách còn mượn*, và nút **Giữ sách** 1 chạm.
- **Tìm kiếm thông minh có gợi ý:** Hỗ trợ cả tiếng Việt có dấu & không dấu (`Đ/đ`, NFC/NFD); bấm vào ô tìm kiếm hiển thị sẵn từ khóa phổ biến & top sách mượn nhiều, gõ tới đâu gợi ý trực tiếp tới đó.
- **Chi tiết sách & Đặt giữ QR 24h (`/books/[id]`):** Xem tóm tắt tiếng Việt, lượt mượn, bảng tình trạng từng bản sao vật lý (mã vạch, tầng/kệ, mượn về / đọc tại chỗ), đặt giữ 24 giờ sinh mã QR, đăng ký hàng chờ (**Waitlist**), lưu tủ sách và chuyển nhanh sang hỏi AI.
- **Trợ lý LibraryMate AI (`/ai`):**
  - Gọi **06 Function Calling Tools**: `get_top_borrowed_books`, `search_library_books`, `reserve_book_for_reader`, `join_book_waitlist`, `get_reader_library_status`, `get_library_policies`.
  - Tiêm ngữ cảnh sách đang xem (`contextBook`) cho nút **Tóm tắt nhanh** không bị nhầm lịch sử chat cũ.
  - Lưu lịch sử hội thoại theo từng tài khoản độc giả + nút **Hội thoại mới**.
- **Tủ sách & Báo cáo Đọc sách Cá nhân (`/my-books`):** 4 thẻ KPI, chỉnh mục tiêu đọc sách năm, biểu đồ hoạt động 6 tháng, phân bố thể loại yêu thích, **xuất báo cáo `.CSV`**, quản lý phiếu giữ QR, gia hạn mượn online (+7 ngày, tối đa 2 lần).

### 2. Cổng Quản trị viên tách biệt (`/admin/login`, `/admin`)
- **Quản lý Kho sách (CRUD):** Thêm, sửa (kèm xem trước ảnh bìa & nút **AI dịch tóm tắt tiếng Việt**), xóa đầu sách, điều chỉnh tổng số bản sao, tìm kiếm có/không dấu và phân trang 15 dòng/trang.
- **Nhập sách từ Kho Sách Thế Giới:** Tìm trực tiếp từ **Open Library** và **Google Books**, nhập 1 chạm tự động tải ảnh bìa lưu cục bộ (phục vụ qua `/api/covers/[filename]`) và tự động dịch mô tả sang tiếng Việt bằng Gemini AI.
- **Quầy QR Lưu thông, AI Demand Insights & Observability:**
  - Xác nhận giao sách bằng mã phiếu/QR, ghi nhận trả sách (tự động thông báo người đầu tiên trong Waitlist).
  - **AI Demand Insights:** Đối chiếu tồn kho thực tế — gợi ý **Tìm trên Kho Thế Giới** cho sách chưa có, hoặc chỉnh nhanh số lượng (**SL + Lưu SL**) cho sách đang mượn hết.
  - **AI Observability Monitor:** Theo dõi tổng lượt gọi AI, độ trễ trung bình, tổng token và số lượt chặn Guardrail.

### 3. Bảo mật & Tối ưu hệ thống
- Băm mật khẩu bằng `crypto.scryptSync` (kèm salt ngẫu nhiên 16 byte).
- Tách biệt **02 HttpOnly Cookie ký HMAC-SHA256 độc lập** (`librarymate_reader_session` & `librarymate_admin_session`) giúp mở song song trang Bạn đọc và `/admin` không xung đột quyền; bảo vệ toàn bộ API quản trị bằng `requireAdmin`.
- Tối ưu SQLite với **7 chỉ mục `INDEX`**, gom lô `hydrateBooks()` (loại bỏ lỗi truy vấn N+1) và tự động quét giải phóng phiếu giữ quá hạn 24 giờ.

---

## Tài khoản đăng nhập mẫu

| Vai trò | Họ và tên | Email | Mã thẻ | Mật khẩu | Cổng đăng nhập |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Bạn đọc** | Nguyễn Minh Khôi | `khoi@library.vn` | `DG-202601` | `123456` | `/login` |
| **Bạn đọc** | Trần Khánh Vy | `vy@library.vn` | `DG-202688` | `123456` | `/login` |
| **Quản trị viên** | Lê Thu Hà | `admin@library.vn` | `LIB-ADMIN` | `admin123` | `/admin/login` |

*(Bạn đọc cũng có thể tự đăng ký tài khoản mới trực tiếp tại `/login`.)*

---

## Cấu trúc thư mục chính

```text
├── Dockerfile & docker-compose.yml   # Đóng gói production Node 24 + volume bền vững
├── scripts/
│   └── run-ai-evals.mjs              # Bộ Evals tự động 10 kịch bản (Tool, RAG, Guardrails)
├── data/
│   └── ai-evals-report.json          # Kết quả chạy Evals định lượng
├── public/covers/                    # Kho ảnh bìa sách lưu cục bộ
└── src/
    ├── app/                          # App Router pages & 12 nhóm RESTful API
    ├── components/                   # AppShell, AuthView, AiAssistantWorkspace,
    │                                 # LibrarianAdminView, StudentDashboardView...
    └── lib/
        ├── ai-engine.ts              # Google Gemini Function Calling Agent + Fallback
        ├── rag.ts                    # Hybrid BM25 RAG Retriever (Policy + Book Summaries)
        ├── guardrails.ts             # Input & Output Guardrails (Prompt Injection, Secret, SQLi)
        ├── db.ts                     # SQLite (10 bảng + 8 chỉ mục + ai_traces Observability)
        ├── auth.ts                   # scrypt + Dual HttpOnly Cookie (HMAC-SHA256)
        └── cover-cache.ts            # Tải & lưu ảnh bìa cục bộ cho Kho Thế Giới
```

---

## Hướng dẫn cài đặt & chạy cục bộ

### Yêu cầu môi trường
- **Node.js v22.5+ / v24+** (khuyến nghị Node 24 để dùng `node:sqlite` tích hợp sẵn).

### 1. Cài đặt và cấu hình biến môi trường
```bash
npm install
cp .env.example .env.local
```
Mở `.env.local` và điền khóa API Google Gemini:
```env
GEMINI_API_KEY=your_gemini_api_key_here
SESSION_SECRET=chuoi_bi_mat_ngau_nhien_dai_hon_32_ky_tu
```

### 2. Khởi chạy môi trường phát triển
```bash
npm run dev
```
Truy cập `http://localhost:3000` (Bạn đọc) hoặc `http://localhost:3000/admin/login` (Quản trị viên).

### 3. Chạy bộ đánh giá tự động (AI Evals)
Khi máy chủ đang chạy ở `http://localhost:3000`, mở terminal khác và chạy:
```bash
node scripts/run-ai-evals.mjs
```
Báo cáo chi tiết sẽ được xuất ra màn hình và lưu tại `data/ai-evals-report.json`.





### 4. Triển khai Production bằng Docker (AWS EC2)
```bash
docker compose up -d --build
```
Container chạy Next.js standalone trên cổng `8080`, gắn volume bền vững cho `./data` và `./public/covers`, sẵn sàng kết nối **Caddy Reverse Proxy** để cấp HTTPS tự động.
