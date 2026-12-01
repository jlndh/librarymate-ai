"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Book,
  Reservation,
  User,
  WaitlistEntry,
} from "@/lib/types";
import { BookCoverArt } from "./BookCoverArt";
import {
  BellRing,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  QrCode,
  RotateCcw,
  Send,
  Sparkles,
  Terminal,
  User as UserIcon,
  X,
} from "lucide-react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: "gemini" | "local-agent";
  modelUsed?: string;
  books?: Book[];
  reservation?: Reservation & { qrDataUrl?: string };
  waitlist?: WaitlistEntry;
  toolTrace?: string[];
}

interface AiAssistantWorkspaceProps {
  currentUser: User;
  contextBook: Book | null;
  onClearContextBook: () => void;
  onSelectBook: (book: Book) => void;
  onReserveBookDirect: (book: Book) => Promise<void>;
  onJoinWaitlistDirect: (book: Book) => Promise<void>;
  onOpenQrModal: (res: Reservation & { qrDataUrl?: string }) => void;
  onDataMutated: () => void;
}

const QUICK_PROMPTS = [
  "Gợi ý tiểu thuyết trinh thám kịch tính để đọc cuối tuần",
  "Giữ giúp mình cuốn Nhà Giả Kim chiều mai qua lấy",
  "Tìm sách tâm lý chữa lành và rèn thói quen tốt",
  "Sách khoa học viễn tưởng Xứ Cát (Dune) còn không?",
  "Gợi ý sách thiếu nhi kinh điển ý nghĩa",
  "Giờ mở cửa thư viện và quy định giữ sách QR 24h?",
];

