"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Book } from "@/lib/types";
import { useLibrary } from "@/components/LibraryProvider";
import { ReaderShell } from "@/components/AppShell";
import { BookCoverArt, StackBooksIcon } from "@/components/BookCoverArt";
import {
  CalendarCheck2,
  ChevronRight,
  Library,
  MonitorSmartphone,
  QrCode,
} from "lucide-react";

const STACK_SHORT_LABELS: Record<string, string> = {
  ALL: "Nổi bật",
  "Văn học & Tiểu thuyết": "Văn học",
  "Trinh thám & Kinh dị": "Trinh thám",
  "Viễn tưởng & Giả tưởng": "Viễn tưởng",
  "Thiếu nhi & Tuổi trẻ": "Thiếu nhi",
  "Tâm lý & Kỹ năng sống": "Tâm lý",
  "Kinh doanh & Tài chính": "Kinh doanh",
  "Lịch sử & Tiểu sử": "Tiểu sử",
  "Khoa học & Công nghệ": "Khoa học",
};

function CatalogHomeContent() {
  const {
    currentUser,
    allBooks,
    categories,
    myReservations,
    reserveBook,
    joinWaitlist,
  } = useLibrary();
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlQuery = (searchParams.get("q") || "").trim();
  const [books, setBooks] = useState<Book[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [showAllGrid, setShowAllGrid] = useState(false);
  const [visibleGridCount, setVisibleGridCount] = useState(24);

  const loadFilteredBooks = useCallback(async () => {
    if (!currentUser) return;
    const params = new URLSearchParams();
    if (urlQuery) params.set("q", urlQuery);
    if (selectedCategory !== "ALL") params.set("category", selectedCategory);
    if (availableOnly) params.set("availableOnly", "true");
    if (urlQuery) params.set("log", "true");
    params.set("userId", currentUser.id);

    const res = await fetch(`/api/books?${params.toString()}`);
    const data = await res.json();
    if (data.books) {
      setBooks(data.books);
      setVisibleGridCount(24);
    }
  }, [currentUser, urlQuery, selectedCategory, availableOnly]);

  useEffect(() => {
    loadFilteredBooks();
  }, [loadFilteredBooks, allBooks]);

  const activeReservationsCount = myReservations.filter(
    (r) => r.status === "PENDING_PICKUP"
  ).length;

  const trendingBooks = [...books]
    .sort((a, b) => b.borrow_count - a.borrow_count || b.rating - a.rating)
    .slice(0, 12);

  const whatsNewBooks = [...books]
    .sort((a, b) => b.publish_year - a.publish_year)
    .slice(0, 12);

  const classicsAndLovedBooks = [...books]
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 12);

  const stackTabs = ["ALL", ...categories];

  const renderBookShelfItem = (book: Book) => {
    const canBorrow = book.circulating_available > 0;
    const canReadOnsite = !canBorrow && book.reference_available > 0;

    return (
      <div
        key={book.id}
        className="w-[148px] sm:w-[154px] shrink-0 p-2.5 rounded-[7px] bg-[#FCFBF8] hover:bg-white border border-[#E5E1D5] hover:border-[#477C78]/60 shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:shadow-sm transition flex flex-col justify-between gap-2.5 group"
      >
        <div className="space-y-2">
          <div className="relative rounded-[4px] overflow-hidden">
            <BookCoverArt
              book={book}
              size="md"
              onClick={() => router.push(`/books/${book.id}`)}
            />
          </div>

          <Link href={`/books/${book.id}`} className="text-left block w-full">
            <div className="text-[12px] font-semibold text-[#222] hover:text-[#2F5955] line-clamp-1 leading-snug">
              {book.title}
            </div>
            <div className="text-[11px] text-[#666] line-clamp-1 mt-0.5">
              {book.author}
            </div>
            <div className="text-[10.5px] font-semibold text-[#2F5955] mt-1">
              {book.borrow_count.toLocaleString("vi-VN")} lượt mượn
            </div>
          </Link>
        </div>

        {canBorrow ? (
          <button
            type="button"
            onClick={() => reserveBook(book)}
            className="w-full h-8 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white text-xs font-semibold transition shadow-2xs cursor-pointer"
          >
            Giữ sách
          </button>
        ) : canReadOnsite ? (
          <Link
            href={`/books/${book.id}`}
            className="w-full h-8 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white text-xs font-semibold transition shadow-2xs flex items-center justify-center"
          >
            Đọc tại chỗ
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => joinWaitlist(book)}
            className="w-full h-8 rounded-[4px] bg-[#F3F2EE] hover:bg-[#E7E5DD] border border-[#D4D0C4] text-[#444444] text-xs font-semibold transition cursor-pointer"
          >
            Đặt chờ
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      {activeReservationsCount > 0 && (
        <div className="px-4 py-2.5 rounded-[4px] bg-[#EEF5F4] border border-[#BDD5D2] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#234744]">
            <QrCode className="w-4 h-4 text-[#477C78] shrink-0" />
            <span>
              <strong>Phiếu giữ sách đang hiệu lực:</strong> Bạn có{" "}
              <strong>{activeReservationsCount} cuốn sách</strong> đã được khóa giữ riêng tại quầy (24h).
            </span>
          </div>
          <Link
            href="/my-books"
            className="font-semibold text-[#477C78] hover:underline"
          >
            Mở mã QR nhận sách ›
          </Link>
        </div>
      )}

      {/* SECTION A: Welcome Cards */}
      <section className="space-y-3">
        <h1 className="text-[19px] font-semibold text-[#333333]">
          Chào mừng đến với Thư viện Mở LibraryMate
        </h1>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Link
            href="/ai"
            className="bg-[#F8F7F3] hover:bg-[#F1EFE8] border border-[#E6E3D8] hover:border-[#477C78]/50 rounded-[5px] p-4 flex items-center gap-3.5 text-left transition"
          >
            <MonitorSmartphone
              strokeWidth={1.5}
              className="w-10 h-10 text-[#555555] shrink-0"
            />
            <div>
              <div className="text-[13px] font-semibold text-[#222222] leading-snug">
                Trợ lý AI Tìm & Giữ sách
              </div>
              <p className="text-[11.5px] text-[#666666] mt-0.5 leading-snug">
                Tư vấn sách hợp gu mọi thể loại & nhận phiếu giữ QR 24h
              </p>
            </div>
          </Link>

          <Link
            href="/my-books"
            className="bg-[#F8F7F3] hover:bg-[#F1EFE8] border border-[#E6E3D8] hover:border-[#477C78]/50 rounded-[5px] p-4 flex items-center gap-3.5 text-left transition"
          >
            <Library
              strokeWidth={1.5}
              className="w-10 h-10 text-[#555555] shrink-0"
            />
            <div>
              <div className="text-[13px] font-semibold text-[#222222] leading-snug">
                Tủ sách & Báo cáo Cá nhân
              </div>
              <p className="text-[11.5px] text-[#666666] mt-0.5 leading-snug">
                Theo dõi thống kê đọc sách, mục tiêu năm, phiếu giữ QR & gia hạn online
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* SECTION B: Browse the stacks */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-[#333333]">
            Khám phá các kệ sách
          </h2>
          {urlQuery && (
            <Link href="/" className="text-xs text-[#477C78] hover:underline">
              ✕ Xóa từ khóa tìm kiếm “{urlQuery}”
            </Link>
          )}
        </div>

        <div className="flex items-stretch gap-2.5 overflow-x-auto pb-2">
          {stackTabs.map((cat) => {
            const isSelected = selectedCategory === cat;
            const catBooks =
              cat === "ALL"
                ? allBooks
                : allBooks.filter((b) => b.category === cat);
            const shortLabel = STACK_SHORT_LABELS[cat] || cat;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setShowAllGrid(false);
                }}
                className={`group w-[122px] shrink-0 rounded-[8px] p-2 border text-center transition relative cursor-pointer ${
                  isSelected
                    ? "bg-[#EEF5F4] border-[#477C78] ring-1 ring-[#477C78]/25 text-[#2F5955] font-semibold shadow-xs"
                    : "bg-white hover:bg-[#FAF9F5] border-[#DEDAD0] hover:border-[#BDD5D2] text-[#333333] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                }`}
              >
                <StackBooksIcon books={catBooks} active={isSelected} />
                <div className="text-[12px] mt-2 truncate font-semibold">
                  {shortLabel}
                </div>
                <div
                  className={`text-[10px] mt-0.5 ${
                    isSelected ? "text-[#477C78]" : "text-[#777777]"
                  }`}
                >
                  {catBooks.length} cuốn
                </div>
              </button>
            );
          })}
        </div>

        {/* SECTION C: Featured / Stack Showcase Box */}
        <div className="border border-[#E2DFD5] rounded-[5px] p-5 sm:p-6 bg-white space-y-7">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F0EEE6] pb-4">
            <div>
              <h3 className="text-[21px] font-normal text-[#444444]">
                {urlQuery
                  ? `Kết quả tra cứu: “${urlQuery}” (${books.length})`
                  : selectedCategory === "ALL"
                  ? "Nổi bật"
                  : selectedCategory}
              </h3>
              {!showAllGrid && !urlQuery && (
                <div className="text-xs text-[#666666] mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>Chuyển đến</span>
                  <a
                    href="#shelf-trending"
                    className="text-[#2F5955] underline hover:text-[#013B5C]"
                  >
                    Đang thịnh hành
                  </a>
                  <a
                    href="#shelf-whats-new"
                    className="text-[#2F5955] underline hover:text-[#013B5C]"
                  >
                    Sách mới cập nhật
                  </a>
                  <a
                    href="#shelf-classics"
                    className="text-[#2F5955] underline hover:text-[#013B5C]"
                  >
                    Kinh điển được yêu thích
                  </a>
                  <button
                    type="button"
                    onClick={() => setShowAllGrid(true)}
                    className="text-[#2F5955] underline hover:text-[#013B5C] cursor-pointer"
                  >
                    Xem tất cả ({books.length})
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="inline-flex items-center gap-1.5 text-[#444] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="rounded border-[#C6C0AA] text-[#477C78]"
                />
                <span>Chỉ sách còn mượn</span>
              </label>
            </div>
          </div>

          {books.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#555]">
                Chưa tìm thấy cuốn sách phù hợp với từ khóa này trên kệ thư viện.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/ai"
                  className="px-4 py-2 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white text-xs font-semibold"
                >
                  Nhờ LibraryMate AI gợi ý sách tương đương
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("ALL");
                    setAvailableOnly(false);
                    if (urlQuery) router.push("/");
                  }}
                  className="px-4 py-2 rounded-[4px] bg-[#F3F2EE] border border-[#D4D0C4] text-xs font-semibold text-[#333] cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            </div>
          ) : showAllGrid || urlQuery ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#666]">
                  Hiển thị {books.length} tác phẩm tại thư viện
                </span>
                {showAllGrid && !urlQuery && (
                  <button
                    type="button"
                    onClick={() => setShowAllGrid(false)}
                    className="text-xs text-[#477C78] hover:underline cursor-pointer"
                  >
                    ‹ Thu gọn về kệ ngang
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-6">
                {books
                  .slice(0, visibleGridCount)
                  .map((book) => renderBookShelfItem(book))}
              </div>
              {books.length > visibleGridCount && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleGridCount((c) => c + 24)}
                    className="px-5 py-2 rounded-[4px] bg-[#EEF5F4] hover:bg-[#DFECEA] border border-[#BDD5D2] text-[#2F5955] text-xs font-semibold cursor-pointer transition"
                  >
                    Xem thêm ({books.length - visibleGridCount} cuốn còn lại)
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              <div id="shelf-trending" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[14px] font-semibold text-[#333333]">
                    Đang thịnh hành (Xếp theo lượt mượn)
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAllGrid(true)}
                    className="text-xs text-[#2F5955] hover:underline inline-flex items-center cursor-pointer"
                  >
                    Xem tất cả <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-stretch gap-4 overflow-x-auto pb-2">
                  {trendingBooks.map((book) => renderBookShelfItem(book))}
                </div>
              </div>

              <div
                id="shelf-whats-new"
                className="space-y-3 pt-4 border-t border-[#F2F0E8]"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-[14px] font-semibold text-[#333333]">
                    Sách mới & Đọc nhiều
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAllGrid(true)}
                    className="text-xs text-[#2F5955] hover:underline inline-flex items-center cursor-pointer"
                  >
                    Xem tất cả <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-stretch gap-4 overflow-x-auto pb-2">
                  {whatsNewBooks.map((book) => renderBookShelfItem(book))}
                </div>
              </div>

              <div
                id="shelf-classics"
                className="space-y-3 pt-4 border-t border-[#F2F0E8]"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-[14px] font-semibold text-[#333333]">
                    Tác phẩm kinh điển được yêu thích
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAllGrid(true)}
                    className="text-xs text-[#2F5955] hover:underline inline-flex items-center cursor-pointer"
                  >
                    Xem tất cả <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-stretch gap-4 overflow-x-auto pb-2">
                  {classicsAndLovedBooks.map((book) =>
                    renderBookShelfItem(book)
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <ReaderShell>
      <Suspense fallback={<div className="py-12 text-center text-xs text-[#666]">Đang tải kệ sách...</div>}>
        <CatalogHomeContent />
      </Suspense>
    </ReaderShell>
  );
}
