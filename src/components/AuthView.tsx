"use client";

import React, { useState } from "react";
import { User } from "@/lib/types";
import {
  BookOpen,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  UserPlus,
} from "lucide-react";

interface AuthViewProps {
  portal?: "USER" | "ADMIN";
  onAuthenticated: (user: User) => void;
}

export default function AuthView({
  portal = "USER",
  onAuthenticated,
}: AuthViewProps) {
  const isAdminPortal = portal === "ADMIN";
  const [mode, setMode] = useState<"LOGIN" | "REGISTER">("LOGIN");

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LOGIN",
          identifier,
          password,
          expectedRole: isAdminPortal ? "LIBRARIAN" : "STUDENT",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại.");
      } else if (data.user) {
        onAuthenticated(data.user);
      }
    } catch (err) {
      setError(`Lỗi kết nối máy chủ: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REGISTER",
          fullName,
          email: regEmail,
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể đăng ký tài khoản.");
      } else if (data.user) {
        onAuthenticated(data.user);
      }
    } catch (err) {
      setError(`Lỗi kết nối: ${String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  // Dedicated Compact Admin Login Screen (/admin/login)
  if (isAdminPortal) {
    return (
      <div className="min-h-screen bg-[#F5F2E8] text-[#333333] flex flex-col justify-between">
        <header className="w-full py-5 border-b border-[#E2DEC9] bg-white">
          <div className="max-w-[460px] mx-auto px-4 flex items-center justify-between">
            <div className="flex items-baseline gap-1 select-none relative">
              <span className="font-sans font-extrabold tracking-tight text-xl text-[#477C78] relative">
                <span className="w-1.5 h-1.5 rounded-full bg-[#333333] absolute -top-1 left-3.5" />
                LIBRARY
              </span>
              <span className="font-library-serif tracking-[0.14em] text-[22px] text-[#333333] font-normal">
                MATE
              </span>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[#333333] text-white text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
              ADMIN PORTAL
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-8">
          <div className="max-w-[440px] w-full bg-white rounded-[6px] border border-[#CEC8B0] shadow-[0_2px_10px_rgba(0,0,0,0.07)] p-7 space-y-5">
            <div className="border-b border-[#EAE7DC] pb-3.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2F5955] uppercase tracking-wider mb-1">
                <ShieldCheck className="w-4 h-4 text-[#477C78]" />
                Cổng Quản Trị Viên
              </div>
              <h1 className="font-library-serif text-xl font-bold text-[#222222]">
                Đăng nhập Quản trị Thư viện
              </h1>
              <p className="text-xs text-[#666666] mt-1">
                Dành riêng cho Thủ thư & Quản trị viên quản lý kho sách, Kho Sách Thế Giới và quầy giao nhận QR.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-[4px] bg-[#FDF2F2] border border-[#E6B8B8] text-xs text-[#7E2821] font-medium">
                {error}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                  Email Quản trị hoặc Mã nhân sự
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@library.vn hoặc LIB-ADMIN"
                  className="w-full px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                  Mật khẩu Quản trị
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
                  />
                  <KeyRound className="w-4 h-4 text-[#999] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-[4px] bg-[#333333] hover:bg-[#111111] text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>Đăng nhập Quản trị viên</span>
              </button>
            </form>
          </div>
        </main>

        <footer className="py-4 text-center text-xs text-[#666666]">
          LibraryMate Admin — Khu vực Quản trị Hệ thống Thư viện
        </footer>
      </div>
    );
  }

  // Standard Reader Login / Register Screen (/login)
  return (
    <div className="min-h-screen bg-[#F5F2E8] text-[#333333] flex flex-col justify-between">
      <header className="w-full py-5 border-b border-[#E2DEC9] bg-white">
        <div className="max-w-[920px] mx-auto px-4 flex items-center justify-between">
          <div className="flex items-baseline gap-1 select-none relative">
            <span className="font-sans font-extrabold tracking-tight text-2xl text-[#477C78] relative">
              <span className="w-1.5 h-1.5 rounded-full bg-[#333333] absolute -top-1 left-4" />
              LIBRARY
            </span>
            <span className="font-library-serif tracking-[0.14em] text-[25px] text-[#333333] font-normal">
              MATE
            </span>
          </div>
          <span className="text-xs text-[#555555] hidden sm:inline">
            Cổng Thư viện Mở Đa Thể Loại & Trợ lý AI
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6">
        <div className="max-w-[900px] w-full bg-white rounded-[6px] border border-[#CEC8B0] shadow-[0_2px_8px_rgba(0,0,0,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
          {/* Left Column: Reader Value Prop */}
          <div className="md:col-span-5 bg-[#F8F7F3] border-b md:border-b-0 md:border-r border-[#E2DFD5] p-6 sm:p-8 flex flex-col justify-center gap-5">
            <div className="space-y-4">
              <h1 className="font-library-serif text-2xl font-bold text-[#222222] leading-snug">
                Mỗi cuốn sách, một hành trình tri thức mở
              </h1>
              <p className="text-xs text-[#555555] leading-relaxed">
                Đăng nhập để khám phá kho sách đa thể loại kèm ảnh bìa gốc, hỏi đáp cùng{" "}
                <strong>Google Gemini AI</strong>, xem báo cáo thống kê đọc sách cá nhân và đặt giữ sách trước bằng mã QR.
              </p>

              <div className="space-y-2.5 pt-1 text-xs text-[#333333]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#477C78] shrink-0" />
                  <span>Hàng chục thể loại: Văn học, Trinh thám, Tâm lý, Khoa học...</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#477C78] shrink-0" />
                  <span>Trợ lý Gemini AI tư vấn & đặt giữ sách QR 24h</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#477C78] shrink-0" />
                  <span>Theo dõi tiến độ mục tiêu đọc sách & xuất báo cáo</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Reader Login / Register Form */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-5">
            <div className="flex items-center justify-between border-b border-[#EAE7DC] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#222222]">
                  {mode === "REGISTER"
                    ? "Đăng ký Thẻ Bạn đọc Mới"
                    : "Đăng nhập Bạn đọc"}
                </h2>
                <p className="text-xs text-[#666666] mt-0.5">
                  {mode === "REGISTER"
                    ? "Tạo thẻ đọc miễn phí để đặt giữ sách và sử dụng Trợ lý AI"
                    : "Nhập Email hoặc Mã thẻ bạn đọc của bạn"}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode(mode === "LOGIN" ? "REGISTER" : "LOGIN");
                }}
                className="text-xs font-semibold text-[#477C78] hover:underline shrink-0 cursor-pointer"
              >
                {mode === "LOGIN" ? "Chưa có thẻ? Đăng ký" : "Đã có thẻ? Đăng nhập"}
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-[4px] bg-[#FDF2F2] border border-[#E6B8B8] text-xs text-[#7E2821] font-medium">
                {error}
              </div>
            )}

            {mode === "LOGIN" ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                    Email hoặc Mã thẻ bạn đọc
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Nhập email hoặc mã thẻ..."
                    className="w-full px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1.5">
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      className="w-full px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
                    />
                    <KeyRound className="w-4 h-4 text-[#999] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>Đăng nhập</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Họ và tên bạn đọc *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="VD: Phạm Hoàng Long"
                    className="w-full px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Địa chỉ Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="long.pham@email.com"
                    className="w-full px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#333333] mb-1">
                    Mật khẩu (tối thiểu 4 ký tự) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Tạo mật khẩu..."
                    className="w-full px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>Tạo Thẻ Bạn Đọc & Vào Thư Viện</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="py-5 text-center text-xs text-[#666666]">
        <div className="inline-flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-[#477C78]" />
          <span>LibraryMate Open Library — Nền tảng Thư viện Số & Trợ lý AI</span>
        </div>
      </footer>
    </div>
  );
}
