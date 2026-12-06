"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Book,
  BorrowRecord,
  ExternalBookCandidate,
  Reservation,
  Shelf,
} from "@/lib/types";
import { BookCoverArt } from "./BookCoverArt";
import {
  AlertTriangle,
  BarChart3,
  BookPlus,
  CheckCircle2,
  DownloadCloud,
  Edit3,
  Globe,
  Library,
  Loader2,
  PackageCheck,
  Pencil,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";

interface AdminData {
  stats: {
    total_titles: number;
    total_copies: number;
    available_copies: number;
    pending_reservations: number;
    active_loans: number;
    active_waitlists: number;
  };
  pendingReservations: Reservation[];
  activeLoans: BorrowRecord[];
  aiInsights: {
    unmetQueries: {
      query: string;
      source: string;
      search_count: number;
      matched_count: number;
      matched_book_id: string | null;
      matched_book_title: string | null;
      total_copies: number;
      circulating_available: number;
    }[];
    topSearches: { query: string; search_count: number }[];
    lowStockBooks: Book[];
  };
  aiObservability?: {
    totalRequests: number;
    avgLatencyMs: number;
    totalTokens: number;
    guardrailBlocks: number;
    fallbackCount: number;
    recentTraces: {
      id: string;
      query: string;
      engine: string;
      model_used: string | null;
      tools_called: string[];
      rag_sources: string[];
      guardrail_status: string;
      latency_ms: number;
      prompt_tokens: number;
      output_tokens: number;
      created_at: string;
    }[];
  };
}

interface LibrarianAdminViewProps {
  books: Book[];
  shelves: Shelf[];
  onDataMutated: () => Promise<void> | void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

const GENRE_OPTIONS = [
  "Văn học & Tiểu thuyết",
  "Trinh thám & Kinh dị",
  "Viễn tưởng & Giả tưởng",
  "Thiếu nhi & Tuổi trẻ",
  "Tâm lý & Kỹ năng sống",
  "Kinh doanh & Tài chính",
  "Lịch sử & Tiểu sử",
  "Khoa học & Công nghệ",
];

interface BookFormState {
  id?: string;
  title: string;
  author: string;
  isbn: string;
  publish_year: number;
  pages: number;
  category: string;
  course_codes: string;
  cover_url: string;
  shelf_id: string;
  copies_count: number;
  add_copies: number;
  summary: string;
}

export default function LibrarianAdminView({
  books,
  shelves,
  onDataMutated,
  onNotify,
}: LibrarianAdminViewProps) {
  const [adminTab, setAdminTab] = useState<
    "INVENTORY" | "WORLD_IMPORT" | "CIRCULATION_AI"
  >("INVENTORY");

  const [data, setData] = useState<AdminData | null>(null);
  const [qrInput, setQrInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Inventory filter & CRUD modal state
  const [invSearch, setInvSearch] = useState("");
  const [invCategory, setInvCategory] = useState("ALL");
  const [invPage, setInvPage] = useState(1);
  const INV_PAGE_SIZE = 15;
  const [showBookModal, setShowBookModal] = useState(false);
  const [modalMode, setModalMode] = useState<"CREATE" | "EDIT">("CREATE");
  const [confirmDeleteBook, setConfirmDeleteBook] = useState<Book | null>(null);

  const emptyForm: BookFormState = {
    title: "",
    author: "",
    isbn: "",
    publish_year: 2024,
    pages: 300,
    category: "Văn học & Tiểu thuyết",
    course_codes: "OPEN-LIB",
    cover_url: "",
    shelf_id: shelves[0]?.id || "F1-A1",
    copies_count: 2,
    add_copies: 0,
    summary: "",
  };
  const [bookForm, setBookForm] = useState<BookFormState>(emptyForm);

  // World Books (Open Library & Google Books) state
  const [worldQuery, setWorldQuery] = useState("");
  const [worldResults, setWorldResults] = useState<ExternalBookCandidate[]>([]);
  const [worldLoading, setWorldLoading] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [translatingModalSummary, setTranslatingModalSummary] = useState(false);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, number>>({});
  const [savingQtyId, setSavingQtyId] = useState<string | null>(null);

  const handleQuickAdjustCopies = async (
    bookId: string,
    bookTitle: string,
    newTotal: number
  ) => {
    setSavingQtyId(bookId);
    try {
      const res = await fetch(`/api/books/${bookId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target_total_copies: newTotal }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify(json.error || "Không thể cập nhật số lượng sách", "error");
      } else {
        onNotify(
          `Đã cập nhật số lượng cuốn "${bookTitle}" thành ${json.book.total_copies} bản (còn ${json.book.circulating_available} bản sẵn mượn)!`,
          "success"
        );
        await loadAdminData();
        await onDataMutated();
      }
    } finally {
      setSavingQtyId(null);
    }
  };

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");
  const prevPendingIdsRef = useRef<Set<string> | null>(null);
  const onNotifyRef = useRef(onNotify);
  const onDataMutatedRef = useRef(onDataMutated);

  useEffect(() => {
    onNotifyRef.current = onNotify;
    onDataMutatedRef.current = onDataMutated;
  }, [onNotify, onDataMutated]);

  const loadAdminData = useCallback(async (silent = false) => {
    if (!silent) {
      setIsRefreshing(true);
    }
    try {
      const res = await fetch("/api/admin", { cache: "no-store" });
      if (!res.ok) return;
      const json: AdminData = await res.json();

      const pendingList = (json.pendingReservations || []).filter(
        (r) => r.status === "PENDING_PICKUP"
      );
      const currentPendingIds = new Set(pendingList.map((r) => r.id));

      if (prevPendingIdsRef.current !== null) {
        const newItems = pendingList.filter(
          (r) => !prevPendingIdsRef.current!.has(r.id)
        );
        if (newItems.length > 0) {
          onNotifyRef.current(
            `Có ${newItems.length} phiếu giữ sách QR mới (${newItems[0].reservation_code})!`,
            "success"
          );
          void onDataMutatedRef.current();
        }
      }

      prevPendingIdsRef.current = currentPendingIds;
      setData(json);
      setLastSyncedAt(new Date().toLocaleTimeString("vi-VN"));
    } catch {
      // Ignore transient polling errors
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    if (!autoRefresh) return;

    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) {
        void loadAdminData(true);
      }
    }, 5000);

    const handleVisibilityOrFocus = () => {
      if (typeof document === "undefined" || !document.hidden) {
        void loadAdminData(true);
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [autoRefresh, loadAdminData]);

  const runWorldBookSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? worldQuery).trim();
    if (!q) return;
    setWorldQuery(q);
    setAdminTab("WORLD_IMPORT");
    setWorldLoading(true);
    try {
      const res = await fetch(
        `/api/external-books?q=${encodeURIComponent(q)}`
      );
      const json = await res.json();
      setWorldResults(json.results || []);
    } catch {
      onNotify("Không thể kết nối tới Open Library / Google Books.", "error");
    } finally {
      setWorldLoading(false);
    }
  };

  const handleQuickImportExternal = async (cand: ExternalBookCandidate) => {
    setImportingId(cand.externalId);
    try {
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cand.title,
          author: cand.author,
          isbn: cand.isbn,
          category: cand.suggestedCategory,
          cover_url: cand.cover_url,
          publish_year: cand.publish_year,
          pages: cand.pages,
          copies_count: 2,
          summary: cand.summary,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify(json.error || "Không thể nhập sách", "error");
      } else {
        onNotify(
          json.aiTranslated
            ? `Đã nhập "${json.book.title}" kèm ảnh bìa & tự động dịch mô tả sang Tiếng Việt bằng AI!`
            : `Đã nhập "${json.book.title}" (2 bản sao) vào kho thư viện!`,
          "success"
        );
        await loadAdminData();
        await onDataMutated();
      }
    } finally {
      setImportingId(null);
    }
  };

  const triggerAiTranslateInModal = async (targetForm: BookFormState) => {
    if (!targetForm.title.trim()) return;
    setTranslatingModalSummary(true);
    try {
      const res = await fetch("/api/ai/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: targetForm.title,
          author: targetForm.author,
          category: targetForm.category,
          summary: targetForm.summary,
        }),
      });
      const json = await res.json();
      if (res.ok && json.summary) {
        setBookForm((prev) => ({ ...prev, summary: json.summary }));
      }
    } catch {
      // Ignore
    } finally {
      setTranslatingModalSummary(false);
    }
  };

  const openCreateModal = (
    prefill?: Partial<BookFormState>,
    autoTranslate = false
  ) => {
    setModalMode("CREATE");
    const nextState: BookFormState = {
      ...emptyForm,
      shelf_id: shelves[0]?.id || "F1-A1",
      ...prefill,
    };
    setBookForm(nextState);
    setShowBookModal(true);
    if (autoTranslate && nextState.title) {
      triggerAiTranslateInModal(nextState);
    }
  };

  const openEditModal = (book: Book) => {
    setModalMode("EDIT");
    setBookForm({
      id: book.id,
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      publish_year: book.publish_year,
      pages: book.pages,
      category: book.category,
      course_codes: book.course_codes,
      cover_url: book.cover_url || "",
      shelf_id: book.primary_shelf_id || shelves[0]?.id || "F1-A1",
      copies_count: book.total_copies,
      add_copies: 0,
      summary: book.summary,
    });
    setShowBookModal(true);
  };

  const handleSaveBookForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.title.trim() || !bookForm.author.trim()) {
      onNotify("Vui lòng nhập đầy đủ tên sách và tác giả.", "error");
      return;
    }

    setLoading(true);
    try {
      if (modalMode === "CREATE") {
        const res = await fetch("/api/books", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(bookForm),
        });
        const json = await res.json();
        if (!res.ok) {
          onNotify(json.error || "Không thể thêm sách", "error");
          return;
        }
        onNotify(
          json.aiTranslated
            ? `Đã thêm "${json.book.title}" và tự động dịch mô tả sang Tiếng Việt bằng AI!`
            : `Đã thêm sách mới "${json.book.title}" vào kho thư viện!`,
          "success"
        );
      } else if (modalMode === "EDIT" && bookForm.id) {
        const res = await fetch(`/api/books/${bookForm.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: bookForm.title,
            author: bookForm.author,
            isbn: bookForm.isbn,
            publish_year: bookForm.publish_year,
            pages: bookForm.pages,
            category: bookForm.category,
            course_codes: bookForm.course_codes,
            cover_url: bookForm.cover_url.trim() || null,
            shelf_id: bookForm.shelf_id,
            add_copies: bookForm.add_copies,
            summary: bookForm.summary,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          onNotify(json.error || "Không thể cập nhật sách", "error");
          return;
        }
        onNotify(
          `Đã cập nhật thông tin cuốn "${json.book.title}" thành công!`,
          "success"
        );
      }

      setShowBookModal(false);
      await loadAdminData();
      await onDataMutated();
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteBook) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/books/${confirmDeleteBook.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify(json.error || "Không thể xóa sách", "error");
      } else {
        onNotify(
          `Đã xóa cuốn "${confirmDeleteBook.title}" khỏi kho thư viện.`,
          "success"
        );
        setConfirmDeleteBook(null);
        await loadAdminData();
        await onDataMutated();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFulfillQr = async (codeToUse?: string) => {
    const target = (codeToUse ?? qrInput).trim();
    if (!target) return;
    setLoading(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "FULFILL", codeOrQr: target }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify(json.error || "Không thể xuất sách", "error");
      } else {
        onNotify(
          `Đã xuất sách "${json.borrowRecord?.book_title}" cho độc giả ${json.borrowRecord?.user_name}!`,
          "success"
        );
        setQrInput("");
        await loadAdminData();
        await onDataMutated();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReturnBook = async (borrowId: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RETURN", borrowId }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify(json.error || "Lỗi nhận trả sách", "error");
      } else {
        const extra = json.notifiedStudent
          ? ` Đã tự động thông báo Waitlist cho ${json.notifiedStudent}!`
          : "";
        onNotify(`Đã nhận trả sách về kệ.${extra}`, "success");
        await loadAdminData();
        await onDataMutated();
      }
    } finally {
      setLoading(false);
    }
  };

  if (!data) {
    return (
      <div className="p-10 text-center text-sm text-[#666]">
        Đang tải dữ liệu Cổng Quản Trị Viên...
      </div>
    );
  }

  const activePending = data.pendingReservations.filter(
    (r) => r.status === "PENDING_PICKUP"
  );

  const normalizeVi = (str: string) =>
    (str || "")
      .normalize("NFC")
      .toLowerCase()
      .replace(/[đĐ]/g, "d")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

  const filteredBooks = books.filter((b) => {
    const matchCat = invCategory === "ALL" || b.category === invCategory;
    const qRaw = invSearch.trim().normalize("NFC").toLowerCase();
    const qNorm = normalizeVi(invSearch);
    const matchQuery =
      !qRaw ||
      b.title.normalize("NFC").toLowerCase().includes(qRaw) ||
      b.author.normalize("NFC").toLowerCase().includes(qRaw) ||
      normalizeVi(b.title).includes(qNorm) ||
      normalizeVi(b.author).includes(qNorm) ||
      normalizeVi(b.category).includes(qNorm) ||
      b.isbn.toLowerCase().includes(qRaw);
    return matchCat && matchQuery;
  });

  return (
    <div className="space-y-6">
      {/* Top Header & Sub-Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAE7DC] pb-4">
        <div>
          <h2 className="font-library-serif text-xl font-bold text-[#222]">
            Cổng Quản Trị Thư Viện (Admin)
          </h2>
          <p className="text-xs text-[#666] mt-0.5">
            Quản lý danh mục sách (Thêm / Sửa / Xóa), đồng bộ Kho Sách Thế Giới & vận hành quầy mượn trả QR
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border font-medium transition cursor-pointer ${
                autoRefresh
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                  : "bg-[#F3F2EE] border-[#D6D2C4] text-[#555]"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  autoRefresh ? "bg-emerald-500 animate-pulse" : "bg-[#999]"
                }`}
              />
              {autoRefresh
                ? "Tự động làm mới (5s): Đang bật"
                : "Tự động làm mới (5s): Đang tắt"}
            </button>
            {lastSyncedAt && (
              <span className="text-[#666]">Cập nhật: {lastSyncedAt}</span>
            )}
            <button
              type="button"
              onClick={() => void loadAdminData(false)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#C6C0AA] bg-white hover:bg-[#F8F7F3] text-[#333] font-medium cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3 h-3 ${isRefreshing ? "animate-spin" : ""}`}
              />
              Làm mới
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F3F2EE] p-1 rounded-[5px] border border-[#E2DFD5]">
          <button
            type="button"
            onClick={() => setAdminTab("INVENTORY")}
            className={`px-3.5 py-2 rounded-[4px] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              adminTab === "INVENTORY"
                ? "bg-[#477C78] text-white"
                : "text-[#444] hover:bg-white"
            }`}
          >
            <Library className="w-3.5 h-3.5" />
            Quản lý Kho sách ({books.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setAdminTab("WORLD_IMPORT");
              if (!worldResults.length && !worldQuery) {
                runWorldBookSearch("Nguyễn Nhật Ánh");
              }
            }}
            className={`px-3.5 py-2 rounded-[4px] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              adminTab === "WORLD_IMPORT"
                ? "bg-[#477C78] text-white"
                : "text-[#444] hover:bg-white"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Kho Sách Thế Giới (Nhập mới)
          </button>

          <button
            type="button"
            onClick={() => setAdminTab("CIRCULATION_AI")}
            className={`px-3.5 py-2 rounded-[4px] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              adminTab === "CIRCULATION_AI"
                ? "bg-[#477C78] text-white"
                : "text-[#444] hover:bg-white"
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            Quầy QR & Thống kê AI
            {activePending.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-[#222] text-[10px] font-extrabold">
                {activePending.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Đầu sách", val: data.stats.total_titles },
          { label: "Tổng bản sao", val: data.stats.total_copies },
          { label: "Sẵn trên kệ", val: data.stats.available_copies },
          { label: "Phiếu chờ QR", val: data.stats.pending_reservations },
          { label: "Đang mượn", val: data.stats.active_loans },
          { label: "Hàng đợi", val: data.stats.active_waitlists },
        ].map((item, i) => (
          <div
            key={i}
            className="p-3.5 rounded-[5px] bg-[#F8F7F3] border border-[#E2DFD5]"
          >
            <div className="text-xl font-bold text-[#2F5955]">{item.val}</div>
            <div className="text-xs text-[#555] mt-0.5">{item.label}</div>
          </div>
        ))}
      </div>

      {/* TAB 1: FULL BOOK INVENTORY MANAGEMENT (ADD, EDIT, DELETE) */}
      {adminTab === "INVENTORY" && (
        <div className="space-y-4">
          <div className="p-4 rounded-[5px] bg-[#F8F7F3] border border-[#E2DFD5] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-3.5 h-3.5 text-[#888] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={invSearch}
                  onChange={(e) => {
                    setInvSearch(e.target.value);
                    setInvPage(1);
                  }}
                  placeholder="Tìm sách trong kho để chỉnh sửa hoặc xóa..."
                  className="w-full pl-9 pr-3 py-2 rounded-[4px] border border-[#C6C0AA] bg-white text-xs focus:outline-none focus:border-[#477C78]"
                />
              </div>

              <select
                value={invCategory}
                onChange={(e) => {
                  setInvCategory(e.target.value);
                  setInvPage(1);
                }}
                className="px-3 py-2 rounded-[4px] border border-[#C6C0AA] bg-white text-xs text-[#333]"
              >
                <option value="ALL">Tất cả thể loại ({books.length})</option>
                {GENRE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAdminTab("WORLD_IMPORT");
                  if (!worldResults.length) runWorldBookSearch("Haruki Murakami");
                }}
                className="px-3.5 py-2 rounded-[4px] bg-white hover:bg-[#EEF5F4] text-[#2F5955] border border-[#477C78] font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                Tìm từ Kho Thế Giới
              </button>

              <button
                type="button"
                onClick={() => openCreateModal()}
                className="px-3.5 py-2 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <BookPlus className="w-3.5 h-3.5" />
                + Thêm sách thủ công
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[5px] border border-[#DEDAD0] bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8F7F3] text-[#444] border-b border-[#DEDAD0]">
                  <th className="py-3 px-3.5 font-semibold">Ấn phẩm</th>
                  <th className="py-3 px-3 font-semibold">Thể loại</th>
                  <th className="py-3 px-3 font-semibold">Vị trí kệ</th>
                  <th className="py-3 px-3 font-semibold">Lượt mượn</th>
                  <th className="py-3 px-3 font-semibold">Tồn kho</th>
                  <th className="py-3 px-3.5 font-semibold text-right">
                    Thao tác Quản trị
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EEE6]">
                {filteredBooks
                  .slice((invPage - 1) * INV_PAGE_SIZE, invPage * INV_PAGE_SIZE)
                  .map((b) => (
                  <tr key={b.id} className="hover:bg-[#FCFBF8]">
                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-3">
                        <div className="shrink-0">
                          <BookCoverArt book={b} size="xs" />
                        </div>
                        <div className="min-w-0 max-w-md">
                          <div className="font-bold text-[#222] text-[13px] line-clamp-1">
                            {b.title}
                          </div>
                          <div className="text-[#666] line-clamp-1">
                            {b.author} • Năm {b.publish_year}
                          </div>
                          <div className="text-[11px] text-[#888] line-clamp-1 mt-0.5">
                            {b.summary}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[#444] whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-[3px] bg-[#F3F2EE] border border-[#E0DDD1]">
                        {b.category}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[#2F5955] font-medium whitespace-nowrap">
                      {b.primary_shelf_label?.split(" (")[0] || "Chưa gán"}
                    </td>
                    <td className="py-2.5 px-3 text-[#333] font-semibold whitespace-nowrap">
                      {b.borrow_count.toLocaleString("vi-VN")} lượt
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          b.circulating_available > 0
                            ? "text-emerald-700"
                            : "text-amber-700"
                        }`}
                      >
                        {b.available_copies}/{b.total_copies} bản sẵn
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(b)}
                          className="px-2.5 py-1.5 rounded-[4px] bg-[#EEF5F4] hover:bg-[#D8EAF6] text-[#2F5955] border border-[#BDD5D2] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBook(b)}
                          className="px-2.5 py-1.5 rounded-[4px] bg-[#FDF2F2] hover:bg-[#FADCDC] text-[#7E2821] border border-[#E6B8B8] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredBooks.length > INV_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#555]">
              <span>
                Hiển thị {(invPage - 1) * INV_PAGE_SIZE + 1}–
                {Math.min(invPage * INV_PAGE_SIZE, filteredBooks.length)} /{" "}
                {filteredBooks.length} đầu sách
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={invPage <= 1}
                  onClick={() => setInvPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-[4px] bg-white hover:bg-[#F3F2EE] disabled:opacity-40 border border-[#D4D0C4] font-semibold cursor-pointer"
                >
                  ‹ Trang trước
                </button>
                <span className="px-2 font-semibold text-[#222]">
                  Trang {invPage} /{" "}
                  {Math.ceil(filteredBooks.length / INV_PAGE_SIZE)}
                </span>
                <button
                  type="button"
                  disabled={
                    invPage >= Math.ceil(filteredBooks.length / INV_PAGE_SIZE)
                  }
                  onClick={() =>
                    setInvPage((p) =>
                      Math.min(
                        Math.ceil(filteredBooks.length / INV_PAGE_SIZE),
                        p + 1
                      )
                    )
                  }
                  className="px-3 py-1.5 rounded-[4px] bg-white hover:bg-[#F3F2EE] disabled:opacity-40 border border-[#D4D0C4] font-semibold cursor-pointer"
                >
                  Trang sau ›
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WORLD BOOKS IMPORTER (OPEN LIBRARY & GOOGLE BOOKS) */}
      {adminTab === "WORLD_IMPORT" && (
        <div className="space-y-5 p-5 rounded-[5px] bg-[#F8F7F3] border border-[#E2DFD5]">
          <div>
            <h3 className="font-library-serif text-lg font-bold text-[#222] flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#477C78]" />
              Kho Sách Thế Giới — Đồng Bộ Từ Open Library & Google Books
            </h3>
            <p className="text-xs text-[#666] mt-0.5">
              Tra cứu trực tiếp hàng triệu đầu sách quốc tế và Việt Nam kèm{" "}
              <strong>ảnh bìa gốc + mô tả</strong>. Quản trị viên có thể nhập thẳng hoặc tùy chỉnh thông tin trước khi đưa lên kệ.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runWorldBookSearch();
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={worldQuery}
              onChange={(e) => setWorldQuery(e.target.value)}
              placeholder="Nhập nhan đề sách, tác giả hoặc ISBN cần tìm (VD: Cây cam ngọt của tôi, Murakami, Doraemon, Stephen King...)"
              className="flex-1 min-w-[240px] px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] text-sm bg-white focus:outline-none focus:border-[#477C78]"
            />
            <button
              type="submit"
              disabled={worldLoading}
              className="px-5 py-2.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              {worldLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              Tìm nguồn sách
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#666]">Gợi ý nhập nhanh:</span>
            {[
              "Nguyễn Nhật Ánh",
              "Cây cam ngọt của tôi",
              "Stephen King",
              "Agatha Christie",
              "Doraemon",
              "Suối nguồn Ayn Rand",
            ].map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => runWorldBookSearch(kw)}
                className="px-2.5 py-1 rounded-[3px] bg-white hover:bg-[#EEF5F4] border border-[#DEDAD0] text-[#333] cursor-pointer"
              >
                {kw}
              </button>
            ))}
          </div>

          {worldLoading ? (
            <div className="py-14 text-center text-sm text-[#666] flex flex-col items-center gap-2 bg-white rounded-[5px] border border-[#E2DFD5]">
              <Loader2 className="w-6 h-6 animate-spin text-[#477C78]" />
              <span>Đang lấy dữ liệu ảnh bìa & mô tả từ Open Library và Google Books...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {worldResults.map((cand) => (
                <div
                  key={cand.externalId}
                  className="p-4 rounded-[5px] border border-[#DEDAD0] bg-white flex items-start gap-4"
                >
                  <div className="w-[88px] shrink-0">
                    <BookCoverArt
                      book={{
                        id: cand.externalId,
                        title: cand.title,
                        author: cand.author,
                        cover_url: cand.cover_url,
                        publish_year: cand.publish_year,
                      }}
                      size="md"
                    />
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-[3px] bg-[#EEF5F4] text-[#2F5955] text-[10px] font-semibold">
                          {cand.source} • {cand.suggestedCategory}
                        </span>
                        <span className="text-[11px] text-[#777]">
                          {cand.publish_year}
                        </span>
                      </div>
                      <h4 className="font-bold text-sm text-[#222] mt-1 line-clamp-2">
                        {cand.title}
                      </h4>
                      <p className="text-xs text-[#555]">{cand.author}</p>
                      <p className="text-xs text-[#666] line-clamp-3 mt-1 leading-relaxed">
                        {cand.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={importingId === cand.externalId}
                        onClick={() => handleQuickImportExternal(cand)}
                        className="px-3 py-1.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <DownloadCloud className="w-3.5 h-3.5" />
                        {importingId === cand.externalId
                          ? "Đang tải bìa & AI dịch Việt..."
                          : "+ Nhập nhanh & AI dịch Việt"}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openCreateModal(
                            {
                              title: cand.title,
                              author: cand.author,
                              isbn: cand.isbn,
                              publish_year: cand.publish_year,
                              pages: cand.pages,
                              category: cand.suggestedCategory,
                              cover_url: cand.cover_url || "",
                              summary: cand.summary,
                              copies_count: 2,
                            },
                            true
                          )
                        }
                        className="px-2.5 py-1.5 rounded-[4px] bg-[#F3F2EE] hover:bg-[#E6E3D8] border border-[#D4D0C4] text-[#333] font-semibold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Chỉnh sửa rồi nhập
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: QR CIRCULATION DESK & AI DEMAND INSIGHTS */}
      {adminTab === "CIRCULATION_AI" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 p-5 rounded-[5px] bg-[#F8F7F3] border border-[#E2DFD5] space-y-4">
              <h3 className="font-semibold text-[#222] text-sm flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#477C78]" />
                Quầy Giao Sách Bằng Mã QR ({activePending.length})
              </h3>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleFulfillQr();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Quét/dán mã QR (LMQR:RSV-...) hoặc mã RSV"
                  className="flex-1 px-3 py-2 rounded-[4px] border border-[#C6C0AA] text-xs font-mono bg-white"
                />
                <button
                  type="submit"
                  disabled={loading || !qrInput.trim()}
                  className="px-3.5 py-2 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <PackageCheck className="w-4 h-4" />
                  Xuất sách
                </button>
              </form>

              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {activePending.length === 0 ? (
                  <div className="p-5 text-center text-xs text-[#666] bg-white rounded-[4px] border border-[#EAE7DC]">
                    Không có phiếu giữ sách nào đang chờ nhận.
                  </div>
                ) : (
                  activePending.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-[4px] bg-white border border-[#DEDAD0] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#2F5955]">
                          {r.reservation_code} • {r.user_name} ({r.student_code})
                        </div>
                        <div className="text-xs text-[#222] font-medium truncate mt-0.5">
                          {r.book_title}
                        </div>
                        <div className="text-[11px] text-[#666]">
                          Barcode: <span className="font-mono">{r.barcode}</span> •{" "}
                          {r.shelf_label}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleFulfillQr(r.qr_token)}
                        className="px-3 py-1.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Giao sách
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-6 p-5 rounded-[5px] bg-[#F8F7F3] border border-[#E2DFD5] space-y-4">
              <h3 className="font-semibold text-[#222] text-sm flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-emerald-700" />
                Sách Đang Cho Mượn & Nhận Trả Kệ
              </h3>

              <div className="space-y-2 max-h-[335px] overflow-y-auto">
                {data.activeLoans.map((l) => (
                  <div
                    key={l.id}
                    className="p-3 rounded-[4px] bg-white border border-[#DEDAD0] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#222] truncate">
                        {l.book_title}
                      </div>
                      <div className="text-xs text-[#666] mt-0.5">
                        Độc giả: <strong>{l.user_name}</strong> ({l.student_code}) •{" "}
                        <span className="font-mono">{l.barcode}</span>
                      </div>
                      <div className="text-[11px] text-[#2F5955] mt-0.5">
                        Hạn trả: {new Date(l.due_date).toLocaleDateString("vi-VN")}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleReturnBook(l.id)}
                      className="px-3 py-1.5 rounded-[4px] bg-[#333333] hover:bg-[#111111] text-white font-semibold text-xs shrink-0 cursor-pointer"
                    >
                      Nhận trả
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="p-5 rounded-[5px] bg-white border border-[#DEDAD0] space-y-4">
            <div>
              <h3 className="font-semibold text-[#222] text-sm flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#477C78]" />
                AI Demand Insights — Nhu Cầu Bạn Đọc Chưa Đáp Ứng
              </h3>
              <p className="text-xs text-[#666] mt-0.5">
                Bấm “Tìm trên Kho Thế Giới” để nhập ngay các đầu sách mà bạn đọc đang hỏi Trợ lý AI nhiều nhất.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.aiInsights.unmetQueries.map((q, idx) => {
                const isOutOfStockExisting = Boolean(
                  q.matched_book_id && q.circulating_available === 0
                );
                const draftQty = isOutOfStockExisting
                  ? qtyDrafts[q.matched_book_id!] ??
                    Math.max(q.total_copies + 1, 2)
                  : 2;

                return (
                  <div
                    key={idx}
                    className="p-3 rounded-[4px] bg-[#F8F7F3] border border-[#E6E3D8] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-xs text-[#222] truncate">
                        “{q.query}”
                      </div>
                      <div className="text-[11px] text-[#666] flex items-center gap-1 mt-0.5">
                        <AlertTriangle className="w-3 h-3 text-[#7E2821] shrink-0" />
                        <span>
                          {q.search_count} lượt hỏi •{" "}
                          {isOutOfStockExisting
                            ? `Đang mượn hết (Hiện có ${q.total_copies} bản)`
                            : "Chưa có trong kho"}
                        </span>
                      </div>
                    </div>

                    {isOutOfStockExisting ? (
                      <div className="shrink-0 flex items-center gap-1.5">
                        <span className="text-[11px] text-[#555] font-medium">
                          SL:
                        </span>
                        <input
                          type="number"
                          min={Math.max(1, q.total_copies)}
                          max={30}
                          value={draftQty}
                          onChange={(e) =>
                            setQtyDrafts((prev) => ({
                              ...prev,
                              [q.matched_book_id!]: Number(e.target.value),
                            }))
                          }
                          className="w-14 px-2 py-1 rounded-[3px] border border-[#C6C0AA] bg-white text-xs font-semibold text-center"
                        />
                        <button
                          type="button"
                          disabled={savingQtyId === q.matched_book_id}
                          onClick={() =>
                            handleQuickAdjustCopies(
                              q.matched_book_id!,
                              q.matched_book_title || q.query,
                              draftQty
                            )
                          }
                          className="px-2.5 py-1.5 rounded-[3px] bg-[#477C78] hover:bg-[#3A6663] disabled:opacity-50 text-white font-semibold text-xs cursor-pointer"
                        >
                          {savingQtyId === q.matched_book_id
                            ? "Đang lưu..."
                            : "Lưu SL"}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => runWorldBookSearch(q.query)}
                        className="shrink-0 px-2.5 py-1.5 rounded-[3px] bg-white hover:bg-[#EEF5F4] text-[#2F5955] border border-[#BDD5D2] font-semibold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Globe className="w-3 h-3" />
                        Tìm trên Kho Thế Giới
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {data.aiInsights.lowStockBooks.length > 0 && (
              <div className="pt-3 border-t border-[#F0EEE6] space-y-2">
                <div className="text-xs font-semibold text-[#7A5400] flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  Đầu sách đang mượn hết sạch bản mang về:
                </div>
                <div className="flex flex-wrap gap-2">
                  {data.aiInsights.lowStockBooks.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => openEditModal(b)}
                      className="px-3 py-1.5 rounded-[4px] bg-[#FFF9EB] hover:bg-[#FDF2D0] border border-[#EED799] text-xs text-[#4D3500] cursor-pointer"
                    >
                      <strong>{b.title}</strong> (+ Bổ sung bản sao)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {data.aiObservability && (
            <div className="p-5 rounded-[5px] bg-white border border-[#DEDAD0] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-[#222] text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#477C78]" />
                    AI Observability, RAG & Guardrails Monitor
                  </h3>
                  <p className="text-xs text-[#666] mt-0.5">
                    Giám sát thời gian thực độ trễ phản hồi, mức tiêu thụ token, nguồn RAG và các lượt chặn an toàn Guardrail.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-[4px] bg-[#F8F7F3] border border-[#E6E3D8]">
                  <div className="text-lg font-bold text-[#2F5955]">
                    {data.aiObservability.totalRequests}
                  </div>
                  <div className="text-[11px] text-[#666]">Tổng lượt gọi AI</div>
                </div>
                <div className="p-3 rounded-[4px] bg-[#F8F7F3] border border-[#E6E3D8]">
                  <div className="text-lg font-bold text-[#2F5955]">
                    {data.aiObservability.avgLatencyMs} ms
                  </div>
                  <div className="text-[11px] text-[#666]">Độ trễ trung bình</div>
                </div>
                <div className="p-3 rounded-[4px] bg-[#F8F7F3] border border-[#E6E3D8]">
                  <div className="text-lg font-bold text-[#2F5955]">
                    {data.aiObservability.totalTokens.toLocaleString("vi-VN")}
                  </div>
                  <div className="text-[11px] text-[#666]">Tổng Token sử dụng</div>
                </div>
                <div className="p-3 rounded-[4px] bg-[#FDF2F2] border border-[#E6B8B8]">
                  <div className="text-lg font-bold text-[#7E2821]">
                    {data.aiObservability.guardrailBlocks}
                  </div>
                  <div className="text-[11px] text-[#7E2821]">Lượt chặn Guardrail</div>
                </div>
              </div>

              {data.aiObservability.recentTraces.length > 0 && (
                <div className="overflow-x-auto border border-[#EAE7DC] rounded-[4px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8F7F3] border-b border-[#EAE7DC] text-[#555]">
                        <th className="py-2 px-3 font-semibold">Câu hỏi</th>
                        <th className="py-2 px-3 font-semibold">Model / Engine</th>
                        <th className="py-2 px-3 font-semibold">RAG & Tools</th>
                        <th className="py-2 px-3 font-semibold">Guardrail</th>
                        <th className="py-2 px-3 font-semibold text-right">Độ trễ / Token</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EEE6]">
                      {data.aiObservability.recentTraces.map((tr) => (
                        <tr key={tr.id} className="hover:bg-[#FCFBF8]">
                          <td className="py-2 px-3 max-w-[240px] truncate font-medium text-[#222]">
                            {tr.query}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap text-[#555]">
                            {tr.model_used || tr.engine}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-[#2F5955]">
                            {[...tr.rag_sources.slice(0, 1), ...tr.tools_called.slice(0, 2)].join(" • ") || "—"}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-[3px] text-[10.5px] font-semibold ${
                                tr.guardrail_status === "PASS"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-rose-50 text-rose-700 border border-rose-200"
                              }`}
                            >
                              {tr.guardrail_status}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap font-mono text-[11px] text-[#555]">
                            {tr.latency_ms}ms / {tr.prompt_tokens + tr.output_tokens} tok
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT BOOK MODAL */}
      {showBookModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[6px] max-w-2xl w-full shadow-2xl border border-[#C6C0AA] overflow-hidden my-auto">
            <div className="px-5 py-3.5 bg-[#F8F7F3] border-b border-[#E2DFD5] flex items-center justify-between">
              <h3 className="font-bold text-[#222] text-sm flex items-center gap-2">
                {modalMode === "CREATE" ? (
                  <>
                    <BookPlus className="w-4 h-4 text-[#477C78]" />
                    Thêm Đầu Sách Mới Vào Thư Viện
                  </>
                ) : (
                  <>
                    <Pencil className="w-4 h-4 text-[#477C78]" />
                    Chỉnh Sửa Thông Tin Sách
                  </>
                )}
              </h3>
              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                className="text-[#666] hover:text-[#111] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBookForm} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {/* Live Cover Preview */}
                <div className="sm:col-span-3 flex flex-col items-center gap-2">
                  <div className="w-28">
                    <BookCoverArt
                      key={bookForm.cover_url || bookForm.title}
                      book={{
                        id: bookForm.id || "preview",
                        title: bookForm.title || "Nhan đề sách",
                        author: bookForm.author || "Tác giả",
                        cover_url: bookForm.cover_url.trim() || null,
                        publish_year: bookForm.publish_year,
                      }}
                      size="md"
                    />
                  </div>
                  <span className="text-[10px] text-[#777]">Xem trước trang bìa</span>
                </div>

                {/* Form Fields */}
                <div className="sm:col-span-9 space-y-3">
                  <div>
                    <label className="font-semibold text-[#333] block mb-1">
                      Nhan đề sách *
                    </label>
                    <input
                      type="text"
                      required
                      value={bookForm.title}
                      onChange={(e) =>
                        setBookForm({ ...bookForm, title: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-[4px] border border-[#C6C0AA]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="font-semibold text-[#333] block mb-1">
                        Tác giả *
                      </label>
                      <input
                        type="text"
                        required
                        value={bookForm.author}
                        onChange={(e) =>
                          setBookForm({ ...bookForm, author: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-[4px] border border-[#C6C0AA]"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#333] block mb-1">
                        Thể loại
                      </label>
                      <select
                        value={bookForm.category}
                        onChange={(e) =>
                          setBookForm({ ...bookForm, category: e.target.value })
                        }
                        className="w-full px-2.5 py-2 rounded-[4px] border border-[#C6C0AA] bg-white"
                      >
                        {GENRE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="font-semibold text-[#333] block mb-1">
                        ISBN
                      </label>
                      <input
                        type="text"
                        value={bookForm.isbn}
                        onChange={(e) =>
                          setBookForm({ ...bookForm, isbn: e.target.value })
                        }
                        className="w-full px-2.5 py-2 rounded-[4px] border border-[#C6C0AA]"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#333] block mb-1">
                        Năm XB
                      </label>
                      <input
                        type="number"
                        value={bookForm.publish_year}
                        onChange={(e) =>
                          setBookForm({
                            ...bookForm,
                            publish_year: Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-[4px] border border-[#C6C0AA]"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#333] block mb-1">
                        Số trang
                      </label>
                      <input
                        type="number"
                        value={bookForm.pages}
                        onChange={(e) =>
                          setBookForm({
                            ...bookForm,
                            pages: Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-[4px] border border-[#C6C0AA]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-[#333] block mb-1">
                      URL Ảnh bìa sách (Open Library / Google Books / Link ảnh)
                    </label>
                    <input
                      type="text"
                      value={bookForm.cover_url}
                      onChange={(e) =>
                        setBookForm({ ...bookForm, cover_url: e.target.value })
                      }
                      placeholder="https://covers.openlibrary.org/b/id/...-L.jpg"
                      className="w-full px-3 py-2 rounded-[4px] border border-[#C6C0AA] font-mono text-[11px]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label className="font-semibold text-[#333] block mb-1">
                    Vị trí Kệ sách trên Sơ đồ 2D
                  </label>
                  <select
                    value={bookForm.shelf_id}
                    onChange={(e) =>
                      setBookForm({ ...bookForm, shelf_id: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-[4px] border border-[#C6C0AA] bg-white"
                  >
                    {shelves.map((s) => (
                      <option key={s.id} value={s.id}>
                        Tầng {s.floor} • {s.shelf_code} — {s.zone_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  {modalMode === "CREATE" ? (
                    <>
                      <label className="font-semibold text-[#333] block mb-1">
                        Số bản sao nhập kho
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={bookForm.copies_count}
                        onChange={(e) =>
                          setBookForm({
                            ...bookForm,
                            copies_count: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-[4px] border border-[#C6C0AA]"
                      />
                    </>
                  ) : (
                    <>
                      <label className="font-semibold text-[#333] block mb-1">
                        Nhập thêm bản sao mới
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={bookForm.add_copies}
                        onChange={(e) =>
                          setBookForm({
                            ...bookForm,
                            add_copies: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 rounded-[4px] border border-[#C6C0AA]"
                      />
                    </>
                  )}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="font-semibold text-[#333]">
                    Mô tả / Tóm tắt nội dung sách (Tiếng Việt)
                  </label>
                  <button
                    type="button"
                    disabled={translatingModalSummary || !bookForm.title.trim()}
                    onClick={() => triggerAiTranslateInModal(bookForm)}
                    className="px-2.5 py-1 rounded-[3px] bg-[#EEF5F4] hover:bg-[#D8EAF6] disabled:opacity-50 text-[#2F5955] border border-[#BDD5D2] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {translatingModalSummary ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        AI đang dịch sang Tiếng Việt...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3" />
                        AI Dịch / Viết mô tả Tiếng Việt
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={bookForm.summary}
                  onChange={(e) =>
                    setBookForm({ ...bookForm, summary: e.target.value })
                  }
                  placeholder="Nhập mô tả (hoặc dán tiếng Anh, AI sẽ tự động dịch sang tiếng Việt khi lưu)..."
                  className="w-full p-3 rounded-[4px] border border-[#C6C0AA]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAE7DC]">
                <button
                  type="button"
                  onClick={() => setShowBookModal(false)}
                  className="px-4 py-2 rounded-[4px] border border-[#D4D0C4] text-[#444] font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold cursor-pointer"
                >
                  {modalMode === "CREATE"
                    ? "Thêm sách vào kho"
                    : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {confirmDeleteBook && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-[6px] max-w-md w-full p-6 shadow-2xl border border-[#C6C0AA] space-y-4">
            <h4 className="font-bold text-[#7E2821] text-base flex items-center gap-2">
              <Trash2 className="w-5 h-5" />
              Xác nhận xóa sách khỏi kho
            </h4>
            <p className="text-xs text-[#444] leading-relaxed">
              Bạn có chắc chắn muốn xóa đầu sách{" "}
              <strong>“{confirmDeleteBook.title}”</strong> ({confirmDeleteBook.total_copies}{" "}
              bản sao vật lý) khỏi hệ thống thư viện không? Thao tác này không thể hoàn tác.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteBook(null)}
                className="px-4 py-2 rounded-[4px] border border-[#D4D0C4] text-xs font-semibold text-[#444] cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-[4px] bg-[#7E2821] hover:bg-[#5C1B16] text-white text-xs font-semibold cursor-pointer"
              >
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
