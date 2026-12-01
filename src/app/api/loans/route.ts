import { NextRequest, NextResponse } from "next/server";
import {
  joinWaitlist,
  renewBorrowRecord,
  returnBorrowedBook,
  toggleSavedBook,
} from "@/lib/db";
import { requireAdmin } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const action = body.action;

  if (action === "RENEW") {
    const res = renewBorrowRecord(body.borrowId, body.userId);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, newDueDate: res.newDueDate });
  }

  if (action === "RETURN") {
    const denied = requireAdmin(req);
    if (denied) return denied;

    const res = returnBorrowedBook(body.borrowId);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      notifiedStudent: res.notifiedStudent,
    });
  }

  if (action === "JOIN_WAITLIST") {
    const res = joinWaitlist(body.userId, body.bookId);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, waitlist: res.waitlist });
  }

  if (action === "TOGGLE_SAVE") {
    const res = toggleSavedBook(body.userId, body.bookId);
    return NextResponse.json(res);
  }

  return NextResponse.json({ error: "Action không hợp lệ" }, { status: 400 });
}
