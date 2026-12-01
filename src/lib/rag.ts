import { normalizeText, searchBooks } from "./db";

export interface RagChunk {
  id: string;
  source: string;
  title: string;
  content: string;
  score: number;
}

interface KnowledgeDoc {
  id: string;
  source: string;
  title: string;
  content: string;
}

const STATIC_KNOWLEDGE_DOCS: KnowledgeDoc[] = [
  {
    id: "RAG-01",
    source: "Nội quy Thư viện Mở (Điều 1)",
    title: "Giờ mở cửa và thời gian phục vụ",
    content:
      "Thư viện Mở LibraryMate phục vụ bạn đọc từ Thứ 2 đến Thứ 7, khung giờ 07:30 đến 21:00. Chủ nhật mở cửa từ 08:30 đến 17:30. Nghỉ các ngày lễ theo quy định nhà nước.",
  },
  {
    id: "RAG-02",
    source: "Nội quy Thư viện Mở (Điều 2)",
    title: "Quy định đặt giữ sách trực tuyến và mã QR 24 giờ",
    content:
      "Mỗi bạn đọc được đặt giữ tối đa 03 cuốn sách đang có hiệu lực cùng lúc. Phiếu giữ sách (mã RSV) có thời hạn 24 giờ kể từ lúc đặt. Bạn đọc xuất trình mã QR tại quầy để nhận sách. Quá 24 giờ không đến nhận, hệ thống tự động hủy phiếu giữ (EXPIRED), hoàn bản sách về kệ và thông báo người kế tiếp trong hàng chờ.",
  },
  {
    id: "RAG-03",
    source: "Nội quy Thư viện Mở (Điều 3)",
    title: "Thời hạn mượn sách, gia hạn trực tuyến và phí quá hạn",
    content:
      "Mỗi bạn đọc được mượn tối đa 05 cuốn về nhà cùng lúc với thời hạn tiêu chuẩn 14 ngày. Bạn đọc có thể gia hạn online tối đa 02 lần trong mục Tủ sách cá nhân, mỗi lần cộng thêm 07 ngày với điều kiện không có độc giả khác đang chờ (Waitlist). Phí quá hạn là 2.000đ/ngày/cuốn đối với sách trả trễ.",
  },
  {
    id: "RAG-04",
    source: "Nội quy Thư viện Mở (Điều 4)",
    title: "Hàng chờ tự động (Waitlist) và sách chỉ đọc tại chỗ",
    content:
      "Khi một đầu sách đã hết sạch bản cho mượn về nhà (circulating_available = 0), bạn đọc có thể bấm Đặt chờ (Waitlist). Hệ thống xếp hàng ưu tiên theo thứ tự đăng ký trước (FIFO) và tự động thông báo ngay khi có bản trả về hoặc phiếu giữ quá hạn bị hủy. Sách gắn nhãn Chỉ đọc tại chỗ (REFERENCE_ONLY) chỉ phục vụ đọc tại phòng đọc, không mang về.",
  },
  {
    id: "RAG-05",
    source: "Hướng dẫn sử dụng LibraryMate AI",
    title: "Các tính năng hỗ trợ của Trợ lý AI và Báo cáo cá nhân",
    content:
      "Trợ lý LibraryMate AI hỗ trợ tìm sách theo 8 thể loại (Văn học, Trinh thám, Viễn tưởng, Thiếu nhi, Tâm lý, Kinh doanh, Lịch sử, Khoa học), thống kê top sách mượn nhiều nhất, tóm tắt cuốn sách đang xem và đặt giữ sách QR 24h ngay trong khung chat. Trong mục Tủ sách cá nhân (/my-books), độc giả có thể đặt mục tiêu đọc sách năm, xem biểu đồ 6 tháng và xuất báo cáo định dạng CSV.",
  },
  {
    id: "RAG-06",
    source: "Chính sách bảo mật & Tài khoản",
    title: "Cổng đăng nhập tách biệt và bảo vệ thông tin độc giả",
    content:
      "Bạn đọc đăng nhập hoặc đăng ký thẻ mới miễn phí tại /login bằng Email hoặc Mã thẻ độc giả (DG-...). Mật khẩu được băm an toàn bằng thuật toán scrypt và phiên đăng nhập lưu bằng HttpOnly Cookie ký HMAC-SHA256. Cổng Quản trị viên (/admin/login) tách biệt hoàn toàn với người dùng.",
  },
];

function tokenize(text: string): string[] {
  return normalizeText(text)
    .split(" ")
    .filter((t) => t.length >= 2);
}

/**
 * Lightweight Hybrid RAG Retriever (BM25-inspired TF-IDF over chunked Library Knowledge Base + Book Summaries).
 */
export function retrieveRagChunks(query: string, topK = 3): RagChunk[] {
  const qTokens = tokenize(query);
  if (qTokens.length === 0) return [];
  const qSet = new Set(qTokens);

  // Combine static policy/FAQ docs + top matched book summary chunks dynamically
  const dynamicBookDocs: KnowledgeDoc[] = searchBooks({
    query,
    logSource: "NONE",
  })
    .slice(0, 4)
    .map((b) => ({
      id: `BOOK-${b.id}`,
      source: `Hồ sơ sách: ${b.title}`,
      title: `${b.title} — ${b.author}`,
      content: `${b.title} (${b.author}, ${b.category}, năm ${b.publish_year}, ${b.borrow_count} lượt mượn, còn ${b.circulating_available} bản mượn về, kệ ${b.primary_shelf_label || "đang cập nhật"}): ${b.summary}`,
    }));

  const corpus = [...STATIC_KNOWLEDGE_DOCS, ...dynamicBookDocs];
  const docCount = corpus.length;

  // Document frequency for IDF
  const df = new Map<string, number>();
  const tokenizedCorpus = corpus.map((doc) => {
    const toks = tokenize(`${doc.title} ${doc.content}`);
    const unique = new Set(toks);
    for (const t of unique) {
      df.set(t, (df.get(t) || 0) + 1);
    }
    return toks;
  });

  const avgDl =
    tokenizedCorpus.reduce((sum, arr) => sum + arr.length, 0) /
    Math.max(1, docCount);
  const k1 = 1.2;
  const b = 0.75;

  const scored: RagChunk[] = corpus
    .map((doc, idx) => {
      const toks = tokenizedCorpus[idx];
      const dl = toks.length || 1;
      const tfMap = new Map<string, number>();
      for (const t of toks) tfMap.set(t, (tfMap.get(t) || 0) + 1);

      let score = 0;
      for (const qt of qSet) {
        const tf = tfMap.get(qt) || 0;
        if (tf === 0) continue;
        const nq = df.get(qt) || 0;
        const idf = Math.log((docCount - nq + 0.5) / (nq + 0.5) + 1);
        score += (idf * (tf * (k1 + 1))) / (tf + k1 * (1 - b + (b * dl) / avgDl));
      }

      // Bonus if title directly contains normalized query phrase
      const qNorm = normalizeText(query);
      if (qNorm.length >= 4 && normalizeText(doc.title).includes(qNorm)) {
        score += 3.0;
      }

      return {
        id: doc.id,
        source: doc.source,
        title: doc.title,
        content: doc.content,
        score: Number(score.toFixed(3)),
      };
    })
    .filter((c) => c.score >= 0.8)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored;
}
