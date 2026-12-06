import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import QRCode from "qrcode";
import {
  createReservation,
  getBookById,
  getUserById,
  getUserDashboard,
  joinWaitlist,
  logAiTrace,
  normalizeText,
  searchBooks,
} from "./db";
import { applyOutputGuardrails, checkInputGuardrails } from "./guardrails";
import { RagChunk, retrieveRagChunks } from "./rag";
import { LIBRARY_POLICIES } from "./seed-data";
import {
  Book,
  Reservation,
  SyllabusRecommendation,
  WaitlistEntry,
} from "./types";

export interface AIResponsePayload {
  reply: string;
  engine: "gemini" | "local-agent";
  modelUsed?: string;
  books?: Book[];
  reservation?: Reservation & { qrDataUrl?: string };
  waitlist?: WaitlistEntry;
  toolTrace?: string[];
  ragSources?: string[];
  latencyMs?: number;
  guardrailStatus?: string;
}

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
];

function readEnvVarFromFiles(varName: string): string {
  const envVal = process.env[varName];
  if (envVal && envVal.trim()) {
    return envVal.trim();
  }
  const regex = new RegExp(`^\\s*${varName}\\s*=\\s*([^\\r\\n#]+)`, "m");
  // Dynamically check .env.local or .env.example so hot edits work without restarting dev server
  for (const fname of [".env.local", ".env", ".env.example"]) {
    try {
      const p = path.join(process.cwd(), fname);
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, "utf8");
        const m = content.match(regex);
        if (m && m[1].trim()) {
          return m[1].trim().replace(/^["']|["']$/g, "");
        }
      }
    } catch {
      // Ignore file read errors
    }
  }
  return "";
}

export function resolveGeminiApiKeys(customApiKey?: string): string[] {
  const candidates = [
    customApiKey?.trim() || "",
    readEnvVarFromFiles("GEMINI_API_KEY"),
    readEnvVarFromFiles("GEMINI_API_KEY_FALLBACK"),
  ].filter(Boolean);

  return Array.from(new Set(candidates));
}

export function resolveGeminiApiKey(customApiKey?: string): string {
  return resolveGeminiApiKeys(customApiKey)[0] || "";
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({ apiKey });
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = String(err).toUpperCase();
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("QUOTA") ||
    msg.includes("503") ||
    msg.includes("404") ||
    msg.includes("403") ||
    msg.includes("401") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("NOT_FOUND") ||
    msg.includes("API_KEY_INVALID") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("EXPIRED")
  );
}

