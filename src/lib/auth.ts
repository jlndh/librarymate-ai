import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

export const READER_COOKIE_NAME = "librarymate_reader_session";
export const ADMIN_COOKIE_NAME = "librarymate_admin_session";
// Legacy cookie name kept for backward cleanup
export const LEGACY_COOKIE_NAME = "librarymate_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  return crypto
    .createHash("sha256")
    .update(`librarymate-local-session-secret::${process.cwd()}`)
    .digest("hex");
}

export function isPasswordHashed(stored: string): boolean {
  return stored.startsWith("scrypt$");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (isPasswordHashed(stored)) {
    const parts = stored.split("$");
    if (parts.length !== 3) return false;
    const [, salt, hashHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  const a = Buffer.from(password, "utf8");
  const b = Buffer.from(stored, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface SessionPayload {
  uid: string;
  role: "STUDENT" | "LIBRARIAN";
  exp: number;
}

export function createSessionToken(user: {
  id: string;
  role: "STUDENT" | "LIBRARIAN";
}): string {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.uid || !parsed.role || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isHttpsRequest(req: NextRequest): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.nextUrl.protocol === "https:";
}

export function setSessionCookie(
  res: NextResponse,
  user: { id: string; role: "STUDENT" | "LIBRARIAN" },
  secure = false
): void {
  const token = createSessionToken(user);
  const cookieName =
    user.role === "LIBRARIAN" ? ADMIN_COOKIE_NAME : READER_COOKIE_NAME;
  res.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure,
  });
}

export function clearSessionCookie(
  res: NextResponse,
  secure = false,
  portal?: "ADMIN" | "USER" | "ALL"
): void {
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    secure,
  };
  if (portal === "ADMIN") {
    res.cookies.set(ADMIN_COOKIE_NAME, "", opts);
  } else if (portal === "USER") {
    res.cookies.set(READER_COOKIE_NAME, "", opts);
  } else {
    res.cookies.set(ADMIN_COOKIE_NAME, "", opts);
    res.cookies.set(READER_COOKIE_NAME, "", opts);
  }
  res.cookies.set(LEGACY_COOKIE_NAME, "", opts);
}

export function getSessionFromRequest(
  req: NextRequest,
  portal: "ADMIN" | "USER" = "USER"
): SessionPayload | null {
  const primaryName =
    portal === "ADMIN" ? ADMIN_COOKIE_NAME : READER_COOKIE_NAME;
  const primary = verifySessionToken(req.cookies.get(primaryName)?.value);
  if (primary) {
    if (portal === "ADMIN" && primary.role === "LIBRARIAN") return primary;
    if (portal === "USER" && primary.role !== "LIBRARIAN") return primary;
  }
  // Fallback to legacy cookie if present
  const legacy = verifySessionToken(req.cookies.get(LEGACY_COOKIE_NAME)?.value);
  if (legacy) {
    if (portal === "ADMIN" && legacy.role === "LIBRARIAN") return legacy;
    if (portal === "USER" && legacy.role !== "LIBRARIAN") return legacy;
  }
  return null;
}

export function requireAdmin(req: NextRequest): NextResponse | null {
  const session = getSessionFromRequest(req, "ADMIN");
  if (!session) {
    return NextResponse.json(
      { error: "Chưa đăng nhập phiên quản trị viên. Vui lòng đăng nhập lại tại /admin/login." },
      { status: 401 }
    );
  }
  if (session.role !== "LIBRARIAN") {
    return NextResponse.json(
      { error: "Bạn không có quyền quản trị để thực hiện thao tác này." },
      { status: 403 }
    );
  }
  return null;
}
