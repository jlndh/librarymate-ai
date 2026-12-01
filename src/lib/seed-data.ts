import realCatalog from "./real-books-catalog.json";

export const SEED_USERS = [
  {
    id: "u-sv-01",
    student_code: "DG-202601",
    full_name: "Nguyễn Minh Khôi",
    email: "khoi.nguyen@reader.vn",
    major: "Thẻ Độc giả Thân thiết (Hạng Vàng)",
    role: "STUDENT",
    avatar_color: "from-sky-700 to-sky-900",
  },
  {
    id: "u-sv-02",
    student_code: "DG-202688",
    full_name: "Trần Thảo Vy",
    email: "vy.tran@reader.vn",
    major: "Thẻ Bạn đọc CLB Sách & Văn học",
    role: "STUDENT",
    avatar_color: "from-emerald-700 to-teal-800",
  },
  {
    id: "u-lib-01",
    student_code: "LIB-ADMIN",
    full_name: "Lê Thu Hà",
    email: "ha.le@librarymate.vn",
    major: "Thủ thư Quản lý Kho Mở",
    role: "LIBRARIAN",
    avatar_color: "from-amber-600 to-orange-700",
  },
];

// 3-Floor Universal Public & Academic Library Map
export const SEED_SHELVES = [
  // Tầng 1: Văn học, Trinh thám, Viễn tưởng & Thiếu nhi
  {
    id: "F1-A1",
    floor: 1,
    zone_name: "Khu A - Văn học Kinh điển & Tiểu thuyết",
    shelf_code: "Kệ A1",
    campus: "Chi nhánh Trung tâm",
    x: 90,
    y: 75,
    width: 160,
    height: 56,
    category_hint: "Văn học & Tiểu thuyết",
  },
  {
    id: "F1-A2",
    floor: 1,
    zone_name: "Khu A - Trinh thám, Bí ẩn & Kinh dị",
    shelf_code: "Kệ A2",
    campus: "Chi nhánh Trung tâm",
    x: 90,
    y: 175,
    width: 160,
    height: 56,
    category_hint: "Trinh thám & Kinh dị",
  },
  {
    id: "F1-A3",
    floor: 1,
    zone_name: "Khu A - Khoa học Viễn tưởng & Giả tưởng",
    shelf_code: "Kệ A3",
    campus: "Chi nhánh Trung tâm",
    x: 310,
    y: 75,
    width: 160,
    height: 56,
    category_hint: "Viễn tưởng & Giả tưởng",
  },
  {
    id: "F1-A4",
    floor: 1,
    zone_name: "Khu A - Góc Sách Thiếu nhi & Tuổi trẻ",
    shelf_code: "Kệ A4",
    campus: "Chi nhánh Trung tâm",
    x: 310,
    y: 175,
    width: 160,
    height: 56,
    category_hint: "Thiếu nhi & Tuổi trẻ",
  },

  // Tầng 2: Tâm lý, Kỹ năng sống, Kinh doanh & Lịch sử - Tiểu sử
  {
    id: "F2-B1",
    floor: 2,
    zone_name: "Khu B - Tâm lý học, Kỹ năng sống & Chữa lành",
    shelf_code: "Kệ B1",
    campus: "Chi nhánh Trung tâm",
    x: 100,
    y: 85,
    width: 165,
    height: 56,
    category_hint: "Tâm lý & Kỹ năng sống",
  },
  {
    id: "F2-B2",
    floor: 2,
    zone_name: "Khu B - Kinh doanh, Đầu tư & Tài chính cá nhân",
    shelf_code: "Kệ B2",
    campus: "Chi nhánh Trung tâm",
    x: 100,
    y: 190,
    width: 165,
    height: 56,
    category_hint: "Kinh doanh & Tài chính",
  },
  {
    id: "F2-B3",
    floor: 2,
    zone_name: "Khu B - Lịch sử Nhân loại & Tiểu sử Danh nhân",
    shelf_code: "Kệ B3",
    campus: "Chi nhánh Phía Đông",
    x: 325,
    y: 135,
    width: 165,
    height: 56,
    category_hint: "Lịch sử & Tiểu sử",
  },

  // Tầng 3: Khoa học Vũ trụ, Công nghệ & Trí tuệ Nhân tạo
  {
    id: "F3-C1",
    floor: 3,
    zone_name: "Khu C - Khoa học Vũ trụ & Khám phá Tự nhiên",
    shelf_code: "Kệ C1",
    campus: "Chi nhánh Trung tâm",
    x: 95,
    y: 85,
    width: 160,
    height: 56,
    category_hint: "Vũ trụ & Khoa học",
  },
  {
    id: "F3-C2",
    floor: 3,
    zone_name: "Khu C - Kỹ thuật Phần mềm & Kiến trúc Hệ thống",
    shelf_code: "Kệ C2",
    campus: "Chi nhánh Trung tâm",
    x: 95,
    y: 190,
    width: 160,
    height: 56,
    category_hint: "Phần mềm & Hệ thống",
  },
  {
    id: "F3-C3",
    floor: 3,
    zone_name: "Khu C - Trí tuệ Nhân tạo, Dữ liệu & Thuật toán",
    shelf_code: "Kệ C3",
    campus: "Chi nhánh Phía Đông",
    x: 320,
    y: 135,
    width: 165,
    height: 56,
    category_hint: "AI & Khoa học Máy tính",
  },
];

