import { NextRequest, NextResponse } from "next/server";
import { ExternalBookCandidate } from "@/lib/types";

export const runtime = "nodejs";

function mapSubjectToCategory(rawSubjects: string): string {
  const s = rawSubjects.toLowerCase();
  if (/mystery|detective|thriller|horror|crime|trinh thám|kinh dị/.test(s)) {
    return "Trinh thám & Kinh dị";
  }
  if (/science fiction|fantasy|magic|dystopia|viễn tưởng/.test(s)) {
    return "Viễn tưởng & Giả tưởng";
  }
  if (/juvenile|children|kids|young adult|thiếu nhi/.test(s)) {
    return "Thiếu nhi & Tuổi trẻ";
  }
  if (/psychology|self-help|habit|mindfulness|tâm lý|kỹ năng/.test(s)) {
    return "Tâm lý & Kỹ năng sống";
  }
  if (/business|finance|economics|management|investing|kinh doanh|tài chính/.test(s)) {
    return "Kinh doanh & Tài chính";
  }
  if (/history|biography|memoir|lịch sử|tiểu sử/.test(s)) {
    return "Lịch sử & Tiểu sử";
  }
  if (/computer|science|physics|programming|artificial intelligence|khoa học|công nghệ/.test(s)) {
    return "Khoa học & Công nghệ";
  }
  return "Văn học & Tiểu thuyết";
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  const results: ExternalBookCandidate[] = [];

  // 1. Fetch from Google Books Public API (rich Vietnamese & global descriptions + covers)
  try {
    const gbRes = await fetch(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(
        q
      )}&maxResults=8`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (gbRes.ok) {
      const gbData = await gbRes.json();
      for (const item of gbData.items || []) {
        const info = item.volumeInfo || {};
        const thumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
        const cover_url = thumb
          ? thumb.replace("http://", "https://").replace("&edge=curl", "")
          : null;
        const isbnObj =
          (info.industryIdentifiers || []).find(
            (id: { type: string }) => id.type === "ISBN_13"
          ) || info.industryIdentifiers?.[0];
        const pubYear = info.publishedDate
          ? Number(String(info.publishedDate).slice(0, 4)) || 2023
          : 2023;
        const cats = (info.categories || []).join(" ");

        results.push({
          externalId: `gb-${item.id}`,
          source: "Google Books",
          title: info.title || q,
          author: (info.authors || ["Nhiều tác giả"]).join(", "),
          isbn: isbnObj?.identifier || `978-${Math.floor(100000000 + Math.random() * 900000000)}`,
          publish_year: pubYear,
          pages: info.pageCount || 280,
          cover_url,
          summary:
            (info.description || "").slice(0, 550) ||
            `Ấn phẩm "${info.title || q}" được đồng bộ trực tiếp từ kho dữ liệu sách quốc tế Google Books.`,
          suggestedCategory: mapSubjectToCategory(`${cats} ${info.title || ""}`),
        });
      }
    }
  } catch {
    // Ignore timeout and continue with Open Library
  }

  // 2. Fetch from Open Library Search API (high-res covers.openlibrary.org)
  const stripAccents = (s: string) =>
    s
      .normalize("NFC")
      .replace(/[đĐ]/g, "d")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const olQueries = [q];
  const unaccented = stripAccents(q);
  if (unaccented.toLowerCase() !== q.toLowerCase()) {
    olQueries.push(unaccented);
  }

  for (const olQ of olQueries) {
    if (results.length >= 10) break;
    try {
      const olRes = await fetch(
        `https://openlibrary.org/search.json?q=${encodeURIComponent(
          olQ
        )}&limit=6&fields=key,title,author_name,first_publish_year,cover_i,isbn,number_of_pages_median,subject,first_sentence`,
        {
          headers: { "User-Agent": "LibraryMateAI/1.0" },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (olRes.ok) {
        const olData = await olRes.json();
        for (const doc of olData.docs || []) {
          if (!doc.cover_i) continue;
          const dup = results.some(
            (r) =>
              r.externalId === `ol-${doc.key}` ||
              r.title.toLowerCase() === String(doc.title || "").toLowerCase()
          );
          if (dup) continue;
          const firstSentence = Array.isArray(doc.first_sentence)
            ? doc.first_sentence[0]
            : doc.first_sentence || "";
          const subj = (doc.subject || []).slice(0, 6).join(", ");
          results.push({
            externalId: `ol-${doc.key}`,
            source: "Open Library",
            title: doc.title || q,
            author: (doc.author_name || ["Tác giả"]).slice(0, 2).join(", "),
            isbn:
              doc.isbn?.[0] ||
              `978-${Math.floor(100000000 + Math.random() * 900000000)}`,
            publish_year: doc.first_publish_year || 2020,
            pages: doc.number_of_pages_median || 300,
            cover_url: `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`,
            summary:
              firstSentence ||
              (subj
                ? `Chủ đề nổi bật: ${subj}. Ấn phẩm từ kho lưu trữ mở Open Library (Internet Archive).`
                : `Ấn phẩm "${doc.title}" từ kho lưu trữ mở Open Library.`),
            suggestedCategory: mapSubjectToCategory(`${subj} ${doc.title || ""}`),
          });
        }
      }
    } catch {
      // Ignore
    }
  }

  return NextResponse.json({ results: results.slice(0, 12) });
}
