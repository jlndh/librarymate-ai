import { NextRequest, NextResponse } from "next/server";
import {
  authenticateUser,
  getUserById,
  registerReaderAccount,
} from "@/lib/db";
import {
  clearSessionCookie,
  getSessionFromRequest,
  isHttpsRequest,
  setSessionCookie,
} from "@/lib/auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const portalParam = req.nextUrl.searchParams.get("portal");
  const portal: "ADMIN" | "USER" = portalParam === "ADMIN" ? "ADMIN" : "USER";
  const session = getSessionFromRequest(req, portal);
  if (!session) {
    return NextResponse.json({ user: null });
  }
  const user = getUserById(session.uid);
  if (!user) {
    const res = NextResponse.json({ user: null });
    clearSessionCookie(res, isHttpsRequest(req), portal);
    return res;
  }
  return NextResponse.json({ user });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const action = body.action || "LOGIN";
  const secure = isHttpsRequest(req);

  if (action === "LOGIN") {
    const res = authenticateUser({
      identifier: String(body.identifier || ""),
      password: String(body.password || ""),
      expectedRole: body.expectedRole,
    });
    if (!res.ok || !res.user) {
      return NextResponse.json({ error: res.error }, { status: 401 });
    }
    const response = NextResponse.json({ user: res.user });
    setSessionCookie(response, res.user, secure);
    return response;
  }

  if (action === "REGISTER") {
    const res = registerReaderAccount({
      fullName: String(body.fullName || ""),
      email: String(body.email || ""),
      password: String(body.password || ""),
    });
    if (!res.ok || !res.user) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    const response = NextResponse.json({ user: res.user });
    setSessionCookie(response, res.user, secure);
    return response;
  }

  return NextResponse.json({ error: "Action không hợp lệ" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const portalParam = req.nextUrl.searchParams.get("portal");
  const portal: "ADMIN" | "USER" | "ALL" =
    portalParam === "ADMIN"
      ? "ADMIN"
      : portalParam === "USER"
      ? "USER"
      : "ALL";
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response, isHttpsRequest(req), portal);
  return response;
}
