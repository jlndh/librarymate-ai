"use client";

import React, { useEffect, useState } from "react";
import {
  Book,
  BorrowRecord,
  PersonalReadingStats,
  Reservation,
  User,
  WaitlistEntry,
} from "@/lib/types";
import { BookCoverArt } from "./BookCoverArt";
import {
  Award,
  BarChart3,
  BellRing,
  Bookmark,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MapPin,
  PieChart,
  QrCode,
  RefreshCw,
  Target,
  Trash2,
} from "lucide-react";

interface StudentDashboardViewProps {
  user: User;
  reservations: Reservation[];
  loans: BorrowRecord[];
  waitlists: WaitlistEntry[];
  savedBooks: Book[];
  stats: PersonalReadingStats | null;
  onOpenQr: (res: Reservation) => void;
  onCancelReservation: (resId: string) => Promise<void>;
  onRenewLoan: (borrowId: string) => Promise<void>;
  onSelectBook: (book: Book) => void;
  onToggleSave: (bookId: string) => Promise<void>;
}

export default function StudentDashboardView({
  user,
  reservations,
  loans,
  waitlists,
  savedBooks,
  stats,
  onOpenQr,
  onCancelReservation,
  onRenewLoan,
  onSelectBook,
  onToggleSave,
}: StudentDashboardViewProps) {
  const [yearlyGoal, setYearlyGoal] = useState<number>(12);

  useEffect(() => {
    const savedGoal = localStorage.getItem(`librarymate_goal_${user.id}`);
    if (savedGoal && Number(savedGoal) > 0) {
      setYearlyGoal(Number(savedGoal));
    }
  }, [user.id]);

  const handleChangeGoal = (val: number) => {
    setYearlyGoal(val);
    localStorage.setItem(`librarymate_goal_${user.id}`, String(val));
  };

  const activeReservations = reservations.filter(
    (r) => r.status === "PENDING_PICKUP"
  );
  const activeLoans = loans.filter((l) => l.status === "BORROWED");

  const booksProgressCount =
    (stats?.totalLoans || loans.length) +
    (stats?.activeReservations || activeReservations.length);
  const goalPercent = Math.min(
    100,
    Math.round((booksProgressCount / Math.max(1, yearlyGoal)) * 100)
  );

  const maxMonthlyCount = Math.max(
    1,
    ...(stats?.monthlyActivity.map((m) => m.count) || [1])
  );

  const handleExportCsvReport = () => {
    const rows = [
      ["BÁO CÁO THỐNG KÊ ĐỌC SÁCH CÁ NHÂN - LIBRARYMATE AI"],
      ["Độc giả", user.full_name, "Mã thẻ", user.student_code],
      [
        "Tổng lượt mượn",
        String(stats?.totalLoans || 0),
        "Phiếu giữ sách",
        String(stats?.totalReservations || 0),
      ],
      [
        "Ước tính số trang đọc",
        String(stats?.estimatedPagesRead || 0),
        "Tỷ lệ đúng hạn",
        `${stats?.onTimeRate ?? 100}%`,
      ],
      [
        "Thể loại yêu thích",
        stats?.favoriteGenre || "",
        "Mục tiêu năm",
        `${booksProgressCount}/${yearlyGoal} cuốn`,
      ],
      [],
      ["DANH SÁCH MƯỢN & GIỮ SÁCH"],
      ["Loại", "Tên sách", "Mã vạch / Mã phiếu", "Trạng thái", "Ngày hạn"],
      ...reservations.map((r) => [
        "Giữ sách QR",
        r.book_title || "",
        r.reservation_code,
        r.status,
        new Date(r.expires_at).toLocaleDateString("vi-VN"),
      ]),
      ...loans.map((l) => [
        "Mượn về nhà",
        l.book_title || "",
        l.barcode || "",
        l.status,
        new Date(l.due_date).toLocaleDateString("vi-VN"),
      ]),
    ];

    const csvContent =
      "\uFEFF" +
      rows
        .map((r) =>
          r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `BaoCaoDocSach_${user.student_code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Classic Open Library Profile Header */}
      <div className="p-5 rounded-[6px] bg-[#F8F7F3] border border-[#E2DFD5] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-[#666] font-semibold">
            Hồ sơ độc giả & Báo cáo đọc sách cá nhân
          </div>
          <h2 className="font-library-serif text-xl font-bold text-[#222] mt-0.5">
            {user.full_name}{" "}
            <span className="text-sm font-mono font-normal text-[#2F5955]">
              ({user.student_code})
            </span>
          </h2>
          <p className="text-xs text-[#666] mt-0.5">
            {user.major} • {user.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsvReport}
            className="px-3.5 py-2 rounded-[4px] bg-white hover:bg-[#EEF5F4] text-[#2F5955] border border-[#477C78] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất báo cáo (.CSV)
          </button>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="px-3 py-1.5 rounded-[4px] bg-white border border-[#DEDAD0]">
              <div className="text-sm font-bold text-[#477C78]">
                {activeReservations.length}/3
              </div>
              <div className="text-[10px] text-[#666]">Đang giữ</div>
            </div>
            <div className="px-3 py-1.5 rounded-[4px] bg-white border border-[#DEDAD0]">
              <div className="text-sm font-bold text-emerald-700">
                {activeLoans.length}/5
              </div>
              <div className="text-[10px] text-[#666]">Đang mượn</div>
            </div>
            <div className="px-3 py-1.5 rounded-[4px] bg-white border border-[#DEDAD0]">
              <div className="text-sm font-bold text-amber-700">
                {waitlists.length}
              </div>
              <div className="text-[10px] text-[#666]">Đang chờ</div>
            </div>
          </div>
        </div>
      </div>

      {/* PERSONAL ANALYTICS & STATISTICAL REPORTS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE7DC] pb-2">
          <h3 className="text-base font-semibold text-[#222] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#477C78]" />
            Báo Cáo & Thống Kê Đọc Sách Của Bạn
          </h3>
          <span className="text-xs text-[#666] inline-flex items-center gap-1">
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#477C78]" />
            Tổng hợp tự động từ lịch sử mượn, giữ sách & tủ sách cá nhân
          </span>
        </div>

        {/* 4 Summary Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-[6px] bg-white border border-[#DEDAD0] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs text-[#666] font-medium">
              Tổng lượt mượn & giữ sách
            </div>
            <div className="text-2xl font-bold text-[#2F5955] mt-1">
              {(stats?.totalLoans || 0) + (stats?.totalReservations || 0)}{" "}
              <span className="text-xs font-normal text-[#666]">lượt</span>
            </div>
            <div className="text-[11px] text-[#666] mt-1">
              {stats?.totalLoans || 0} lượt mượn • {stats?.totalReservations || 0}{" "}
              phiếu giữ QR
            </div>
          </div>

          <div className="p-4 rounded-[6px] bg-white border border-[#DEDAD0] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs text-[#666] font-medium">
              Ước tính khối lượng đọc
            </div>
            <div className="text-2xl font-bold text-[#222] mt-1">
              {(stats?.estimatedPagesRead || 0).toLocaleString("vi-VN")}{" "}
              <span className="text-xs font-normal text-[#666]">trang</span>
            </div>
            <div className="text-[11px] text-[#666] mt-1">
              Đã lưu {stats?.savedCount || savedBooks.length} cuốn muốn đọc
            </div>
          </div>

          <div className="p-4 rounded-[6px] bg-white border border-[#DEDAD0] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-xs text-[#666] font-medium flex items-center justify-between">
              <span>Uy tín trả sách đúng hạn</span>
              <Award className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {stats?.onTimeRate ?? 100}%
            </div>
            <div className="text-[11px] text-emerald-800 mt-1">
              Không có phí quá hạn • Hạng độc giả tốt
            </div>
          </div>

          <div className="p-4 rounded-[6px] bg-[#F4FAF9] border border-[#BDD5D2] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#234744] flex items-center gap-1">
                <Target className="w-3.5 h-3.5 text-[#477C78]" />
                Mục tiêu năm 2026
              </span>
              <select
                aria-label="Chọn mục tiêu số sách đọc trong năm"
                value={yearlyGoal}
                onChange={(e) => handleChangeGoal(Number(e.target.value))}
                className="text-[11px] bg-white border border-[#BDD5D2] rounded-[3px] px-1.5 py-0.5 text-[#2F5955] font-semibold cursor-pointer"
              >
                <option value={6}>6 cuốn</option>
                <option value={12}>12 cuốn</option>
                <option value={24}>24 cuốn</option>
                <option value={36}>36 cuốn</option>
              </select>
            </div>
            <div className="text-xl font-bold text-[#2F5955] mt-1">
              {booksProgressCount}/{yearlyGoal}{" "}
              <span className="text-xs font-normal text-[#4A6B82]">
                cuốn ({goalPercent}%)
              </span>
            </div>
            <div className="w-full h-2 bg-white rounded-full border border-[#CBE0EE] overflow-hidden mt-2">
              <div
                className="h-full bg-[#477C78] rounded-full transition-all duration-300"
                style={{ width: `${Math.max(6, goalPercent)}%` }}
              />
            </div>
          </div>
        </div>

        {/* 2 Visual Charts: Monthly Activity Bar Chart + Favorite Genres Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Monthly Reading Activity Bar Chart */}
          <div className="lg:col-span-6 p-5 rounded-[6px] bg-[#FCFBF8] border border-[#DEDAD0] space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-sm text-[#222]">
                  Hoạt động mượn & đặt giữ 6 tháng gần nhất
                </h4>
                <p className="text-[11px] text-[#666]">
                  Số lượt tương tác sách thực tế theo từng tháng
                </p>
              </div>
              <span className="text-xs font-semibold text-[#2F5955] bg-[#EEF5F4] px-2.5 py-0.5 rounded-[3px]">
                {stats?.searchCount || 0} lượt tra cứu
              </span>
            </div>

            <div className="h-40 pt-4 px-2 flex items-end justify-between gap-3 border-b border-[#E6E3D8]">
              {(stats?.monthlyActivity || []).map((item, idx) => {
                const heightPct = Math.round(
                  (item.count / maxMonthlyCount) * 100
                );
                return (
                  <div
                    key={idx}
                    className="flex-1 flex flex-col items-center justify-end h-full gap-1.5"
                  >
                    <span className="text-[11px] font-bold text-[#2F5955]">
                      {item.count > 0 ? item.count : ""}
                    </span>
                    <div className="w-full max-w-[38px] bg-[#EAE7DC] rounded-t-[4px] h-[104px] flex items-end overflow-hidden">
                      <div
                        className="w-full bg-[#477C78] rounded-t-[4px] transition-all duration-500"
                        style={{
                          height: `${item.count > 0 ? Math.max(18, heightPct) : 4}%`,
                          opacity: item.count > 0 ? 1 : 0.35,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between px-2 text-xs font-medium text-[#555]">
              {(stats?.monthlyActivity || []).map((item, idx) => (
                <div key={idx} className="flex-1 text-center">
                  {item.month}
                </div>
              ))}
            </div>
          </div>

          {/* Right: Favorite Genres Breakdown */}
          <div className="lg:col-span-6 p-5 rounded-[6px] bg-[#FCFBF8] border border-[#DEDAD0] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-sm text-[#222] flex items-center gap-1.5">
                  <PieChart className="w-4 h-4 text-[#477C78]" />
                  Phân bổ Thể loại Yêu thích
                </h4>
                <p className="text-[11px] text-[#666]">
                  Thể loại nổi bật nhất:{" "}
                  <strong className="text-[#2F5955]">
                    {stats?.favoriteGenre || "Chưa có dữ liệu"}
                  </strong>
                </p>
              </div>
            </div>

            {!stats || stats.categoryBreakdown.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#666]">
                Hãy mượn, đặt giữ hoặc lưu vài cuốn sách để hệ thống phân tích gu đọc của bạn!
              </div>
            ) : (
              <div className="space-y-3">
                {stats.categoryBreakdown.map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#333] truncate">
                        {item.category}
                      </span>
                      <span className="text-[#555] font-semibold shrink-0 ml-2">
                        {item.count} cuốn ({item.percent}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#EAE7DC] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(8, item.percent)}%`,
                          backgroundColor:
                            idx === 0
                              ? "#477C78"
                              : idx === 1
                              ? "#2E7D6B"
                              : idx === 2
                              ? "#C49537"
                              : "#6E7F91",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Active Reservations */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-[#333] flex items-center gap-2 border-b border-[#EAE7DC] pb-2">
          <QrCode className="w-4 h-4 text-[#477C78]" />
          Phiếu Giữ Sách Chờ Nhận Tại Quầy ({activeReservations.length})
        </h3>

        {activeReservations.length === 0 ? (
          <div className="p-6 rounded-[5px] bg-[#F8F7F3] border border-[#E6E3D8] text-center text-xs text-[#666]">
            Chưa có phiếu giữ sách nào đang chờ nhận. Bạn có thể bấm nút{" "}
            <strong>Giữ sách</strong> dưới bất kỳ bìa sách nào trên trang chủ!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeReservations.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-[5px] border border-[#BDD5D2] bg-[#F4FAF9] flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <BookCoverArt
                    book={{
                      id: r.book_id,
                      title: r.book_title || "",
                      author: r.book_author || "",
                      cover_url: r.cover_url,
                      course_codes: r.reservation_code,
                      cover_emoji: r.cover_emoji || "📘",
                      publish_year: 2025,
                    }}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-mono text-xs font-bold text-[#2F5955] bg-white px-2 py-0.5 rounded-[3px] border border-[#BDD5D2]">
                      {r.reservation_code}
                    </span>
                    <h4 className="font-bold text-sm text-[#222] mt-1.5 line-clamp-2">
                      {r.book_title}
                    </h4>
                    <p className="text-xs text-[#555] mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#477C78]" />
                      {r.shelf_label}
                    </p>
                    <p className="text-[11px] text-[#7A5400] font-medium mt-1">
                      Hạn nhận: {new Date(r.expires_at).toLocaleString("vi-VN")}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#D8EAF6]">
                  <button
                    type="button"
                    onClick={() => onOpenQr(r)}
                    className="flex-1 py-2 px-3 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Mở Mã QR Nhận Sách
                  </button>
                  <button
                    type="button"
                    onClick={() => onCancelReservation(r.id)}
                    className="py-2 px-3 rounded-[4px] bg-white hover:bg-rose-50 text-[#7E2821] border border-[#D4D0C4] font-semibold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hủy
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Loans + Saved + Waitlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <h3 className="text-base font-semibold text-[#333] flex items-center gap-2 border-b border-[#EAE7DC] pb-2">
            <BookOpenCheck className="w-4 h-4 text-emerald-700" />
            Sách Đang Mượn Về Nhà ({activeLoans.length})
          </h3>

          {activeLoans.length === 0 ? (
            <div className="p-5 rounded-[5px] bg-[#F8F7F3] text-xs text-[#666]">
              Bạn hiện không có cuốn sách nào đang mượn.
            </div>
          ) : (
            <div className="space-y-3">
              {activeLoans.map((l) => (
                <div
                  key={l.id}
                  className="p-4 rounded-[5px] border border-[#DEDAD0] bg-white flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-sm text-[#222] line-clamp-1">
                      {l.book_title}
                    </h4>
                    <p className="text-xs text-[#666] mt-0.5">
                      Mã vạch: <span className="font-mono">{l.barcode}</span> •
                      Đã gia hạn: {l.renewal_count}/2 lần
                    </p>
                    <p className="text-xs font-semibold text-[#2F5955] mt-1 flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      Hạn trả:{" "}
                      {new Date(l.due_date).toLocaleDateString("vi-VN")}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRenewLoan(l.id)}
                    disabled={l.renewal_count >= 2}
                    className="px-3.5 py-2 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] disabled:bg-[#E6E3D8] disabled:text-[#888] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {l.renewal_count >= 2 ? "Hết lượt gia hạn" : "Gia hạn +7 ngày"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2.5">
            <h3 className="text-base font-semibold text-[#333] flex items-center gap-2 border-b border-[#EAE7DC] pb-2">
              <BellRing className="w-4 h-4 text-amber-600" />
              Danh sách chờ ({waitlists.length})
            </h3>
            {waitlists.length === 0 ? (
              <p className="text-xs text-[#666]">
                Không có cuốn sách nào trong hàng đợi.
              </p>
            ) : (
              waitlists.map((w) => (
                <div
                  key={w.id}
                  className="p-3 rounded-[4px] bg-[#FFF9EB] border border-[#EED799] text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[#222] line-clamp-1">
                      {w.book_title}
                    </strong>
                    {w.status === "NOTIFIED" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-emerald-700 text-white text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        Có sách trả!
                      </span>
                    ) : (
                      <span className="text-[#7A5400] font-semibold">
                        Đang chờ
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-base font-semibold text-[#333] flex items-center gap-2 border-b border-[#EAE7DC] pb-2">
              <Bookmark className="w-4 h-4 text-[#477C78]" />
              Danh sách Muốn đọc ({savedBooks.length})
            </h3>
            {savedBooks.length === 0 ? (
              <p className="text-xs text-[#666]">
                Mở chi tiết sách và bấm “Muốn đọc / Lưu tủ sách” để lưu lại.
              </p>
            ) : (
              <div className="space-y-2">
                {savedBooks.map((b) => (
                  <div
                    key={b.id}
                    className="p-2.5 rounded-[4px] border border-[#DEDAD0] bg-[#FAF9F5] flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectBook(b)}
                      className="text-left font-semibold text-[#2F5955] hover:underline line-clamp-1 cursor-pointer"
                    >
                      {b.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSave(b.id)}
                      className="text-[#7E2821] hover:underline shrink-0 cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
