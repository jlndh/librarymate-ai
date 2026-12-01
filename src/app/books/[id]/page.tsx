"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Book } from "@/lib/types";
import { useLibrary } from "@/components/LibraryProvider";
import { ReaderShell } from "@/components/AppShell";
import { BookCoverArt } from "@/components/BookCoverArt";
import {
  ArrowLeft,
  BellRing,
  Bookmark,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  MessageSquareText,
  QrCode,
  Star,
} from "lucide-react";

export default function BookDetailPage() {
  const params = useParams();
  const router = useRouter();
  const bookId = String(params?.id || "");
  const {
    mySavedBooks,
    reserveBook,
    joinWaitlist,
    toggleSaveBook,
  } = useLibrary();

  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadBook = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/books/${bookId}`);
      if (res.ok) {
        const data = await res.json();
        setBook(data.book);
      } else {
        setBook(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (bookId) loadBook();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const isSaved = book ? mySavedBooks.some((b) => b.id === book.id) : false;

  const handleReserve = async () => {
    if (!book) return;
    setSubmitting(true);
    try {
      const ok = await reserveBook(book, undefined, note);
      if (ok) await loadBook();
    } finally {
      setSubmitting(false);
    }
  };

  const handleWaitlist = async () => {
    if (!book) return;
    setSubmitting(true);
    try {
      await joinWaitlist(book);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ReaderShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between border-b border-[#EAE7DC] pb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5955] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại Kệ sách Trang chủ
          </Link>
          {book && (
            <span className="text-xs font-mono text-[#666]">
              ISBN: {book.isbn}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-7 animate-pulse">
            <div className="md:col-span-3 space-y-3">
              <div className="w-full max-w-[230px] mx-auto aspect-[2/3] rounded-[5px] bg-[#EAE7DC]" />
              <div className="h-9 rounded-[4px] bg-[#EFECE2]" />
              <div className="h-9 rounded-[4px] bg-[#EFECE2]" />
            </div>
            <div className="md:col-span-9 space-y-4">
              <div className="h-8 w-2/3 rounded bg-[#EAE7DC]" />
              <div className="h-4 w-1/3 rounded bg-[#EFECE2]" />
              <div className="flex gap-2">
                <div className="h-6 w-20 rounded bg-[#EFECE2]" />
                <div className="h-6 w-28 rounded bg-[#EFECE2]" />
                <div className="h-6 w-36 rounded bg-[#EFECE2]" />
              </div>
              <div className="h-28 rounded-[5px] bg-[#F4FAF9] border border-[#BDD5D2]" />
              <div className="space-y-2 pt-2">
                <div className="h-4 w-full rounded bg-[#F3F2EE]" />
                <div className="h-4 w-5/6 rounded bg-[#F3F2EE]" />
                <div className="h-4 w-4/6 rounded bg-[#F3F2EE]" />
              </div>
            </div>
          </div>
        ) : !book ? (
          <div className="py-16 text-center space-y-3">
            <p className="text-sm text-[#555]">
              Không tìm thấy cuốn sách này trong kho thư viện.
            </p>
            <Link
              href="/"
              className="inline-block px-4 py-2 rounded-[4px] bg-[#477C78] text-white text-xs font-semibold"
            >
              Về trang chủ
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
              {/* Left Column: Cover & Actions */}
              <div className="md:col-span-3 flex flex-col gap-2.5">
                <div className="max-w-[230px] mx-auto w-full">
                  <BookCoverArt book={book} size="lg" />
                </div>

                <button
                  type="button"
                  onClick={() => toggleSaveBook(book.id)}
                  className={`w-full py-2.5 px-3 rounded-[4px] border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    isSaved
                      ? "bg-[#EEF5F4] border-[#477C78] text-[#2F5955]"
                      : "bg-[#F8F7F3] hover:bg-[#EFECE2] border-[#D4D0C4] text-[#333]"
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${
                      isSaved ? "fill-[#477C78] text-[#477C78]" : ""
                    }`}
                  />
                  {isSaved ? "Đã lưu trong Tủ sách" : "Muốn đọc / Lưu tủ sách"}
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/ai?book=${book.id}`)}
                  className="w-full py-2.5 px-3 rounded-[4px] bg-[#F8F7F3] hover:bg-[#EFECE2] text-[#2F5955] font-semibold text-xs flex items-center justify-center gap-1.5 border border-[#D4D0C4] transition cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5" />
                  Nhờ AI tóm tắt & tư vấn cuốn này
                </button>
              </div>

              {/* Right Column: Info & Borrow Box */}
              <div className="md:col-span-9 space-y-5">
                <div>
                  <h1 className="font-library-serif text-2xl sm:text-3xl font-bold text-[#222222] leading-snug">
                    {book.title}
                  </h1>
                  <p className="text-sm text-[#555555] mt-1">
                    bởi{" "}
                    <span className="text-[#2F5955] font-semibold">
                      {book.author}
                    </span>
                  </p>

                  <div className="flex flex-wrap items-center gap-2 mt-3 text-xs">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[3px] bg-[#FFF8E6] border border-[#EED799] text-[#8A6100] font-semibold">
                      <Star className="w-3.5 h-3.5 fill-[#E0A800] text-[#E0A800]" />
                      {book.rating.toFixed(1)} / 5.0
                    </span>
                    <span className="px-2.5 py-0.5 rounded-[3px] bg-[#EEF5F4] border border-[#BDD5D2] text-[#2F5955] font-semibold">
                      {book.borrow_count.toLocaleString("vi-VN")} lượt mượn
                    </span>
                    <span className="px-2.5 py-0.5 rounded-[3px] bg-[#F3F2EE] border border-[#E0DDD1] text-[#444]">
                      Thể loại: <strong>{book.category}</strong>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-[3px] bg-[#F3F2EE] border border-[#E0DDD1] text-[#444]">
                      Năm {book.publish_year} • {book.pages} trang •{" "}
                      {book.language}
                    </span>
                  </div>
                </div>

                {/* Reservation / Waitlist Box */}
                <div className="p-4 rounded-[5px] border border-[#BDD5D2] bg-[#F4FAF9] space-y-3">
                  <div>
                    <div className="text-sm font-bold text-[#234744]">
                      {book.circulating_available > 0
                        ? `Sẵn sàng mượn về nhà: Còn ${book.circulating_available} bản trên kệ`
                        : "Hiện đã hết bản cho mượn về nhà"}
                    </div>
                    <div className="text-xs text-[#4A6B82] mt-0.5">
                      {book.reference_available > 0 &&
                        `Có ${book.reference_available} bản đọc tại chỗ • `}
                      {book.nearest_due_date &&
                        `Dự kiến trả sớm nhất: ${new Date(
                          book.nearest_due_date
                        ).toLocaleDateString("vi-VN")}`}
                    </div>
                  </div>

                  {book.circulating_available > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ghi chú giờ qua nhận tại quầy (tùy chọn)..."
                        className="sm:col-span-8 px-3 py-2 rounded-[4px] border border-[#C6C0AA] bg-white text-xs text-[#333]"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleReserve}
                        className="sm:col-span-4 py-2 px-3 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <QrCode className="w-4 h-4" />
                        {submitting ? "Đang giữ..." : "Giữ sách 24h (QR)"}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[#4A6B82]">
                        Đăng ký hàng đợi để hệ thống báo ưu tiên ngay khi có bạn đọc trả sách.
                      </p>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleWaitlist}
                        className="py-2 px-4 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        Đăng ký chờ (Waitlist)
                      </button>
                    </div>
                  )}
                </div>

                {/* Vietnamese Description */}
                <div className="p-5 rounded-[5px] bg-[#F8F7F3] border border-[#E6E3D8]">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#666] mb-1.5">
                    Giới thiệu nội dung
                  </h2>
                  <p className="text-sm text-[#333] leading-relaxed">
                    {book.summary}
                  </p>
                </div>

                {/* Table of Contents */}
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#666] mb-2 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#477C78]" />
                    Cấu trúc nội dung chính
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {book.table_of_contents.map((ch, idx) => (
                      <div
                        key={idx}
                        className="text-xs text-[#333] bg-[#FAF9F5] border border-[#E6E3D8] rounded-[4px] px-3 py-2"
                      >
                        {ch}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Physical Copies Table */}
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#666] mb-2.5">
                Danh sách bản sao vật lý ({book.copies?.length || 0} bản)
              </h2>
              <div className="overflow-x-auto rounded-[5px] border border-[#E2DFD5]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F8F7F3] text-[#555] border-b border-[#E2DFD5]">
                      <th className="py-2.5 px-3 font-semibold">Mã vạch</th>
                      <th className="py-2.5 px-3 font-semibold">Vị trí kệ</th>
                      <th className="py-2.5 px-3 font-semibold">Hình thức</th>
                      <th className="py-2.5 px-3 font-semibold">Tình trạng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EEE6]">
                    {(book.copies || []).map((cp) => (
                      <tr key={cp.id} className="hover:bg-[#FAF9F5]">
                        <td className="py-2.5 px-3 font-mono font-medium text-[#222]">
                          {cp.barcode}
                        </td>
                        <td className="py-2.5 px-3 text-[#333] font-medium">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#477C78]" />
                            Tầng {cp.floor} • {cp.shelf_code}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[#444]">
                          {cp.copy_type === "CIRCULATING"
                            ? "Mượn về nhà"
                            : "Chỉ đọc tại chỗ"}
                        </td>
                        <td className="py-2.5 px-3">
                          {cp.status === "AVAILABLE" && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Sẵn trên kệ ({cp.condition})
                            </span>
                          )}
                          {cp.status === "RESERVED" && (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                              <Clock className="w-3.5 h-3.5" />
                              Đang giữ QR
                            </span>
                          )}
                          {cp.status === "BORROWED" && (
                            <span className="text-[#7E2821] font-semibold">
                              Đang mượn
                              {cp.due_date
                                ? ` (Trả: ${new Date(
                                    cp.due_date
                                  ).toLocaleDateString("vi-VN")})`
                                : ""}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </ReaderShell>
  );
}
