"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLibrary } from "./LibraryProvider";
import {
  BookOpen,
  Bot,
  ChevronDown,
  FileUp,
  Library,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  TrendingUp,
  User as UserIcon,
  X,
} from "lucide-react";

const SUGGESTED_KEYWORDS = [
  "Nhà Giả Kim",
  "Rừng Na Uy",
  "Trinh thám",
  "Dune",
  "Tâm lý",
  "Kinh doanh",
  "Khoa học",
];

function normalizeVi(str: string): string {
  return (str || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function ReaderShell({ children }: { children: React.ReactNode }) {
  const {
    authReady,
    currentUser,
    isAdmin,
    allBooks,
    myReservations,
    logoutUser,
  } = useLibrary();
  const router = useRouter();
  const pathname = usePathname();

  const [browseMenuOpen, setBrowseMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const browseRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!currentUser) {
      router.replace("/login");
    } else if (isAdmin) {
      router.replace("/admin");
    }
  }, [authReady, currentUser, isAdmin, router]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (browseRef.current && !browseRef.current.contains(e.target as Node)) {
        setBrowseMenuOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  if (!authReady || !currentUser || isAdmin) {
    return <div className="min-h-screen bg-white" />;
  }

  const activeReservationsCount = myReservations.filter(
    (r) => r.status === "PENDING_PICKUP"
  ).length;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    setSearchOpen(false);
    if (q) {
      router.push(`/?q=${encodeURIComponent(q)}`);
    } else {
      router.push("/");
    }
  };

  const applySuggestedKeyword = (kw: string) => {
    setSearchInput(kw);
    setSearchOpen(false);
    router.push(`/?q=${encodeURIComponent(kw)}`);
  };

  const trimmedQuery = searchInput.trim();
  const topTrendingBooks = [...allBooks]
    .sort((a, b) => (b.borrow_count || 0) - (a.borrow_count || 0))
    .slice(0, 5);

  const liveSuggestions = trimmedQuery
    ? allBooks
        .filter((b) => {
          const qRaw = trimmedQuery.normalize("NFC").toLowerCase();
          const qNorm = normalizeVi(trimmedQuery);
          return (
            b.title.normalize("NFC").toLowerCase().includes(qRaw) ||
            b.author.normalize("NFC").toLowerCase().includes(qRaw) ||
            normalizeVi(b.title).includes(qNorm) ||
            normalizeVi(b.author).includes(qNorm) ||
            normalizeVi(b.category).includes(qNorm)
          );
        })
        .slice(0, 6)
    : [];

  const handleLogout = async () => {
    logoutUser();
    try {
      await fetch("/api/auth?portal=USER", { method: "DELETE" });
    } catch {
      // Ignore
    }
    window.location.replace("/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#333333]">
      {/* Full-Width Open Library Header Bar */}
      <header className="w-full py-3.5 bg-[#F5F2E8] border-b border-[#E2DEC9] sticky top-0 z-40">
        <div className="w-full px-5 sm:px-8 lg:px-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-baseline gap-1 select-none relative"
            >
              <span className="font-sans font-extrabold tracking-tight text-xl text-[#477C78] relative">
                <span className="w-1.5 h-1.5 rounded-full bg-[#333333] absolute -top-1 left-3.5" />
                LIBRARY
              </span>
              <span className="font-library-serif tracking-[0.14em] text-[22px] text-[#333333] font-normal">
                MATE
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-5 text-[14px] text-[#333333]">
              <Link
                href="/my-books"
                className={`flex items-center gap-1.5 py-1 hover:text-[#2F5955] ${
                  pathname === "/my-books" ? "font-bold text-[#2F5955]" : ""
                }`}
              >
                <BookOpen className="w-4 h-4 text-[#666]" />
                <span>Tủ sách của tôi</span>
                {activeReservationsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#477C78] text-white text-[10px] font-bold">
                    {activeReservationsCount}
                  </span>
                )}
              </Link>

              <div className="relative" ref={browseRef}>
                <button
                  type="button"
                  onClick={() => setBrowseMenuOpen((o) => !o)}
                  className="flex items-center gap-1 py-1 hover:text-[#2F5955] cursor-pointer"
                >
                  <span>Khám phá</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#666]" />
                </button>

                {browseMenuOpen && (
                  <div className="absolute left-0 mt-2 w-64 bg-white rounded-[4px] shadow-lg border border-[#CCC6B0] py-1.5 z-50 text-xs">
                    <Link
                      href="/"
                      onClick={() => setBrowseMenuOpen(false)}
                      className="w-full px-4 py-2 text-left hover:bg-[#F4F2EA] flex items-center gap-2.5 text-[#333]"
                    >
                      <Library className="w-4 h-4 text-[#477C78]" />
                      Trang chủ Kệ sách ({allBooks.length} cuốn)
                    </Link>
                    <Link
                      href="/ai"
                      onClick={() => setBrowseMenuOpen(false)}
                      className="w-full px-4 py-2 text-left hover:bg-[#F4F2EA] flex items-center gap-2.5 text-[#333]"
                    >
                      <Bot className="w-4 h-4 text-[#477C78]" />
                      Trợ lý AI Tìm & Giữ sách
                    </Link>
                  </div>
                )}
              </div>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 flex-1 md:flex-initial justify-end">
            <div className="relative w-full sm:w-60 md:w-72" ref={searchRef}>
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center bg-white rounded-[4px] border border-[#C6C0AA] focus-within:border-[#477C78] h-9 w-full overflow-hidden shadow-2xs"
              >
                <input
                  type="text"
                  value={searchInput}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    setSearchOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSearchOpen(false);
                  }}
                  placeholder="Tìm tên sách, tác giả..."
                  className="flex-1 px-3 text-xs text-[#333] placeholder:text-[#888] focus:outline-none bg-transparent"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      if (pathname === "/") router.push("/");
                    }}
                    className="px-1.5 text-[#888] hover:text-[#333] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="submit"
                  aria-label="Tìm kiếm"
                  className="px-2.5 h-full text-[#666] hover:text-[#477C78] border-l border-[#EAE7DC] bg-[#FAF9F5] cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>

              {searchOpen && (
                <div className="absolute right-0 mt-1.5 w-full sm:w-[340px] bg-white rounded-[5px] shadow-xl border border-[#CCC6B0] z-50 overflow-hidden text-xs">
                  {!trimmedQuery ? (
                    <div className="p-3 space-y-3">
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-[#666] uppercase tracking-wide flex items-center gap-1">
                          <Search className="w-3 h-3 text-[#477C78]" />
                          Gợi ý từ khóa phổ biến
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {SUGGESTED_KEYWORDS.map((kw) => (
                            <button
                              key={kw}
                              type="button"
                              onClick={() => applySuggestedKeyword(kw)}
                              className="px-2.5 py-1 rounded-full bg-[#EEF5F4] hover:bg-[#DFECEA] border border-[#BDD5D2] text-[#2F5955] text-[11px] font-medium cursor-pointer transition"
                            >
                              {kw}
                            </button>
                          ))}
                        </div>
                      </div>

                      {topTrendingBooks.length > 0 && (
                        <div className="space-y-1 pt-2 border-t border-[#F0EEE6]">
                          <div className="text-[11px] font-semibold text-[#666] uppercase tracking-wide flex items-center gap-1 mb-1">
                            <TrendingUp className="w-3 h-3 text-[#477C78]" />
                            Sách đang được tìm & mượn nhiều
                          </div>
                          {topTrendingBooks.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                router.push(`/books/${b.id}`);
                              }}
                              className="w-full px-2 py-1.5 rounded-[4px] hover:bg-[#F5F9F8] text-left flex items-center justify-between gap-2 cursor-pointer transition"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-[#222] truncate">
                                  {b.title}
                                </div>
                                <div className="text-[11px] text-[#666] truncate">
                                  {b.author}
                                </div>
                              </div>
                              <span className="text-[10.5px] font-semibold text-[#2F5955] shrink-0">
                                {b.borrow_count} lượt
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="py-1.5">
                      {liveSuggestions.length > 0 ? (
                        <>
                          <div className="px-3 py-1 text-[11px] font-semibold text-[#666]">
                            Gợi ý nhanh trong kho sách
                          </div>
                          {liveSuggestions.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                router.push(`/books/${b.id}`);
                              }}
                              className="w-full px-3 py-2 hover:bg-[#F5F9F8] text-left flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-[#222] truncate">
                                  {b.title}
                                </div>
                                <div className="text-[11px] text-[#666] truncate">
                                  {b.author} • {b.category}
                                </div>
                              </div>
                              <span className="text-[10.5px] font-semibold text-[#477C78] shrink-0">
                                {b.circulating_available > 0
                                  ? `Còn ${b.circulating_available}`
                                  : "Hết bản"}
                              </span>
                            </button>
                          ))}
                        </>
                      ) : (
                        <div className="px-3 py-3 text-[#666] text-center">
                          Không có gợi ý khớp trực tiếp — nhấn Enter để tìm mở rộng.
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => applySuggestedKeyword(trimmedQuery)}
                        className="w-full px-3 py-2 mt-1 border-t border-[#F0EEE6] bg-[#FAF9F5] hover:bg-[#EEF5F4] text-[#2F5955] font-semibold text-left flex items-center gap-1.5 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Xem tất cả kết quả cho “{trimmedQuery}”
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <Link
              href="/ai"
              className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[4px] text-[13px] font-semibold shadow-2xs transition shrink-0 ${
                pathname === "/ai"
                  ? "bg-[#3A6663] text-white"
                  : "bg-[#477C78] hover:bg-[#3A6663] text-white"
              }`}
            >
              Trợ lý AI
            </Link>

            <Link
              href="/my-books"
              className="hidden lg:inline-flex items-center gap-1.5 px-3 h-9 rounded-[4px] bg-white/85 hover:bg-white border border-[#C6C0AA] text-xs font-semibold text-[#333] shrink-0"
              title="Xem Tủ sách & Báo cáo cá nhân"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#477C78]" />
              <span className="max-w-[120px] truncate">
                {currentUser.full_name}
              </span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 h-9 rounded-[4px] bg-white/70 hover:bg-[#FDF2F2] border border-[#C6C0AA] hover:border-[#E6B8B8] text-xs font-semibold text-[#555] hover:text-[#7E2821] shrink-0 cursor-pointer"
              title="Đăng xuất tài khoản"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Đăng xuất</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((m) => !m)}
              className="p-1.5 text-[#444] hover:text-[#000] cursor-pointer md:hidden"
              title="Menu điều hướng"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="w-full px-5 mt-2 md:hidden">
            <div className="bg-white rounded-[4px] border border-[#CEC8B0] p-3 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-2.5 py-1.5 rounded-[4px] bg-[#F8F7F3] border border-[#E0DDD1] font-semibold"
                >
                  📚 Kệ sách
                </Link>
                <Link
                  href="/ai"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-2.5 py-1.5 rounded-[4px] bg-[#F8F7F3] border border-[#E0DDD1] font-semibold"
                >
                  🤖 Trợ lý AI
                </Link>
                <Link
                  href="/my-books"
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-2.5 py-1.5 rounded-[4px] bg-[#F8F7F3] border border-[#E0DDD1] font-semibold"
                >
                  🎟️ Tủ sách ({activeReservationsCount})
                </Link>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="px-2.5 py-1.5 rounded-[4px] bg-[#FDF2F2] text-[#7E2821] border border-[#E6B8B8] font-semibold"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 w-full bg-white pb-10">
        <div className="w-full px-5 sm:px-8 lg:px-10 py-6 space-y-7">
          {children}
        </div>
      </main>

      {pathname !== "/ai" && (
        <Link
          href="/ai"
          className="fixed bottom-5 right-5 z-30 px-4 py-2.5 rounded-[5px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-xs shadow-lg border border-[#3A6663] flex items-center gap-2 transition"
        >
          <Bot className="w-4 h-4" />
          <span>Trợ lý LibraryMate AI</span>
        </Link>
      )}

      <footer className="py-5 text-xs text-[#555555] bg-[#FAF9F5] border-t border-[#E6E3D8]">
        <div className="w-full px-5 sm:px-8 lg:px-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <strong className="text-[#333333]">LibraryMate Open Library</strong>{" "}
            — Thư viện Mở Đa Lĩnh Vực & Trợ lý AI.
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:underline">
              Trang chủ
            </Link>
            <Link href="/ai" className="hover:underline">
              Trợ lý AI
            </Link>
            <Link href="/my-books" className="hover:underline">
              Tủ sách & Báo cáo
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="hover:underline cursor-pointer text-[#7E2821]"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { authReady, currentUser, isAdmin, logoutUser } = useLibrary();
  const router = useRouter();

  useEffect(() => {
    if (!authReady) return;
    if (!currentUser || !isAdmin) {
      router.replace("/admin/login");
    }
  }, [authReady, currentUser, isAdmin, router]);

  if (!authReady || !currentUser || !isAdmin) {
    return <div className="min-h-screen bg-white" />;
  }

  const handleLogout = async () => {
    logoutUser();
    try {
      await fetch("/api/auth?portal=ADMIN", { method: "DELETE" });
    } catch {
      // Ignore
    }
    window.location.replace("/admin/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#333333]">
      <header className="w-full py-3.5 bg-[#F5F2E8] border-b border-[#E2DEC9] sticky top-0 z-40">
        <div className="w-full px-5 sm:px-8 lg:px-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link
              href="/admin"
              className="flex items-baseline gap-1 select-none relative"
            >
              <span className="font-sans font-extrabold tracking-tight text-xl text-[#477C78] relative">
                <span className="w-1.5 h-1.5 rounded-full bg-[#333333] absolute -top-1 left-3.5" />
                LIBRARY
              </span>
              <span className="font-library-serif tracking-[0.14em] text-[22px] text-[#333333] font-normal">
                MATE
              </span>
            </Link>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#EEF5F4] border border-[#BDD5D2] text-xs font-bold text-[#2F5955]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#477C78]" />
              Hệ thống Quản trị Kho sách
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 h-9 rounded-[4px] bg-white border border-[#C6C0AA] text-xs font-semibold text-[#333]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#477C78]" />
              <span>
                {currentUser.full_name} ({currentUser.student_code})
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-[4px] bg-white hover:bg-[#FDF2F2] border border-[#C6C0AA] hover:border-[#E6B8B8] text-xs font-semibold text-[#555] hover:text-[#7E2821] cursor-pointer transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full bg-white pb-10">
        <div className="w-full px-5 sm:px-8 lg:px-10 py-6">{children}</div>
      </main>

      <footer className="py-4 text-xs text-[#555555] bg-[#FAF9F5] border-t border-[#E6E3D8]">
        <div className="w-full px-5 sm:px-8 lg:px-10 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong className="text-[#333333]">LibraryMate Admin</strong> — Cổng Quản trị Kho sách, Kho Sách Thế Giới & Nghiệp vụ QR.
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="hover:underline cursor-pointer text-[#7E2821] font-medium"
          >
            Đăng xuất
          </button>
        </div>
      </footer>
    </div>
  );
}
