"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  Book,
  BorrowRecord,
  PersonalReadingStats,
  Reservation,
  Shelf,
  User,
  WaitlistEntry,
} from "@/lib/types";
import QrTicketModal from "./QrTicketModal";
import { CheckCircle2, ShieldAlert } from "lucide-react";

export interface ShelfWithStats extends Shelf {
  book_count: number;
  available_count: number;
}

interface LibraryContextValue {
  authReady: boolean;
  currentUser: User | null;
  isAdmin: boolean;
  allBooks: Book[];
  categories: string[];
  shelves: ShelfWithStats[];
  myReservations: Reservation[];
  myLoans: BorrowRecord[];
  myWaitlists: WaitlistEntry[];
  mySavedBooks: Book[];
  myStats: PersonalReadingStats | null;
  loginUser: (user: User) => void;
  logoutUser: () => void;
  refreshAll: () => Promise<void>;
  reserveBook: (
    book: Book,
    campus?: string,
    note?: string
  ) => Promise<boolean>;
  joinWaitlist: (book: Book) => Promise<boolean>;
  cancelReservation: (resId: string) => Promise<void>;
  renewLoan: (borrowId: string) => Promise<void>;
  toggleSaveBook: (bookId: string) => Promise<void>;
  openQrTicket: (res: Reservation & { qrDataUrl?: string }) => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

const READER_STORAGE_KEY = "librarymate_reader_user_v1";
const ADMIN_STORAGE_KEY = "librarymate_admin_user_v1";

function getPortalContext(): { portal: "ADMIN" | "USER"; storageKey: string } {
  if (
    typeof window !== "undefined" &&
    window.location.pathname.startsWith("/admin")
  ) {
    return { portal: "ADMIN", storageKey: ADMIN_STORAGE_KEY };
  }
  return { portal: "USER", storageKey: READER_STORAGE_KEY };
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [allBooks, setAllBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [shelves, setShelves] = useState<ShelfWithStats[]>([]);

  const [myReservations, setMyReservations] = useState<Reservation[]>([]);
  const [myLoans, setMyLoans] = useState<BorrowRecord[]>([]);
  const [myWaitlists, setMyWaitlists] = useState<WaitlistEntry[]>([]);
  const [mySavedBooks, setMySavedBooks] = useState<Book[]>([]);
  const [myStats, setMyStats] = useState<PersonalReadingStats | null>(null);

  const [activeQrTicket, setActiveQrTicket] = useState<
    (Reservation & { qrDataUrl?: string }) | null
  >(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  useEffect(() => {
    let active = true;
    const { portal, storageKey } = getPortalContext();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    (async () => {
      try {
        const res = await fetch(`/api/auth?portal=${portal}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (active && data.user && data.user.id) {
          setCurrentUser(data.user);
          sessionStorage.setItem(storageKey, JSON.stringify(data.user));
          return;
        }
        sessionStorage.removeItem(storageKey);
      } catch {
        try {
          const raw = sessionStorage.getItem(storageKey);
          if (active && raw) {
            const parsed = JSON.parse(raw) as User;
            if (parsed && parsed.id) setCurrentUser(parsed);
          }
        } catch {
          // Ignore
        }
      } finally {
        clearTimeout(timer);
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const showToast = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4200);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [shelfRes, bookRes, userRes] = await Promise.all([
        fetch("/api/shelves"),
        fetch("/api/books"),
        fetch(`/api/users?userId=${currentUser.id}`),
      ]);
      const shelfData = await shelfRes.json();
      const bookData = await bookRes.json();
      const userData = await userRes.json();

      if (shelfData.shelves) setShelves(shelfData.shelves);
      if (bookData.books) setAllBooks(bookData.books);
      if (bookData.categories) setCategories(bookData.categories);
      if (userData.dashboard) {
        setMyReservations(userData.dashboard.reservations || []);
        setMyLoans(userData.dashboard.loans || []);
        setMyWaitlists(userData.dashboard.waitlists || []);
        setMySavedBooks(userData.dashboard.savedBooks || []);
        setMyStats(userData.dashboard.stats || null);
      }
    } catch {
      // Ignore network error during refresh
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      refreshAll();
    }
  }, [currentUser, refreshAll]);

  const loginUser = useCallback(
    (user: User) => {
      const storageKey =
        user.role === "LIBRARIAN" ? ADMIN_STORAGE_KEY : READER_STORAGE_KEY;
      setCurrentUser(user);
      sessionStorage.setItem(storageKey, JSON.stringify(user));
      showToast(
        `Xin chào ${user.full_name}! Đã đăng nhập với quyền ${
          user.role === "LIBRARIAN" ? "Quản trị viên" : "Bạn đọc"
        }.`,
        "success"
      );
    },
    [showToast]
  );

  const logoutUser = useCallback(() => {
    const { portal, storageKey } = getPortalContext();
    sessionStorage.removeItem(storageKey);
    setCurrentUser(null);
    setActiveQrTicket(null);
    fetch(`/api/auth?portal=${portal}`, {
      method: "DELETE",
      keepalive: true,
    }).catch(() => {});
  }, []);

  const reserveBook = useCallback(
    async (book: Book, campus?: string, note?: string): Promise<boolean> => {
      if (!currentUser) return false;
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE",
          userId: currentUser.id,
          bookId: book.id,
          campus,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Không thể đặt giữ sách.", "error");
        return false;
      }
      setActiveQrTicket({ ...data.reservation, qrDataUrl: data.qrDataUrl });
      showToast(
        `Đã tạo phiếu giữ sách ${data.reservation.reservation_code} cho "${book.title}"!`,
        "success"
      );
      await refreshAll();
      return true;
    },
    [currentUser, refreshAll, showToast]
  );

  const joinWaitlist = useCallback(
    async (book: Book): Promise<boolean> => {
      if (!currentUser) return false;
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "JOIN_WAITLIST",
          userId: currentUser.id,
          bookId: book.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Không thể đăng ký danh sách chờ.", "error");
        return false;
      }
      showToast(
        `Đã ghi danh vị trí #${data.waitlist.position} trong hàng đợi cuốn "${book.title}"!`,
        "success"
      );
      await refreshAll();
      return true;
    },
    [currentUser, refreshAll, showToast]
  );

  const cancelReservation = useCallback(
    async (reservationId: string) => {
      if (!currentUser) return;
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CANCEL",
          reservationId,
          userId: currentUser.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Lỗi hủy phiếu giữ", "error");
        return;
      }
      showToast("Đã hủy phiếu giữ sách và mở khóa lại bản sao lên kệ.", "success");
      await refreshAll();
    },
    [currentUser, refreshAll, showToast]
  );

  const renewLoan = useCallback(
    async (borrowId: string) => {
      if (!currentUser) return;
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RENEW",
          borrowId,
          userId: currentUser.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Không thể gia hạn", "error");
        return;
      }
      showToast(
        `Gia hạn thành công! Hạn trả mới: ${new Date(
          data.newDueDate
        ).toLocaleDateString("vi-VN")}`,
        "success"
      );
      await refreshAll();
    },
    [currentUser, refreshAll, showToast]
  );

  const toggleSaveBook = useCallback(
    async (bookId: string) => {
      if (!currentUser) return;
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TOGGLE_SAVE",
          userId: currentUser.id,
          bookId,
        }),
      });
      const data = await res.json();
      showToast(
        data.saved
          ? "Đã lưu vào Tủ sách của tôi!"
          : "Đã xóa khỏi Tủ sách của tôi.",
        "success"
      );
      await refreshAll();
    },
    [currentUser, refreshAll, showToast]
  );

  return (
    <LibraryContext.Provider
      value={{
        authReady,
        currentUser,
        isAdmin: currentUser?.role === "LIBRARIAN",
        allBooks,
        categories,
        shelves,
        myReservations,
        myLoans,
        myWaitlists,
        mySavedBooks,
        myStats,
        loginUser,
        logoutUser,
        refreshAll,
        reserveBook,
        joinWaitlist,
        cancelReservation,
        renewLoan,
        toggleSaveBook,
        openQrTicket: (r) => setActiveQrTicket(r),
        showToast,
      }}
    >
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`px-4 py-3 rounded-[5px] shadow-lg border text-xs font-semibold flex items-center gap-2.5 ${
              toast.type === "error"
                ? "bg-[#7E2821] text-white border-[#5C1B16]"
                : "bg-[#222222] text-white border-[#444444]"
            }`}
          >
            {toast.type === "error" ? (
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {children}

      <QrTicketModal
        reservation={activeQrTicket}
        onClose={() => setActiveQrTicket(null)}
      />
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error("useLibrary must be used inside LibraryProvider");
  }
  return ctx;
}
