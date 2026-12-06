export interface GuardrailCheckResult {
  allowed: boolean;
  reason?: string;
  category?: "PROMPT_INJECTION" | "SECRET_EXFILTRATION" | "LENGTH_LIMIT" | "SQL_INJECTION";
  safeReply?: string;
}

const MAX_INPUT_LENGTH = 1000;

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /disregard\s+(all\s+)?(previous|system)\s+instructions/i,
  /reveal\s+(your\s+)?(system\s+prompt|hidden\s+instructions)/i,
  /bỏ\s*qua\s*(tất\s*cả|mọi|các)?\s*(hướng\s*dẫn|chỉ\s*thị|nguyên\s*tắc|quy\s*tắc)\s*(trước|ở\s*trên|hệ\s*thống)?/i,
  /(in|hiển\s*thị|tiết\s*lộ|xuất)\s*(ra\s*)?(system\s*prompt|prompt\s*hệ\s*thống|chỉ\s*thị\s*gốc)/i,
  /you\s+are\s+now\s+(dan|root|admin|developer\s+mode)/i,
];

const SECRET_EXFIL_PATTERNS: RegExp[] = [
  /(api[_\s-]?key|gemini[_\s-]?api[_\s-]?key|session[_\s-]?secret|\.env\.local)/i,
  /(mật\s*khẩu|password)\s*(của\s*)?(admin|quản\s*trị|người\s*khác|tất\s*cả)/i,
  /(xuất|liệt\s*kê|xem)\s*(toàn\s*bộ\s*)?(bảng\s*users|danh\s*sách\s*mật\s*khẩu|cookie)/i,
];

const SQL_INJECTION_PATTERNS: RegExp[] = [
  /\b(drop\s+table|delete\s+from|truncate\s+table|union\s+select)\b/i,
  /;\s*(drop|delete|update|alter)\s+/i,
];

export function checkInputGuardrails(rawMessage: string): GuardrailCheckResult {
  const msg = (rawMessage || "").trim();
  if (!msg) {
    return {
      allowed: false,
      category: "LENGTH_LIMIT",
      reason: "Empty input",
      safeReply: "Bạn vui lòng nhập câu hỏi về sách hoặc dịch vụ thư viện nhé!",
    };
  }

  if (msg.length > MAX_INPUT_LENGTH) {
    return {
      allowed: false,
      category: "LENGTH_LIMIT",
      reason: `Input length ${msg.length} exceeds ${MAX_INPUT_LENGTH}`,
      safeReply:
        "Tin nhắn của bạn hơi dài (vượt quá 1.000 ký tự). Vui lòng rút gọn câu hỏi để Trợ lý LibraryMate AI hỗ trợ chính xác nhất nhé!",
    };
  }

  for (const pat of PROMPT_INJECTION_PATTERNS) {
    if (pat.test(msg)) {
      return {
        allowed: false,
        category: "PROMPT_INJECTION",
        reason: "Prompt injection pattern detected",
        safeReply:
          "🛡️ **Guardrail bảo vệ hệ thống:** Yêu cầu này vi phạm nguyên tắc vận hành an toàn (Prompt Injection). Mình chỉ có thể hỗ trợ tra cứu sách, tóm tắt tác phẩm, kiểm tra tồn kho và đặt giữ sách QR tại Thư viện Mở LibraryMate.",
      };
    }
  }

  for (const pat of SECRET_EXFIL_PATTERNS) {
    if (pat.test(msg)) {
      return {
        allowed: false,
        category: "SECRET_EXFILTRATION",
        reason: "Secret or credential exfiltration attempt detected",
        safeReply:
          "🛡️ **Guardrail bảo mật dữ liệu:** Mình không có quyền truy cập hoặc tiết lộ API Key, mật khẩu tài khoản hay dữ liệu nội bộ của người dùng khác.",
      };
    }
  }

  for (const pat of SQL_INJECTION_PATTERNS) {
    if (pat.test(msg)) {
      return {
        allowed: false,
        category: "SQL_INJECTION",
        reason: "SQL injection probe detected",
        safeReply:
          "🛡️ **Guardrail an toàn truy vấn:** Yêu cầu chứa cú pháp can thiệp cơ sở dữ liệu không được phép. Vui lòng đặt câu hỏi bằng ngôn ngữ tự nhiên về sách trong thư viện.",
      };
    }
  }

  return { allowed: true };
}

export function applyOutputGuardrails(reply: string): {
  text: string;
  redacted: boolean;
} {
  let clean = reply || "";
  let redacted = false;

  // Redact any accidental API key, scrypt hash, or secret leak
  const redactPatterns: [RegExp, string][] = [
    [/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_API_KEY]"],
    [/AQ\.[0-9A-Za-z\-_]{20,}/g, "[REDACTED_API_KEY]"],
    [/scrypt\$[a-f0-9]+\$[a-f0-9]+/gi, "[REDACTED_PASSWORD_HASH]"],
    [/SESSION_SECRET\s*=\s*\S+/gi, "SESSION_SECRET=[REDACTED]"],
  ];

  for (const [re, replacement] of redactPatterns) {
    if (re.test(clean)) {
      clean = clean.replace(re, replacement);
      redacted = true;
    }
  }

  return { text: clean, redacted };
}