export const SEED_BOOKS = realCatalog.map((item, idx) => ({
  id: item.id,
  isbn: item.isbn,
  title: item.title,
  author: item.author,
  publisher: item.publisher,
  publish_year: item.publish_year,
  language: item.language,
  pages: item.pages,
  category: item.category,
  course_codes: item.course_codes,
  cover_url: item.cover_url,
  cover_gradient: "from-slate-700 to-slate-900",
  cover_emoji: "📖",
  rating: item.rating,
  difficulty: idx % 3 === 0 ? "Đại chúng" : idx % 3 === 1 ? "Chuyên sâu" : "Mọi lứa tuổi",
  summary: item.summary,
  table_of_contents: [
    "Phần I: Bối cảnh & Khởi đầu hành trình",
    "Phần II: Những bước ngoặt & Xung đột trung tâm",
    "Phần III: Chiêm nghiệm, Giải mã & Kết mở",
    "Phụ lục: Ghi chú tác giả & Bối cảnh xuất bản",
  ],
  keywords: item.keywords,
  shelf_id: item.shelf_id,
}));

// Generate realistic physical copies across shelves & branches
// Make bk-15 (Dune) and bk-26 (Atomic Habits) temporarily out of circulating stock to showcase Waitlist & Onsite Read!
export const SEED_COPIES = SEED_BOOKS.flatMap((book, idx) => {
  const shelfObj = SEED_SHELVES.find((s) => s.id === book.shelf_id) || SEED_SHELVES[0];
  const secondaryCampus =
    shelfObj.campus === "Chi nhánh Trung tâm"
      ? "Chi nhánh Phía Đông"
      : "Chi nhánh Trung tâm";

  if (book.id === "bk-15") {
    return [
      {
        id: `cp-${book.id}-1`,
        book_id: book.id,
        barcode: `LM-${1000 + idx * 2}`,
        campus: shelfObj.campus,
        shelf_id: shelfObj.id,
        copy_type: "CIRCULATING",
        condition: "Mới 98%",
        status: "BORROWED",
        due_date: "2026-12-03T17:00:00.000Z",
      },
      {
        id: `cp-${book.id}-2`,
        book_id: book.id,
        barcode: `LM-${1001 + idx * 2}`,
        campus: shelfObj.campus,
        shelf_id: shelfObj.id,
        copy_type: "REFERENCE_ONLY",
        condition: "Mới 100%",
        status: "AVAILABLE",
        due_date: null,
      },
    ];
  }

  if (book.id === "bk-26") {
    return [
      {
        id: `cp-${book.id}-1`,
        book_id: book.id,
        barcode: `LM-${1000 + idx * 2}`,
        campus: shelfObj.campus,
        shelf_id: shelfObj.id,
        copy_type: "CIRCULATING",
        condition: "Tốt",
        status: "BORROWED",
        due_date: "2026-12-04T17:00:00.000Z",
      },
    ];
  }

  return [
    {
      id: `cp-${book.id}-1`,
      book_id: book.id,
      barcode: `LM-${1000 + idx * 2}`,
      campus: shelfObj.campus,
      shelf_id: shelfObj.id,
      copy_type: "CIRCULATING",
      condition: "Mới 98%",
      status: "AVAILABLE",
      due_date: null,
    },
    {
      id: `cp-${book.id}-2`,
      book_id: book.id,
      barcode: `LM-${1001 + idx * 2}`,
      campus: idx % 2 === 0 ? shelfObj.campus : secondaryCampus,
      shelf_id: shelfObj.id,
      copy_type: idx % 5 === 0 ? "REFERENCE_ONLY" : "CIRCULATING",
      condition: "Tốt",
      status: book.id === "bk-01" ? "RESERVED" : "AVAILABLE",
      due_date: null,
    },
  ];
});