export default function AiAssistantWorkspace({
  currentUser,
  contextBook,
  onClearContextBook,
  onSelectBook,
  onReserveBookDirect,
  onJoinWaitlistDirect,
  onOpenQrModal,
  onDataMutated,
}: AiAssistantWorkspaceProps) {
  const createWelcomeMessage = (): ChatMessage => ({
    id: "welcome",
    role: "assistant",
    content: `Xin chào **${currentUser.full_name}**! Mình là **LibraryMate AI** — Trợ lý Thư viện Mở đa thể loại.\n\nBạn có thể trò chuyện với mình để:\n- **Tìm sách mọi lĩnh vực** (*Văn học, Trinh thám, Viễn tưởng, Thiếu nhi, Tâm lý, Kinh doanh, Lịch sử, Khoa học...*)\n- **Kiểm tra tình trạng, vị trí kệ & Đặt giữ sách 24h (nhận Mã QR)** ngay trong khung chat!`,
  });

  const chatStorageKey = `librarymate_ai_chat_${currentUser.id}`;
  const [messages, setMessages] = useState<ChatMessage[]>([
    createWelcomeMessage(),
  ]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [serverHasGemini, setServerHasGemini] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(chatStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // Ignore storage error
    } finally {
      setHistoryLoaded(true);
    }

    fetch("/api/ai/chat")
      .then((r) => r.json())
      .then((d) => {
        if (d.configured) setServerHasGemini(true);
      })
      .catch(() => {});
  }, [chatStorageKey]);

  useEffect(() => {
    if (!historyLoaded) return;
    try {
      localStorage.setItem(chatStorageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore quota error
    }
  }, [messages, historyLoaded, chatStorageKey]);

  const handleResetChat = () => {
    const fresh = [createWelcomeMessage()];
    setMessages(fresh);
    try {
      localStorage.removeItem(chatStorageKey);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const sendChatMessage = async (textToSend?: string) => {
    const msg = (textToSend ?? input).trim();
    if (!msg || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: msg,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setLoading(true);

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          history: historyPayload,
          userId: currentUser.id,
          contextBookId: contextBook?.id,
        }),
      });
      const data = await res.json();

      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.reply || data.error || "Không nhận được phản hồi.",
        engine: data.engine,
        modelUsed: data.modelUsed,
        books: data.books,
        reservation: data.reservation,
        waitlist: data.waitlist,
        toolTrace: data.toolTrace,
      };
      setMessages((prev) => [...prev, botMsg]);

      if (data.reservation || data.waitlist) {
        onDataMutated();
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Đã xảy ra lỗi kết nối: ${String(err)}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const renderFormattedText = (raw: string) => {
    return raw.split("\n").map((line, idx) => {
      const html = line
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>")
        .replace(
          /`(.+?)`/g,
          '<code class="px-1.5 py-0.5 rounded bg-[#F3F2EE] border border-[#E0DDD1] text-[#2F5955] font-mono text-xs">$1</code>'
        );
      return (
        <p
          key={idx}
          className={`${line.trim() === "" ? "h-2" : "leading-relaxed"}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    });
  };

  return (
    <div className="bg-white rounded-[5px] border border-[#E2DFD5] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-[#E2DFD5] bg-[#F8F7F3] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[4px] bg-[#477C78] text-white flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold text-[#222] text-base">
                Trợ lý Thư viện Mở LibraryMate AI
              </h2>
              {serverHasGemini ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  Google Gemini Đã Kết Nối
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#EAE7DC] text-[11px] font-medium text-[#555]">
                  Local Agent
                </span>
              )}
            </div>
            <p className="text-xs text-[#666]">
              Gợi ý sách mọi thể loại • Kiểm tra tình trạng sách • Đặt giữ QR trực tiếp
            </p>
          </div>
        </div>

        {messages.length > 1 && (
          <button
            type="button"
            onClick={handleResetChat}
            className="px-3 py-1.5 rounded-[4px] bg-white hover:bg-[#F3F2EE] border border-[#D4D0C4] text-xs font-semibold text-[#444] inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Hội thoại mới
          </button>
        )}
      </div>

      {contextBook && (
        <div className="px-5 py-2.5 bg-[#EEF5F4] border-b border-[#BDD5D2] flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-[#477C78] shrink-0" />
            <span className="text-[#234744] truncate">
              Đang xem tác phẩm: <strong>{contextBook.title}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                sendChatMessage(
                  `Tóm tắt nội dung và đánh giá cuốn sách "${contextBook.title}" của ${contextBook.author} giúp mình`
                )
              }
              className="px-2.5 py-1 rounded-[3px] bg-[#477C78] text-white font-semibold hover:bg-[#3A6663] cursor-pointer"
            >
              Tóm tắt nhanh
            </button>
            <button
              type="button"
              onClick={onClearContextBook}
              className="text-[#555] hover:text-[#111]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col h-[580px]">
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-[#FCFBF8]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-start gap-3 ${
                  m.role === "user" ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-[4px] flex items-center justify-center shrink-0 ${
                    m.role === "user"
                      ? "bg-[#477C78] text-white"
                      : "bg-[#F3F2EE] border border-[#D4D0C4] text-[#2F5955]"
                  }`}
                >
                  {m.role === "user" ? (
                    <UserIcon className="w-4 h-4" />
                  ) : (
                    <Bot className="w-4 h-4" />
                  )}
                </div>

                <div className="max-w-[85%] space-y-2.5">
                  {((m.toolTrace && m.toolTrace.length > 0) || m.engine === "gemini") && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.engine === "gemini" && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                          <Sparkles className="w-3 h-3" />
                          Gemini AI ({m.modelUsed || "Cloud"})
                        </span>
                      )}
                      {(m.toolTrace || []).map((t, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] bg-[#EEF5F4] border border-[#BDD5D2] text-[11px] font-medium text-[#2F5955]"
                        >
                          <Terminal className="w-3 h-3" />
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  <div
                    className={`px-4 py-3 rounded-[5px] text-sm space-y-1 ${
                      m.role === "user"
                        ? "bg-[#477C78] text-white"
                        : "bg-white border border-[#E2DFD5] text-[#333]"
                    }`}
                  >
                    {m.role === "user" ? (
                      <p>{m.content}</p>
                    ) : (
                      renderFormattedText(m.content)
                    )}
                  </div>

                  {m.reservation && (
                    <div className="p-4 rounded-[5px] bg-[#333333] text-white border border-[#555] max-w-md">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                            Phiếu Giữ Sách Điện Tử (24h)
                          </span>
                          <h4 className="font-bold text-base mt-0.5">
                            {m.reservation.reservation_code}
                          </h4>
                          <p className="text-xs text-[#DDD] line-clamp-1 mt-0.5">
                            {m.reservation.book_title}
                          </p>
                          <p className="text-[11px] text-[#BBB] mt-1">
                            📍 {m.reservation.shelf_label}
                          </p>
                        </div>
                        {m.reservation.qrDataUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.reservation.qrDataUrl}
                            alt="QR"
                            className="w-20 h-20 rounded-[4px] bg-white p-1 shrink-0"
                          />
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenQrModal(m.reservation!)}
                        className="mt-3 w-full py-2 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Mở Phiếu QR Nhận Sách
                      </button>
                    </div>
                  )}

                  {m.books && m.books.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {m.books.map((b) => (
                        <div
                          key={b.id}
                          className="p-3 rounded-[5px] bg-white border border-[#DEDAD0] flex flex-col justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="shrink-0">
                              <BookCoverArt
                                book={b}
                                size="xs"
                                onClick={() => onSelectBook(b)}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => onSelectBook(b)}
                                className="text-left font-bold text-xs text-[#222] hover:text-[#2F5955] line-clamp-2 cursor-pointer"
                              >
                                {b.title}
                              </button>
                              <p className="text-[11px] text-[#666] truncate">
                                {b.author}
                              </p>
                              <div className="mt-1">
                                {b.circulating_available > 0 ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Còn {b.circulating_available} bản •{" "}
                                    {b.primary_shelf_label?.split(" (")[0]}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700">
                                    <Clock className="w-3 h-3" />
                                    Hết bản mượn về
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 pt-1 border-t border-[#F0EEE6]">
                            {b.circulating_available > 0 ? (
                              <button
                                type="button"
                                onClick={() => onReserveBookDirect(b)}
                                className="flex-1 py-1.5 px-2.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] text-white font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                              >
                                Giữ sách
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onJoinWaitlistDirect(b)}
                                className="flex-1 py-1.5 px-2.5 rounded-[4px] bg-[#F3F2EE] hover:bg-[#E7E5DD] border border-[#D4D0C4] text-[#444] font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <BellRing className="w-3 h-3" />
                                Đặt chờ
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-[#666] pl-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#477C78]" />
                <span>Đang kiểm tra kho sách mở...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="p-4 bg-[#F8F7F3] border-t border-[#E2DFD5] space-y-2.5">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {QUICK_PROMPTS.map((qp, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => sendChatMessage(qp)}
                  className="shrink-0 px-3 py-1 rounded-[4px] bg-white hover:bg-[#EEF5F4] text-[#333] hover:text-[#2F5955] text-xs border border-[#DEDAD0] transition cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Nhập thể loại, tên sách cần tìm hoặc nhắn 'Giữ giúp mình cuốn...' "
                className="flex-1 px-3.5 py-2.5 rounded-[4px] border border-[#C6C0AA] focus:outline-none focus:border-[#477C78] text-sm bg-white"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-5 py-2.5 rounded-[4px] bg-[#477C78] hover:bg-[#3A6663] disabled:opacity-50 text-white font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Gửi</span>
              </button>
            </form>
          </div>
        </div>
    </div>
  );
}