async function generateWithModelFallback(
  apiKeys: string[],
  requestParams: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">
) {
  let lastErr: unknown;
  for (const apiKey of apiKeys) {
    const ai = createGeminiClient(apiKey);
    for (const modelName of GEMINI_MODELS) {
      try {
        const res = await ai.models.generateContent({
          ...requestParams,
          model: modelName,
        });
        return { res, modelUsed: modelName };
      } catch (err) {
        lastErr = err;
        if (isRetryableGeminiError(err)) {
          continue;
        }
        throw err;
      }
    }
  }
  throw lastErr;
}

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: "get_top_borrowed_books",
    description:
      "Lấy danh sách các cuốn sách được mượn nhiều nhất (thịnh hành nhất) tại thư viện, sắp xếp chính xác theo số lượt mượn (borrow_count) từ cao xuống thấp. Dùng tool này khi người dùng hỏi top sách mượn nhiều nhất, sách thịnh hành, sách hot nhất.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.NUMBER,
          description: "Số lượng sách muốn lấy (mặc định 5, tối đa 10)",
        },
        category: {
          type: Type.STRING,
          description: "Lọc theo thể loại nếu người dùng chỉ định (tùy chọn)",
        },
      },
    },
  },
  {
    name: "search_library_books",
    description:
      "Tìm kiếm sách trong kho thư viện mở đa thể loại (Văn học, Trinh thám, Viễn tưởng, Thiếu nhi, Tâm lý, Kinh doanh, Lịch sử, Khoa học & Công nghệ). Trả về số lượng bản sao còn sẵn và vị trí kệ 2D.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            "Từ khóa tìm kiếm (nhan đề sách, tác giả, thể loại như trinh thám, tâm lý, văn học...)",
        },
        availableOnly: {
          type: Type.BOOLEAN,
          description: "Chỉ lọc những sách còn bản sao cho mượn về nhà",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "reserve_book_for_reader",
    description:
      "Đăng ký giữ trước 1 cuốn sách trong 24 giờ cho độc giả hiện tại và tạo mã QR nhận sách tại quầy.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        bookId: {
          type: Type.STRING,
          description: "ID của cuốn sách cần giữ (ví dụ bk-01, bk-09...)",
        },
        campus: {
          type: Type.STRING,
          description: "Chi nhánh thư viện muốn nhận (tùy chọn)",
        },
        note: {
          type: Type.STRING,
          description: "Ghi chú thời gian qua lấy sách (tùy chọn)",
        },
      },
      required: ["bookId"],
    },
  },
  {
    name: "join_book_waitlist",
    description:
      "Đăng ký vào danh sách chờ (Waitlist) khi sách đã hết bản sao cho mượn về nhà.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        bookId: {
          type: Type.STRING,
          description: "ID của cuốn sách cần đăng ký danh sách chờ",
        },
      },
      required: ["bookId"],
    },
  },
  {
    name: "get_reader_library_status",
    description:
      "Kiểm tra danh sách phiếu giữ sách đang chờ nhận, sách đang mượn và hạn trả của độc giả hiện tại.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_library_policies",
    description:
      "Tra cứu quy định thư viện mở: giờ mở cửa, quy định giữ sách QR 24h, số sách tối đa được mượn và gia hạn online.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

export async function runLibraryMateChat(params: {
  message: string;
  history?: { role: "user" | "assistant"; content: string }[];
  userId: string;
  contextBookId?: string;
  customApiKey?: string;
}): Promise<AIResponsePayload> {
  const startedAt = Date.now();

  // 1. Input Guardrails (Prompt Injection, Secret Exfiltration, SQLi, Length)
  const guard = checkInputGuardrails(params.message);
  if (!guard.allowed) {
    const latencyMs = Date.now() - startedAt;
    const status = `BLOCKED:${guard.category || "POLICY"}`;
    logAiTrace({
      userId: params.userId,
      query: params.message,
      engine: "guardrail",
      modelUsed: "input-guardrail",
      toolsCalled: [],
      ragSources: [],
      guardrailStatus: status,
      latencyMs,
    });
    return {
      reply: guard.safeReply || "Yêu cầu không hợp lệ.",
      engine: "local-agent",
      modelUsed: "guardrail",
      toolTrace: [`🛡️ Guardrail chặn: ${guard.category}`],
      ragSources: [],
      latencyMs,
      guardrailStatus: status,
    };
  }

  // 2. Hybrid RAG Retrieval (Chunked Library Knowledge Base + Dynamic Book Summaries)
  const ragChunks = retrieveRagChunks(params.message, 3);
  const ragSources = ragChunks.map((c) => `${c.id}: ${c.source}`);

  const apiKeys = resolveGeminiApiKeys(params.customApiKey);
  const user = getUserById(params.userId);
  const contextBook = params.contextBookId
    ? getBookById(params.contextBookId)
    : null;

  if (apiKeys.length > 0) {
    try {
      const gemRes = await runWithGemini({
        apiKeys,
        message: params.message,
        history: params.history || [],
        userId: params.userId,
        userName: user?.full_name || "Bạn đọc",
        userMajor: user?.major || "",
        contextBook,
        ragChunks,
      });

      const outGuard = applyOutputGuardrails(gemRes.payload.reply);
      const latencyMs = Date.now() - startedAt;
      const guardrailStatus = outGuard.redacted ? "REDACTED_OUTPUT" : "PASS";
      const combinedTrace = [
        ...(ragChunks.length > 0
          ? [`📚 RAG (${ragChunks.map((c) => c.id).join(", ")})`]
          : []),
        ...(gemRes.payload.toolTrace || []),
      ];

      logAiTrace({
        userId: params.userId,
        query: params.message,
        engine: "gemini",
        modelUsed: gemRes.payload.modelUsed,
        toolsCalled: gemRes.payload.toolTrace || [],
        ragSources,
        guardrailStatus,
        latencyMs,
        promptTokens: gemRes.promptTokens,
        outputTokens: gemRes.outputTokens,
      });

      return {
        ...gemRes.payload,
        reply: outGuard.text,
        toolTrace: combinedTrace,
        ragSources,
        latencyMs,
        guardrailStatus,
      };
    } catch (err) {
      console.warn("Gemini fallback to local agent:", err);
    }
  }

  const localRes = await runLocalAgent({
    message: params.message,
    userId: params.userId,
    userName: user?.full_name || "bạn",
    contextBook,
  });
  const outGuard = applyOutputGuardrails(localRes.reply);
  const latencyMs = Date.now() - startedAt;

  logAiTrace({
    userId: params.userId,
    query: params.message,
    engine: "local-agent",
    modelUsed: "local-smart-agent",
    toolsCalled: localRes.toolTrace || [],
    ragSources,
    guardrailStatus: outGuard.redacted ? "REDACTED_OUTPUT" : "PASS",
    latencyMs,
  });

  return {
    ...localRes,
    reply: outGuard.text,
    ragSources,
    latencyMs,
    guardrailStatus: outGuard.redacted ? "REDACTED_OUTPUT" : "PASS",
  };
}

async function runWithGemini(params: {
  apiKeys: string[];
  message: string;
  history: { role: "user" | "assistant"; content: string }[];
  userId: string;
  userName: string;
  userMajor: string;
  contextBook: Book | null;
  ragChunks: RagChunk[];
}): Promise<{
  payload: AIResponsePayload;
  promptTokens: number;
  outputTokens: number;
}> {

  const systemInstruction = `Bạn là LibraryMate AI — Trợ lý Thư viện Mở đa lĩnh vực (Văn học, Trinh thám, Khoa học Viễn tưởng, Thiếu nhi, Tâm lý - Kỹ năng sống, Kinh doanh, Lịch sử - Tiểu sử, Khoa học & Công nghệ).
Độc giả đang trò chuyện: ${params.userName} (${params.userMajor}).
${
  params.contextBook
    ? `NGỮ CẢNH SÁCH ĐANG MỞ HIỆN TẠI (ƯU TIÊN TUYỆT ĐỐI): Độc giả đang xem cuốn sách "${params.contextBook.title}" (ID: ${params.contextBook.id}, Tác giả: ${params.contextBook.author}, Thể loại: ${params.contextBook.category}, Lượt mượn: ${params.contextBook.borrow_count}, Bản cho mượn còn sẵn: ${params.contextBook.circulating_available}, Vị trí: ${params.contextBook.primary_shelf_label}, Mô tả: ${params.contextBook.summary}). Khi độc giả nhắc tới "cuốn sách này", "cuốn này", "tác phẩm này" hoặc bấm tóm tắt nhanh, BẮT BUỘC phải trả lời về đúng cuốn "${params.contextBook.title}", TUYỆT ĐỐI KHÔNG nhầm sang cuốn sách nào đã nhắc ở các tin nhắn cũ trước đó.`
    : ""
}
Nguyên tắc:
1. Khi độc giả hỏi về "sách được mượn nhiều nhất", "top sách thịnh hành", "sách hot nhất", hãy LUÔN gọi tool get_top_borrowed_books và trình bày ĐÚNG thứ tự cùng con số lượt mượn (borrow_count) thực tế.
2. Với các câu hỏi tìm kiếm sách theo tên/tác giả/thể loại hoặc hỏi "thư viện có cuốn ... không", BẮT BUỘC luôn gọi tool search_library_books với ĐÚNG tên sách độc giả hỏi (ví dụ: "Trại Súc Vật") để vừa kiểm tra tồn kho thực tế, vừa tự động ghi nhận nhu cầu sách thiếu vào AI Demand Insights cho Thủ thư.
3. Khi độc giả yêu cầu đặt giữ sách ("giữ giúp mình cuốn...", "đặt giữ cuốn này"), hãy tìm ID sách rồi gọi reserve_book_for_reader ngay để sinh mã QR.
4. Nếu sách hết bản mượn (circulating_available = 0), thông báo ngày dự kiến trả (nearest_due_date), đề xuất Đặt chờ (Waitlist) hoặc gợi ý cuốn sách cùng thể loại đang còn sẵn.
5. Trả lời tự nhiên, ấm áp bằng tiếng Việt có Markdown rõ ràng, nêu rõ số lượt mượn và vị trí kệ sách.
${
  params.ragChunks.length > 0
    ? `\nNGỮ CẢNH TRI THỨC RAG TRUY XUẤT TỪ KHO THƯ VIỆN (ưu tiên trích dẫn chính xác số liệu):\n${params.ragChunks
        .map((c) => `- [${c.id} | ${c.source}]: ${c.content}`)
        .join("\n")}`
    : ""
}`;

  const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];
  for (const h of params.history.slice(-6)) {
    contents.push({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    });
  }
  const currentUserText = params.contextBook
    ? `[Độc giả đang xem sách: "${params.contextBook.title}" - ${params.contextBook.author} (ID: ${params.contextBook.id})]\n${params.message}`
    : params.message;
  contents.push({ role: "user", parts: [{ text: currentUserText }] });

  const foundBooksMap = new Map<string, Book>();
  let createdReservation: (Reservation & { qrDataUrl?: string }) | undefined;
  let joinedWaitlist: WaitlistEntry | undefined;
  const toolTrace: string[] = [];
  let activeModelUsed = GEMINI_MODELS[0];
  let promptTokens = 0;
  let outputTokens = 0;

  for (let step = 0; step < 4; step++) {
    const { res: response, modelUsed } = await generateWithModelFallback(
      params.apiKeys,
      {
        contents: contents as never,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: toolDeclarations }],
        temperature: 0.3,
      },
    });
    activeModelUsed = modelUsed;
    const usage = response.usageMetadata as
      | { promptTokenCount?: number; candidatesTokenCount?: number }
      | undefined;
    promptTokens += Number(usage?.promptTokenCount || 0);
    outputTokens += Number(usage?.candidatesTokenCount || 0);

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      return {
        payload: {
          reply:
            response.text ||
            "Mình đã kiểm tra kệ sách cho bạn. Mời bạn xem các ấn phẩm bên dưới nhé!",
          engine: "gemini",
          modelUsed: activeModelUsed,
          books: Array.from(foundBooksMap.values()).slice(0, 6),
          reservation: createdReservation,
          waitlist: joinedWaitlist,
          toolTrace,
        },
        promptTokens,
        outputTokens,
      };
    }

    const modelParts = response.candidates?.[0]?.content?.parts || [];
    contents.push({
      role: "model",
      parts: modelParts as Array<Record<string, unknown>>,
    });

    const responseParts: Array<Record<string, unknown>> = [];

    for (const call of calls) {
      const args = (call.args || {}) as Record<string, unknown>;
      let resultObj: unknown = {};

      if (call.name === "get_top_borrowed_books") {
        const lim = Math.min(10, Math.max(1, Number(args.limit || 5)));
        const cat = args.category ? String(args.category) : undefined;
        toolTrace.push(
          `Thống kê Top ${lim} sách mượn nhiều nhất${cat ? ` (${cat})` : ""}`
        );
        const all = searchBooks({
          category: cat || "ALL",
          logSource: "NONE",
        });
        const top = [...all]
          .sort((a, b) => b.borrow_count - a.borrow_count || b.rating - a.rating)
          .slice(0, lim);
        top.forEach((b) => foundBooksMap.set(b.id, b));
        resultObj = top.map((b, i) => ({
          rank: i + 1,
          id: b.id,
          title: b.title,
          author: b.author,
          category: b.category,
          borrow_count: b.borrow_count,
          rating: b.rating,
          circulating_available: b.circulating_available,
          shelf: b.primary_shelf_label,
        }));
      } else if (call.name === "search_library_books") {
        const q = String(args.query || "");
        toolTrace.push(`Tra cứu kho sách: "${q}"`);
        const matches = searchBooks({
          query: q,
          availableOnly: Boolean(args.availableOnly),
          logSource: "AI_CHAT",
          userId: params.userId,
        }).slice(0, 5);
        matches.forEach((b) => foundBooksMap.set(b.id, b));
        resultObj = matches.map((b) => ({
          id: b.id,
          title: b.title,
          author: b.author,
          category: b.category,
          borrow_count: b.borrow_count,
          rating: b.rating,
          circulating_available: b.circulating_available,
          reference_available: b.reference_available,
          nearest_due_date: b.nearest_due_date,
          shelf: b.primary_shelf_label,
          summary: b.summary,
        }));
      } else if (call.name === "reserve_book_for_reader") {
        const bookId = String(args.bookId || "");
        toolTrace.push(`Tạo phiếu giữ sách (${bookId})`);
        const res = createReservation({
          userId: params.userId,
          bookId,
          campus: args.campus ? String(args.campus) : undefined,
          note: args.note ? String(args.note) : "Đặt giữ qua LibraryMate AI",
        });
        if (res.ok && res.reservation) {
          const qrDataUrl = await QRCode.toDataURL(res.reservation.qr_token, {
            width: 220,
            margin: 1,
            color: { dark: "#222222", light: "#FFFFFF" },
          });
          createdReservation = { ...res.reservation, qrDataUrl };
        }
        resultObj = res;
      } else if (call.name === "join_book_waitlist") {
        const bookId = String(args.bookId || "");
        toolTrace.push(`Đăng ký danh sách chờ (${bookId})`);
        const res = joinWaitlist(params.userId, bookId);
        if (res.ok && res.waitlist) joinedWaitlist = res.waitlist;
        resultObj = res;
      } else if (call.name === "get_reader_library_status") {
        toolTrace.push("Kiểm tra hồ sơ mượn & phiếu giữ cá nhân");
        resultObj = getUserDashboard(params.userId);
      } else if (call.name === "get_library_policies") {
        toolTrace.push("Tra cứu quy định thư viện mở (RAG)");
        resultObj = LIBRARY_POLICIES;
      }

      responseParts.push({
        functionResponse: {
          name: call.name,
          response: { result: resultObj },
        },
      });
    }

    contents.push({ role: "user", parts: responseParts });
  }

  return {
    payload: {
      reply: "Mình đã xử lý xong yêu cầu của bạn.",
      engine: "gemini",
      modelUsed: activeModelUsed,
      books: Array.from(foundBooksMap.values()).slice(0, 4),
      reservation: createdReservation,
      waitlist: joinedWaitlist,
      toolTrace,
    },
    promptTokens,
    outputTokens,
  };
}