export const LIBRARY_POLICIES = [
  {
    topic: "Giờ mở cửa Thư viện",
    content:
      "Thư viện mở cửa tất cả các ngày trong tuần từ 08:00 đến 21:00. Không gian đọc sách mở cửa tự do cho mọi độc giả.",
  },
  {
    topic: "Quy định đăng ký giữ sách trước bằng Mã QR",
    content:
      "Mọi độc giả có thẻ thư viện được đăng ký giữ trước tối đa 3 cuốn sách cùng lúc qua website hoặc Trợ lý LibraryMate AI. Sách được khóa giữ riêng trong 24 giờ kèm Mã QR nhận sách nhanh tại Quầy Lưu hành hoặc Kiosk tự động.",
  },
  {
    topic: "Hạn mức mượn về nhà & Gia hạn trực tuyến",
    content:
      "Mỗi thẻ độc giả được mượn tối đa 5 cuốn sách thuộc mọi thể loại (Văn học, Thiếu nhi, Kinh doanh, Tâm lý, Khoa học...) trong 14 ngày, gia hạn online tối đa 2 lần (+7 ngày/lần) nếu chưa có người đặt chờ (Waitlist).",
  },
  {
    topic: "Nguồn dữ liệu mở & Đề xuất nhập sách mới",
    content:
      "Thư viện kết nối trực tiếp với cơ sở dữ liệu Open Library và Google Books. Nếu cuốn sách bạn tìm chưa có tại kệ địa phương, bạn hoặc Thủ thư có thể tra cứu Kho sách Thế giới để đề xuất/nhập bổ sung ngay.",
  },
];

export const SAMPLE_SYLLABI = [
  {
    id: "list-life-biz",
    title: "Danh sách đọc 2026: Phát triển Bản thân, Tâm lý & Tự do Tài chính",
    code: "READ-2026",
    content: `KẾ HOẠCH ĐỌC SÁCH CÁ NHÂN NĂM 2026:
- Chủ đề 1: Xây dựng thói quen tốt mỗi ngày và rèn luyện sự tập trung sâu (Atomic Habits, Deep Work).
- Chủ đề 2: Thấu hiểu tâm lý hành vi con người, tư duy nhanh và chậm (Thinking Fast and Slow).
- Chủ đề 3: Chữa lành tâm hồn, tìm kiếm ý nghĩa cuộc sống và bình an nội tâm (Hiểu Về Trái Tim, Đi Tìm Lẽ Sống).
- Chủ đề 4: Quản lý tài chính cá nhân, tâm lý học về tiền và đầu tư giá trị bền vững (Psychology of Money, Intelligent Investor).
- Chủ đề 5: Khám phá lịch sử tiến hóa của nhân loại (Sapiens - Yuval Noah Harari).`,
  },
  {
    id: "list-fiction-scifi",
    title: "CLB Yêu Sách: Tuyển tập Tiểu thuyết, Trinh thám & Viễn tưởng Kinh điển",
    code: "CLUB-FIC",
    content: `DANH MỤC ĐỌC CÂU LẠC BỘ VĂN HỌC & GIẢ TƯỞNG:
- Tháng 1: Hành trình theo đuổi ước mơ và triết lý sống qua tiểu thuyết Nhà Giả Kim & Hoàng Tử Bé.
- Tháng 2: Trinh thám cổ điển và suy luận phá án cùng Sherlock Holmes & Án mạng trên chuyến tàu tốc hành Phương Đông (Agatha Christie).
- Tháng 3: Kiệt tác Khoa học Viễn tưởng không gian với Xứ Cát (Dune) và Tam Thể (Cixin Liu).
- Tháng 4: Văn học Việt Nam giàu cảm xúc tuổi học trò & thiếu nhi (Mắt Biếc - Nguyễn Nhật Ánh, Dế Mèn Phiêu Lưu Ký).`,
  },
  {
    id: "list-tech-science",
    title: "Lộ trình Khám phá Vũ trụ, Khoa học Máy tính & Trí tuệ Nhân tạo",
    code: "SCI-TECH",
    content: `LỘ TRÌNH ĐỌC KHOA HỌC & CÔNG NGHỆ:
- Phần 1: Khám phá nguồn gốc vũ trụ, lỗ đen và lịch sử thời gian (Cosmos - Carl Sagan, A Brief History of Time - Stephen Hawking).
- Phần 2: Tư duy giải thuật minh họa trực quan và nghệ thuật viết mã nguồn sạch (Grokking Algorithms, Clean Code).
- Phần 3: Thiết kế hệ thống dữ liệu lớn và thực hành Học máy, Trí tuệ nhân tạo (Designing Data-Intensive Applications, Hands-On Machine Learning).`,
  },
];

export const SEED_SEARCH_LOGS = [
  { query: "Dune Xứ Cát Frank Herbert", source: "AI_CHAT", matched_count: 1, zero_stock_hit: 1 },
  { query: "Atomic Habits Thay Đổi Tí Hon", source: "SEARCH", matched_count: 1, zero_stock_hit: 1 },
  { query: "Biên Niên Sử Narnia C.S. Lewis", source: "AI_CHAT", matched_count: 0, zero_stock_hit: 1 },
  { query: "Suối Nguồn The Fountainhead Ayn Rand", source: "SEARCH", matched_count: 0, zero_stock_hit: 1 },
  { query: "Cây Cam Ngọt Của Tôi José Mauro", source: "AI_CHAT", matched_count: 0, zero_stock_hit: 1 },
  { query: "Nhà Giả Kim Paulo Coelho", source: "SEARCH", matched_count: 1, zero_stock_hit: 0 },
  { query: "Sherlock Holmes truyện trinh thám", source: "AI_CHAT", matched_count: 1, zero_stock_hit: 0 },
];
