import type { Metadata } from "next";
import { Be_Vietnam_Pro, Noto_Serif } from "next/font/google";
import { LibraryProvider } from "@/components/LibraryProvider";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-vi",
  display: "swap",
});

const notoSerif = Noto_Serif({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600", "700"],
  variable: "--font-serif-vi",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LibraryMate AI — Thư viện Mở Đa Thể Loại & Trợ lý AI",
  description:
    "Thư viện mở đa lĩnh vực tích hợp Trợ lý Gemini AI, định vị sơ đồ kệ sách 2D, đặt giữ sách bằng mã QR và đồng bộ Kho Sách Thế Giới.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="vi"
      className={`${beVietnamPro.variable} ${notoSerif.variable}`}
    >
      <body className="min-h-screen bg-white text-[#333333] antialiased selection:bg-[#477C78] selection:text-white">
        <LibraryProvider>{children}</LibraryProvider>
      </body>
    </html>
  );
}