async function runLocalAgent(params: {
  message: string;
  userId: string;
  userName: string;
  contextBook: Book | null;
}): Promise<AIResponsePayload> {
  const msg = params.message.trim();
  const norm = normalizeText(msg);
  const toolTrace: string[] = [];

  if (
    norm.includes("gio mo cua") ||
    norm.includes("mo cua") ||
    norm.includes("noi quy") ||
    norm.includes("quy dinh") ||
    norm.includes("qua han") ||
    norm.includes("muon toi da")
  ) {
    toolTrace.push("Tra cứu Quy định Thư viện Mở (RAG)");
    const policyLines = LIBRARY_POLICIES.map(
      (p) => `- **${p.topic}:** ${p.content}`
    ).join("\n");
    return {
      reply: `Chào **${params.userName}**, dưới đây là thông tin hoạt động của Hệ thống Thư viện Mở:\n\n${policyLines}\n\nBạn muốn mình tìm sách theo thể loại nào hay đặt giữ trước cuốn nào không?`,
      engine: "local-agent",
      toolTrace,
    };
  }

  if (
    norm.includes("sach dang muon") ||
    norm.includes("phieu giu cua toi") ||
    norm.includes("phieu giu cua minh") ||
    norm.includes("han tra") ||
    norm.includes("tai khoan cua minh")
  ) {
    toolTrace.push("Truy vấn thẻ độc giả & lịch sử mượn");
    const dash = getUserDashboard(params.userId);
    const activeRes = dash.reservations.filter(
      (r) => r.status === "PENDING_PICKUP"
    );
    const activeLoans = dash.loans.filter((l) => l.status === "BORROWED");

    let reply = `Thông tin thẻ bạn đọc của **${params.userName}**:\n\n`;
    reply += `- **Phiếu giữ sách đang chờ nhận:** ${activeRes.length}/3 cuốn${
      activeRes.length > 0
        ? ` (${activeRes.map((r) => `*${r.book_title}* — Mã \`${r.reservation_code}\``).join(", ")})`
        : ""
    }.\n`;
    reply += `- **Sách đang mượn về nhà:** ${activeLoans.length}/5 cuốn${
      activeLoans.length > 0
        ? ` (${activeLoans
            .map(
              (l) =>
                `*${l.book_title}* — Hạn trả: **${new Date(
                  l.due_date
                ).toLocaleDateString("vi-VN")}**`
            )
            .join(", ")})`
        : ""
    }.`;

    return {
      reply,
      engine: "local-agent",
      toolTrace,
    };
  }

  const wantsReserve =
    norm.includes("giu giup") ||
    norm.includes("dat giu") ||
    norm.includes("giu cuon") ||
    norm.includes("giu sach") ||
    norm.includes("giu cho minh") ||
    norm.includes("dang ky giu");

  const wantsWaitlist =
    norm.includes("danh sach cho") ||
    norm.includes("dat cho") ||
    norm.includes("waitlist") ||
    norm.includes("bao khi co sach");

  const cleanedQuery = msg
    .replace(
      /giữ giúp mình|đặt giữ giúp mình|đặt giữ|giữ cuốn|giữ sách|kiểm tra giúp mình|gợi ý giúp mình|gợi ý|còn không|nếu còn thì|chiều mai qua lấy|cuối tuần đọc|nhé|ạ/gi,
      " "
    )
    .trim();

  if (
    params.contextBook &&
    (norm.includes("cuon nay") ||
      norm.includes("sach nay") ||
      norm.includes("tom tat"))
  ) {
    const b = getBookById(params.contextBook.id)!;
    if (wantsReserve) {
      toolTrace.push(`Tạo phiếu giữ sách cho "${b.title}"`);
      const res = createReservation({
        userId: params.userId,
        bookId: b.id,
        note: "Đặt giữ nhanh qua Trợ lý LibraryMate AI",
      });
      if (res.ok && res.reservation) {
        const qrDataUrl = await QRCode.toDataURL(res.reservation.qr_token, {
          width: 220,
          margin: 1,
          color: { dark: "#222222", light: "#FFFFFF" },
        });
        return {
          reply: `Đã khóa giữ thành công cuốn **${b.title}** cho bạn!\n\n- **Mã phiếu:** \`${res.reservation.reservation_code}\`\n- **Vị trí kệ:** ${res.reservation.shelf_label}\n- **Hiệu lực giữ:** 24 giờ.\n\nBạn xuất trình **Mã QR** bên dưới tại quầy để nhận sách nhé!`,
          engine: "local-agent",
          reservation: { ...res.reservation, qrDataUrl },
          toolTrace,
        };
      }
      return {
        reply: `Chưa thể tạo phiếu giữ cho **${b.title}**: ${res.error}`,
        engine: "local-agent",
        books: [b],
        toolTrace,
      };
    }

    toolTrace.push(`Tóm tắt nội dung & kiểm tra kệ "${b.title}"`);
    return {
      reply: `**Giới thiệu tác phẩm — ${b.title}** (*${b.author}* • Thể loại: *${b.category}*):\n\n${b.summary}\n\n**Tình trạng tại kệ:** Còn **${b.circulating_available}** bản cho mượn về nhà tại **${b.primary_shelf_label}**.`,
      engine: "local-agent",
      books: [b],
      toolTrace,
    };
  }

  const searchTerm = cleanedQuery.length >= 2 ? cleanedQuery : msg;
  toolTrace.push(`Tra cứu kho sách đa thể loại: "${searchTerm}"`);
  let matchedBooks = searchBooks({
    query: searchTerm,
    logSource: "AI_CHAT",
    userId: params.userId,
  });

  if (matchedBooks.length === 0 && cleanedQuery !== msg) {
    matchedBooks = searchBooks({ query: msg, logSource: "NONE" });
  }

  if (matchedBooks.length === 0) {
    const suggestions = searchBooks({ availableOnly: true }).slice(0, 4);
    return {
      reply: `Hiện trên kệ địa phương chưa có cuốn sách khớp chính xác với *"${msg}"*. Bạn có thể bấm nút **"Kho Thế giới"** trên thanh Header để tìm trực tiếp từ **Open Library & Google Books** và nhập ngay về kệ!\n\nNgoài ra, dưới đây là một số tác phẩm nổi bật đang **sẵn sàng cho mượn ngay**:`,
      engine: "local-agent",
      books: suggestions,
      toolTrace,
    };
  }

  const topBook = matchedBooks[0];

  if (wantsWaitlist) {
    toolTrace.push(`Đăng ký hàng đợi cho "${topBook.title}"`);
    const wl = joinWaitlist(params.userId, topBook.id);
    if (wl.ok && wl.waitlist) {
      return {
        reply: `Đã ghi tên bạn vào **Danh sách chờ (Waitlist)** vị trí **#${wl.waitlist.position}** cho cuốn **${topBook.title}**. Ngay khi sách được trả lại quầy, hệ thống sẽ báo ưu tiên cho bạn!`,
        engine: "local-agent",
        waitlist: wl.waitlist,
        books: matchedBooks.slice(0, 2),
        toolTrace,
      };
    }
  }

  if (wantsReserve) {
    if (topBook.circulating_available > 0) {
      toolTrace.push(`Khóa giữ sách 24h: "${topBook.title}"`);
      const res = createReservation({
        userId: params.userId,
        bookId: topBook.id,
        note: "Đặt giữ trực tiếp qua hội thoại LibraryMate AI",
      });
      if (res.ok && res.reservation) {
        const qrDataUrl = await QRCode.toDataURL(res.reservation.qr_token, {
          width: 220,
          margin: 1,
          color: { dark: "#222222", light: "#FFFFFF" },
        });
        return {
          reply: `Tuyệt vời! Cuốn **${topBook.title}** đang còn sẵn trên kệ và mình đã **tạo phiếu giữ sách 24h** ngay cho **${params.userName}**:\n\n- **Mã phiếu giữ:** \`${res.reservation.reservation_code}\`\n- **Vị trí kệ:** ${res.reservation.shelf_label}\n- **Hạn cuối nhận sách:** ${new Date(
            res.reservation.expires_at
          ).toLocaleString("vi-VN")}`,
          engine: "local-agent",
          reservation: { ...res.reservation, qrDataUrl },
          books: [topBook],
          toolTrace,
        };
      } else {
        return {
          reply: `Mình tìm thấy **${topBook.title}**, nhưng chưa thể đặt giữ thêm: *${res.error}*`,
          engine: "local-agent",
          books: [topBook],
          toolTrace,
        };
      }
    } else {
      const altBooks = searchBooks({
        category: topBook.category,
        availableOnly: true,
      }).filter((b) => b.id !== topBook.id);
      const dueStr = topBook.nearest_due_date
        ? new Date(topBook.nearest_due_date).toLocaleDateString("vi-VN")
        : "sớm nhất";
      return {
        reply: `Cuốn **${topBook.title}** hiện đang được bạn đọc khác mượn hết bản mang về (dự kiến trả ngày **${dueStr}**). Bạn có thể bấm **"Đặt chờ"** ngay bên dưới, hoặc tham khảo các tác phẩm cùng kệ **${topBook.category}** đang còn sẵn nhé!`,
        engine: "local-agent",
        books: [topBook, ...altBooks.slice(0, 3)],
        toolTrace,
      };
    }
  }

  const topList = matchedBooks.slice(0, 4);
  const bulletSummary = topList
    .map((b) => {
      const stockText =
        b.circulating_available > 0
          ? `✅ **Còn ${b.circulating_available} bản mượn** tại **${b.primary_shelf_label}**`
          : `⏳ **Tạm hết bản mượn về** (${
              b.reference_available > 0
                ? `còn ${b.reference_available} bản đọc tại chỗ`
                : "nhận đặt chờ"
            })`;
      return `- **${b.title}** (*${b.author}* • ${b.category}): ${stockText}`;
    })
    .join("\n");

  return {
    reply: `Mình tìm thấy **${matchedBooks.length} ấn phẩm** phù hợp cho **${params.userName}**:\n\n${bulletSummary}\n\nBạn có thể bấm **"Giữ sách"** dưới bìa sách để nhận mã QR ngay, hoặc bấm **"Kệ 2D"** để xem sơ đồ vị trí kệ nhé!`,
    engine: "local-agent",
    books: topList,
    toolTrace,
  };
}

export async function analyzeSyllabusContent(params: {
  text: string;
  fileName?: string;
  userId?: string;
  customApiKey?: string;
}): Promise<{
  courseSummary: string;
  engine: "gemini" | "local-agent";
  modelUsed?: string;
  recommendations: SyllabusRecommendation[];
}> {
  const rawText = params.text.trim();
  const apiKeys = resolveGeminiApiKeys(params.customApiKey);

  if (apiKeys.length > 0) {
    try {
      const allBooks = searchBooks({});
      const catalogBrief = allBooks.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author,
        category: b.category,
        circulating_available: b.circulating_available,
        shelf: b.primary_shelf_label,
      }));

      const { res: resp, modelUsed } = await generateWithModelFallback(apiKeys, {
        contents: `Phân tích danh sách đọc sách / đề cương sau và đối chiếu với danh mục sách đang có tại thư viện.
Nội dung đầu vào:
"""
${rawText.slice(0, 6000)}
"""
Danh mục sách thư viện:
${JSON.stringify(catalogBrief)}

Trả về JSON theo schema bằng tiếng Việt rõ ràng, hữu ích.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              courseSummary: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING },
                    bookIds: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    aiNote: { type: Type.STRING },
                  },
                  required: ["topic", "bookIds", "aiNote"],
                },
              },
            },
            required: ["courseSummary", "items"],
          },
        },
      });

      const parsed = JSON.parse(resp.text || "{}");
      if (Array.isArray(parsed.items) && parsed.items.length > 0) {
        const recommendations: SyllabusRecommendation[] = parsed.items.map(
          (it: { topic: string; bookIds: string[]; aiNote: string }) => {
            const matchedBooks = (it.bookIds || [])
              .map((id) => getBookById(id))
              .filter(Boolean) as Book[];
            const hasAvailable = matchedBooks.some(
              (b) => b.circulating_available > 0
            );
            const status =
              matchedBooks.length === 0
                ? "MISSING"
                : hasAvailable
                ? "AVAILABLE"
                : "WAITLIST_ONLY";
            return {
              topic: it.topic,
              matchedBooks,
              status,
              aiNote: it.aiNote,
            };
          }
        );

        return {
          courseSummary: parsed.courseSummary,
          engine: "gemini",
          modelUsed,
          recommendations,
        };
      }
    } catch (e) {
      console.warn("Syllabus Gemini fallback:", e);
    }
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 12);

  let topicLines = lines.filter((l) =>
    /^(tuần|tuan|phần|phan|chương|chuong|tháng|chủ đề|[-•*0-9])/i.test(l)
  );
  if (topicLines.length === 0) {
    topicLines = lines.slice(0, 6);
  }
  const selectedTopics = topicLines.slice(0, 6);

  const recommendations: SyllabusRecommendation[] = selectedTopics.map(
    (topicLine) => {
      const cleanedTopic = topicLine.replace(/^[-•*\d.)\s]+/, "").trim();
      const matched = searchBooks({
        query: cleanedTopic,
        logSource: "SYLLABUS",
        userId: params.userId,
      }).slice(0, 2);

      if (matched.length === 0) {
        return {
          topic: cleanedTopic,
          matchedBooks: [],
          status: "MISSING",
          aiNote:
            "Chưa có sẵn trên kệ địa phương — bạn có thể nhập trực tiếp từ kho Open Library / Google Books.",
        };
      }

      const hasAvail = matched.some((b) => b.circulating_available > 0);
      if (hasAvail) {
        const best = matched.find((b) => b.circulating_available > 0)!;
        return {
          topic: cleanedTopic,
          matchedBooks: matched,
          status: "AVAILABLE",
          aiNote: `Gợi ý đọc "${best.title}" (${best.author}) — còn ${best.circulating_available} bản tại ${best.primary_shelf_label}.`,
        };
      }

      const primary = matched[0];
      const backup = searchBooks({
        category: primary.category,
        availableOnly: true,
      }).find((b) => b.id !== primary.id);
      const combined = backup ? [primary, backup] : [primary];

      return {
        topic: cleanedTopic,
        matchedBooks: combined,
        status: backup ? "AVAILABLE" : "WAITLIST_ONLY",
        aiNote: backup
          ? `Cuốn "${primary.title}" đang được mượn hết; bạn có thể đọc trước cuốn cùng thể loại "${backup.title}" đang sẵn trên kệ!`
          : `Cuốn "${primary.title}" tạm hết bản mượn — nên bấm Đặt chờ để giữ lượt ưu tiên.`,
      };
    }
  );

  const availCount = recommendations.filter(
    (r) => r.status === "AVAILABLE"
  ).length;

  return {
    courseSummary: `Đã đối chiếu ${
      params.fileName ? `tệp "${params.fileName}"` : "danh sách đọc"
    } gồm ${recommendations.length} chủ đề. Có ${availCount}/${
      recommendations.length
    } chủ đề đang sẵn sàng sách cho mượn ngay tại thư viện.`,
    engine: "local-agent",
    recommendations,
  };
}

const VI_DIACRITIC_WORD_RE =
  /[àáạảãăắằẳẵặâấầẩẫậđèéẹẻẽêếềểễệìíịỉĩòóọỏõôốồổỗộơớờởỡợùúụủũưứừửữựỳýỵỷỹ]/i;

export function isNaturalVietnameseSummary(text?: string | null): boolean {
  const clean = (text || "").trim();
  if (!clean || clean.length < 25) return false;
  if (
    clean.startsWith("Chủ đề nổi bật:") ||
    clean.includes("được đồng bộ trực tiếp từ kho dữ liệu") ||
    clean.includes("từ kho lưu trữ mở Open Library")
  ) {
    return false;
  }
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  const viWords = words.filter((w) => VI_DIACRITIC_WORD_RE.test(w)).length;
  // Real Vietnamese prose typically has >60% words with diacritics; foreign text has ~0%
  return viWords / words.length >= 0.25;
}

export async function translateBookSummaryToVietnamese(params: {
  title: string;
  author: string;
  category?: string;
  summary?: string | null;
  force?: boolean;
  customApiKey?: string;
}): Promise<{ summary: string; translated: boolean; modelUsed?: string }> {
  const raw = (params.summary || "").trim();

  if (!params.force && isNaturalVietnameseSummary(raw)) {
    return { summary: raw, translated: false };
  }

  const apiKeys = resolveGeminiApiKeys(params.customApiKey);
  if (apiKeys.length === 0) {
    return {
      summary:
        raw ||
        `Tác phẩm "${params.title}" của tác giả ${params.author} thuộc thể loại ${
          params.category || "Sách tổng hợp"
        }.`,
      translated: false,
    };
  }

  try {
    const isPlaceholderOrEmpty =
      !raw ||
      raw.length < 25 ||
      raw.startsWith("Chủ đề nổi bật:") ||
      raw.includes("được đồng bộ trực tiếp từ kho dữ liệu") ||
      raw.includes("từ kho lưu trữ mở Open Library");

    const prompt = isPlaceholderOrEmpty
      ? `Hãy viết đoạn giới thiệu nội dung ngắn gọn, chính xác và lôi cuốn bằng tiếng Việt (khoảng 3 đến 4 câu, văn phong giới thiệu sách thư viện, KHÔNG viết tiêu đề hay lời mở đầu thừa) cho cuốn sách "${params.title}" của tác giả "${params.author}" (thể loại: ${params.category || "Văn học & Tri thức"}). ${raw ? `Thông tin gợi ý thêm: ${raw}` : ""}`
      : `Hãy dịch và biên tập mượt mà đoạn mô tả cuốn sách "${params.title}" (tác giả: "${params.author}", thể loại: ${params.category || "Sách"}) dưới đây sang tiếng Việt chuẩn xác, tự nhiên, hấp dẫn theo văn phong giới thiệu sách thư viện (khoảng 3 đến 5 câu, CHỈ trả về đúng đoạn văn tiếng Việt đã dịch, không kèm lời dẫn):

"""
${raw}
"""`;

    const { res, modelUsed } = await generateWithModelFallback(apiKeys, {
      contents: prompt,
      config: { temperature: 0.25 },
    });

    const out = (res.text || "")
      .replace(/^["“”]+|["“”]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (out.length >= 25) {
      return { summary: out, translated: true, modelUsed };
    }
  } catch (err) {
    console.warn("AI translation fallback:", err);
  }

  return {
    summary:
      raw ||
      `Tác phẩm "${params.title}" của tác giả ${params.author} thuộc thể loại ${
        params.category || "Sách tổng hợp"
      }.`,
    translated: false,
  };
}
